#include "heard.h"

#include <fcntl.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#include <zlib.h>
#ifdef __APPLE__
#include <dispatch/dispatch.h>
#include <sys/sysctl.h>
#endif

#include "tinyasr.h"
#include "tinylid.h"

#define RATE 16000

/// With less speech than this, it's too often unsure whether it is another language at all.
#define ENOUGH_TO_TELL (6 * RATE)

/// Tried out with recordings of 2, 4 and 9 seconds: with this, a language that someone lists wins
/// close calls, and one that they forgot to list is still found.
#define LIKELY 5
/// French and Italian were always above this, and none of our languages ever was.
#define CLEARLY_OTHER 20

/// Silence stays silence with this.
#define MOST_GAIN 30
#define LEVELS 32768

/// Up to this length, it is worth trying again when no words were found.
#define SHORT (8 * RATE)

int tact_unpack(const char *from, const char *to) {
  char part[1100];
  if (snprintf(part, sizeof part, "%s.part", to) >= (int)sizeof part) return 0;
  gzFile in = gzopen(from, "rb");
  if (in == NULL) return 0;
  FILE *out = fopen(part, "wb");
  char *some = malloc(1 << 16);
  int read = -1;
  // Something else, like a page with an error, would be copied as it is.
  if (out != NULL && some != NULL && gzbuffer(in, 1 << 16) == 0) {
    while ((read = gzread(in, some, 1 << 16)) > 0) {
      if (fwrite(some, 1, (size_t)read, out) != (size_t)read) {
        read = -1;
        break;
      }
    }
  }
  const int packed = !gzdirect(in);
  free(some);
  // Closing says whether the end was missing or the sum was wrong.
  int good = gzclose(in) == Z_OK && read == 0 && packed;
  if (out != NULL && fclose(out) != 0) good = 0;
  if (good && rename(part, to) == 0) return 1;
  unlink(part);
  return 0;
}

static size_t common(size_t a, size_t b) { return b == 0 ? a : common(b, a % b); }

float *tact_resample(const int16_t *sound, size_t frames, int channels, int rate, size_t *length) {
  *length = 0;
  if (sound == NULL || frames == 0 || channels < 1 || rate < 1000 || rate > 400000) return NULL;
  const size_t shared = common((size_t)rate, RATE);
  // Every sample we make lies at one of these places between two that we have.
  const size_t up = RATE / shared, down = (size_t)rate / shared;
  // What is too high for the new rate has to go, or it comes back as a wrong, lower sound.
  const double keeps = rate > RATE ? 0.92 * RATE / rate : 0.92;
  const long half = (long)ceil(16 / keeps);
  const size_t wide = (size_t)half * 2;
  const size_t makes = (size_t)((uint64_t)frames * up / down);
  float *one = malloc(frames * sizeof *one);
  float *weights = malloc(up * wide * sizeof *weights);
  float *made = malloc((makes + 1) * sizeof *made);
  if (one == NULL || weights == NULL || made == NULL || makes == 0) {
    free(one);
    free(weights);
    free(made);
    return NULL;
  }
  for (size_t i = 0; i < frames; i++) {
    int sum = 0;
    for (int c = 0; c < channels; c++) sum += sound[i * (size_t)channels + (size_t)c];
    one[i] = (float)sum / ((float)channels * 32768.0f);
  }
  for (size_t p = 0; p < up; p++) {
    double all = 0;
    for (size_t t = 0; t < wide; t++) {
      const double x = (double)((long)t - half + 1) - (double)p / (double)up;
      const double turn = M_PI * x * keeps;
      const double window = 0.5 + 0.5 * cos(M_PI * x / (double)half);
      const double weight = (fabs(turn) < 1e-9 ? 1 : sin(turn) / turn) * window;
      weights[p * wide + t] = (float)weight;
      all += weight;
    }
    for (size_t t = 0; t < wide; t++) weights[p * wide + t] /= (float)all;
  }
  for (size_t i = 0; i < makes; i++) {
    const uint64_t at = (uint64_t)i * down;
    const long first = (long)(at / up) - half + 1;
    const float *weight = weights + (at % up) * wide;
    float sum = 0;
    for (size_t t = 0; t < wide; t++) {
      const long from = first + (long)t;
      if (from >= 0 && (size_t)from < frames) sum += weight[t] * one[from];
    }
    made[i] = sum;
  }
  free(one);
  free(weights);
  *length = makes;
  return made;
}

typedef struct {
  uint8_t *bytes;
  size_t length;
} File;

/// Without reading it into memory as a whole.
static File open_file(const char *path) {
  File file = {NULL, 0};
  const int at = open(path, O_RDONLY);
  if (at < 0) return file;
  struct stat about;
  if (fstat(at, &about) == 0 && about.st_size > 0) {
    void *bytes = mmap(NULL, (size_t)about.st_size, PROT_READ, MAP_PRIVATE, at, 0);
    if (bytes != MAP_FAILED) {
      file.bytes = bytes;
      file.length = (size_t)about.st_size;
    }
  }
  close(at);
  return file;
}

static void close_file(File file) {
  if (file.bytes != NULL) munmap(file.bytes, file.length);
}

/// A copy that is as loud as someone who speaks close to the phone. Without this, quiet speech was
/// taken for silence. The loudest hundredth doesn't count, because a tap on the phone is much
/// louder than a voice. NULL without memory.
static float *louder(const float *sound, size_t length) {
  float *copy = malloc((length + 1) * sizeof *copy);
  size_t *counts = calloc(LEVELS, sizeof *counts);
  if (copy == NULL || counts == NULL) {
    free(copy);
    free(counts);
    return NULL;
  }
  for (size_t i = 0; i < length; i++) {
    counts[(size_t)(fminf(fabsf(sound[i]), 1) * (LEVELS - 1))]++;
  }
  size_t level = LEVELS - 1;
  for (size_t above = counts[level]; level > 0 && above <= length / 100; above += counts[level]) {
    level--;
  }
  free(counts);
  const float loud = (float)(level + 1) / LEVELS;
  const float gain = fmaxf(1, fminf(MOST_GAIN, 0.2f / loud));
  for (size_t i = 0; i < length; i++) {
    copy[i] = gain > 1 ? fmaxf(-1, fminf(1, sound[i] * gain)) : sound[i];
  }
  return copy;
}

/// Whether a list like "pl,uk" has this language.
static int lists(const char *list, const char *language) {
  const size_t length = strlen(language);
  for (const char *at = list; (at = strstr(at, language)) != NULL; at += length) {
    const int begins = at == list || at[-1] == ',';
    if (begins && (at[length] == ',' || at[length] == 0)) return 1;
  }
  return 0;
}

/// The likeliest language, or NULL when it's clearly none of them.
static const char *likeliest(const TinylidModel *finder, const float *chances,
                             const char *languages, const char *likely, int is_long) {
  const char *best = NULL;
  float most = 0, plain = 0, other = 0;
  for (uint32_t i = 0; i < tinylid_num_languages(finder); i++) {
    const char *language = tinylid_language(finder, i);
    if (strcmp(language, "other") == 0) other = chances[i];
    if (!lists(languages, language)) continue;
    const float chance = chances[i] * (lists(likely, language) ? LIKELY : 1);
    if (chances[i] > plain) plain = chances[i];
    if (best == NULL || chance > most) {
      best = language;
      most = chance;
    }
  }
  return is_long && other > CLEARLY_OTHER * plain ? NULL : best;
}

int tact_find_language(const char *finder_path, const char *voices_path, const char *languages,
                       const char *likely, const float *sound, size_t length, char found[32]) {
  found[0] = 0;
  if (sound == NULL || length == 0) return 0;
  File finder_file = open_file(finder_path), voices = open_file(voices_path);
  TinylidModel *finder =
      finder_file.bytes == NULL ? NULL : tinylid_load(finder_file.bytes, finder_file.length);
  int answer = -1;
  float *speech = malloc(length * sizeof *speech), *loud = louder(sound, length);
  if (finder != NULL && voices.bytes != NULL && speech != NULL && loud != NULL &&
      tinylid_set_vad(finder, voices.bytes, voices.length) == 0) {
    const int64_t spoken = tinylid_speech(finder, loud, length, speech);
    answer = spoken < 0 ? -1 : 0;
    float *chances = malloc(tinylid_num_languages(finder) * sizeof *chances);
    if (chances == NULL) answer = -1;
    if (spoken > 0 && chances != NULL) {
      answer = -1;
      if (tinylid_predict(finder, speech, (size_t)spoken, RATE, 1, chances) == 0 &&
          tinylid_restrict(finder, chances, languages, chances) == 0) {
        const char *language =
            likeliest(finder, chances, languages, likely, spoken >= ENOUGH_TO_TELL);
        answer = language == NULL ? 0 : 1;
        if (language != NULL) snprintf(found, 32, "%s", language);
      }
    }
    free(chances);
  }
  free(speech);
  free(loud);
  tinylid_free(finder);
  close_file(finder_file);
  close_file(voices);
  return answer;
}

/// Adds the words of one answer, which is a list of its own, to the list of all.
static int add(char **all, size_t *length, const char *some) {
  const size_t more = strlen(some);
  if (more <= 2) return 1;
  char *longer = realloc(*all, *length + more + 2);
  if (longer == NULL) return 0;
  *all = longer;
  if (*length > 1) longer[(*length)++] = ',';
  memcpy(longer + *length, some + 1, more - 2);
  *length += more - 2;
  return 1;
}

#ifdef __APPLE__
static void in_parallel(void *user, size_t count, tinyasr_task task, void *context) {
  (void)user;
  dispatch_apply_f(count, DISPATCH_APPLY_AUTO, context, task);
}
#endif

/// The words of one try. NULL on failure, "[]" when there are none.
static char *words_of(const tinyasr_models *models, const char *language, uint32_t beam,
                      const float *sound, size_t length) {
  char reason[256] = "";
  tinyasr_file *file = tinyasr_file_new(models, language, beam, reason, sizeof reason);
  char *all = file == NULL ? NULL : malloc(3);
  if (all == NULL) {
    tinyasr_file_free(file);
    return NULL;
  }
  size_t at = 1;
  int good = 1;
  all[0] = '[';
  // In parts, because it would keep a copy of everything that it was given at once.
  for (size_t from = 0; good; from += 10 * RATE) {
    const size_t left = length - from;
    const int is_last = left <= 10 * RATE;
    tinyasr_file_push(file, sound + from, is_last ? left : 10 * RATE);
    if (is_last) tinyasr_file_finish(file);
    const char *some;
    while (good && (some = tinyasr_file_next(file)) != NULL) good = add(&all, &at, some);
    if (is_last) break;
  }
  tinyasr_file_free(file);
  if (!good) {
    free(all);
    return NULL;
  }
  // There was always room for these two.
  all[at] = ']';
  all[at + 1] = 0;
  return all;
}

/// With one or two seconds of speech, every fifth recording gives no words at all, although
/// somebody speaks. Another way to search, or some silence around it, finds them.
static char *try_again(const tinyasr_models *models, const char *language, const float *sound,
                       size_t length) {
  char *words = words_of(models, language, 1, sound, length);
  if (words == NULL || words[1] != ']') return words;
  const size_t silence = 3 * RATE / 10;
  float *wider = calloc(length + 2 * silence, sizeof *wider);
  if (wider == NULL) return words;
  memcpy(wider + silence, sound, length * sizeof *wider);
  // Greedy first, then the usual way.
  for (uint32_t beam = 1; words != NULL && words[1] == ']' && beam <= 4; beam += 3) {
    free(words);
    words = words_of(models, language, beam, wider, length + 2 * silence);
  }
  free(wider);
  return words;
}

char *tact_write_down(const char *pack_path, const char *voices_path, const char *language,
                      const float *sound, size_t length) {
  char reason[256] = "";
  File pack = open_file(pack_path), voices = open_file(voices_path);
  tinyasr_models *models = pack.bytes == NULL || voices.bytes == NULL
                               ? NULL
                               : tinyasr_load(pack.bytes, pack.length, voices.bytes, voices.length,
                                              reason, sizeof reason);
  close_file(pack);
  close_file(voices);
  if (models == NULL) return NULL;
#ifdef __APPLE__
  int fast = 1;
  size_t size = sizeof fast;
  if (sysctlbyname("hw.perflevel0.physicalcpu", &fast, &size, NULL, 0) != 0) fast = 1;
  if (fast > 1) tinyasr_set_parallel_for(models, in_parallel, NULL, (uint32_t)fast);
#endif
  float *loud = louder(sound, length);
  char *words = loud == NULL ? NULL : words_of(models, language, 0, loud, length);
  if (words != NULL && words[1] == ']' && length > 0 && length <= SHORT) {
    free(words);
    words = try_again(models, language, loud, length);
  }
  free(loud);
  tinyasr_free(models);
  return words;
}
