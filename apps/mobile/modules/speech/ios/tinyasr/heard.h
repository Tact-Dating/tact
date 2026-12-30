// What both phones share: everything between a sound that is already decoded and its words.
// It lies in the iPhone's folder because CocoaPods takes no files from outside of it.
#ifndef TACT_HEARD_H
#define TACT_HEARD_H
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif

/// Unpacks a .gz file. The new one is there only when all of it is. Returns 1, or 0 on failure.
int tact_unpack(const char *from, const char *to);

/// Makes one channel with 16000 samples a second, which is all that the models understand.
/// Free the result. NULL when there is nothing to make or no memory.
float *tact_resample(const int16_t *sound, size_t frames, int channels, int rate, size_t *length);

/// Which of the languages ("pl,uk,ru") someone speaks, written into `found`. Those that are `likely`
/// ("pl") win when it's a close call, because short recordings leave doubts. All sounds are as above.
/// Returns 1, 0 when nobody speaks or it's clearly another language, -1 when a file can't be used.
int tact_find_language(const char *finder, const char *voices, const char *languages,
                       const char *likely, const float *sound, size_t length, char found[32]);

/// Writes down what is said in one language, as JSON: [{"text":"Hej,","start":0.5,"end":0.9}].
/// In very short recordings the times can be 0.3 s late.
/// Free the result. NULL when a file can't be used.
char *tact_write_down(const char *pack, const char *voices, const char *language,
                      const float *sound, size_t length);

#ifdef __cplusplus
}
#endif
#endif
