cmake_minimum_required(VERSION 3.22)
project(tactspeech C)

# Shared with the iPhone, see heard.h.
set(SHARED ${CMAKE_CURRENT_SOURCE_DIR}/../ios/tinyasr)

add_library(tinyasr STATIC IMPORTED)
set_target_properties(tinyasr PROPERTIES
  IMPORTED_LOCATION ${CMAKE_CURRENT_SOURCE_DIR}/tinyasr/${ANDROID_ABI}/libtinyasr.a)

add_library(tactspeech SHARED src/main/cpp/bridge.c ${SHARED}/heard.c)
target_include_directories(tactspeech PRIVATE ${SHARED})
target_compile_options(tactspeech PRIVATE -O2)
target_link_libraries(tactspeech tinyasr z m)
# Newer phones have memory pages of 16 KB.
target_link_options(tactspeech PRIVATE -Wl,-z,max-page-size=16384 -Wl,--gc-sections)
