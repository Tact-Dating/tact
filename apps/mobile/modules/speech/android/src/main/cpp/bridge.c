// Between Kotlin and heard.c.
#include <jni.h>
#include <stdlib.h>

#include "heard.h"

#define CALLED(name) Java_dating_tact_speech_Heard_##name

/// Kotlin's strings, which are at most a path or a few languages.
static const char *text(JNIEnv *env, jstring from) {
  return (*env)->GetStringUTFChars(env, from, NULL);
}

static void done(JNIEnv *env, jstring from, const char *text) {
  if (text != NULL) (*env)->ReleaseStringUTFChars(env, from, text);
}

JNIEXPORT jboolean JNICALL CALLED(unpack)(JNIEnv *env, jobject self, jstring from, jstring to) {
  (void)self;
  const char *a = text(env, from), *b = text(env, to);
  const int good = a != NULL && b != NULL && tact_unpack(a, b);
  done(env, from, a);
  done(env, to, b);
  return good ? JNI_TRUE : JNI_FALSE;
}

/// Null when there is no memory for it.
JNIEXPORT jfloatArray JNICALL CALLED(resample)(JNIEnv *env, jobject self, jshortArray sound,
                                               jint length, jint channels, jint rate) {
  (void)self;
  if (channels < 1 || length < 0 || length > (*env)->GetArrayLength(env, sound)) return NULL;
  jshort *samples = (*env)->GetShortArrayElements(env, sound, NULL);
  if (samples == NULL) return NULL;
  size_t made = 0;
  float *some = tact_resample(samples, (size_t)(length / channels), channels, rate, &made);
  (*env)->ReleaseShortArrayElements(env, sound, samples, JNI_ABORT);
  jfloatArray result = (*env)->NewFloatArray(env, (jsize)made);
  if (result != NULL && some != NULL) {
    (*env)->SetFloatArrayRegion(env, result, 0, (jsize)made, some);
  }
  free(some);
  return result;
}

/// Empty when nobody speaks or it's clearly another language, null when a file can't be used.
JNIEXPORT jstring JNICALL CALLED(findLanguage)(JNIEnv *env, jobject self, jstring finder,
                                               jstring voices, jstring languages,
                                               jstring likely, jfloatArray sound) {
  (void)self;
  const char *a = text(env, finder), *b = text(env, voices), *c = text(env, languages);
  const char *d = text(env, likely);
  jfloat *samples = (*env)->GetFloatArrayElements(env, sound, NULL);
  char found[32] = "";
  int answer = -1;
  if (a != NULL && b != NULL && c != NULL && d != NULL && samples != NULL) {
    const size_t length = (size_t)(*env)->GetArrayLength(env, sound);
    answer = tact_find_language(a, b, c, d, samples, length, found);
  }
  if (samples != NULL) (*env)->ReleaseFloatArrayElements(env, sound, samples, JNI_ABORT);
  done(env, finder, a);
  done(env, voices, b);
  done(env, languages, c);
  done(env, likely, d);
  return answer < 0 ? NULL : (*env)->NewStringUTF(env, found);
}

/// The JSON in UTF-8, because Java's own kind of UTF-8 is another one. Null as above.
JNIEXPORT jbyteArray JNICALL CALLED(writeDown)(JNIEnv *env, jobject self, jstring pack,
                                               jstring voices, jstring language,
                                               jfloatArray sound) {
  (void)self;
  const char *a = text(env, pack), *b = text(env, voices), *c = text(env, language);
  jfloat *samples = (*env)->GetFloatArrayElements(env, sound, NULL);
  char *words = NULL;
  if (a != NULL && b != NULL && c != NULL && samples != NULL) {
    words = tact_write_down(a, b, c, samples, (size_t)(*env)->GetArrayLength(env, sound));
  }
  if (samples != NULL) (*env)->ReleaseFloatArrayElements(env, sound, samples, JNI_ABORT);
  done(env, pack, a);
  done(env, voices, b);
  done(env, language, c);
  if (words == NULL) return NULL;
  size_t length = 0;
  while (words[length] != 0) length++;
  jbyteArray result = (*env)->NewByteArray(env, (jsize)length);
  if (result != NULL) {
    (*env)->SetByteArrayRegion(env, result, 0, (jsize)length, (const jbyte *)words);
  }
  free(words);
  return result;
}
