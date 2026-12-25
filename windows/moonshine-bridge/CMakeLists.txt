cmake_minimum_required(VERSION 3.20)
project(moonshine_bridge LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Path to extracted moonshine-voice-windows-x86_64 archive
set(MOONSHINE_SDK_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../moonshine-voice-windows-x86_64" CACHE PATH "Path to Moonshine v2 Windows SDK")

if(NOT EXISTS "${MOONSHINE_SDK_DIR}/include/moonshine-c-api.h")
  message(FATAL_ERROR "Moonshine SDK not found at ${MOONSHINE_SDK_DIR}. Download moonshine-voice-windows-x86_64.tar.gz from https://github.com/moonshine-ai/moonshine-v2/releases/latest")
endif()

add_library(moonshine_bridge SHARED
  moonshine_bridge.cpp
)

target_include_directories(moonshine_bridge PRIVATE
  "${CMAKE_CURRENT_SOURCE_DIR}"
  "${MOONSHINE_SDK_DIR}/include"
)

target_compile_definitions(moonshine_bridge PRIVATE MOONSHINE_BRIDGE_EXPORTS)

# Link all static libraries shipped in moonshine-voice-windows-x86_64/lib
target_link_libraries(moonshine_bridge PRIVATE
  "${MOONSHINE_SDK_DIR}/lib/moonshine.lib"
  "${MOONSHINE_SDK_DIR}/lib/moonshine-utils.lib"
  "${MOONSHINE_SDK_DIR}/lib/ort-utils.lib"
  "${MOONSHINE_SDK_DIR}/lib/bin-tokenizer.lib"
  "${MOONSHINE_SDK_DIR}/lib/onnxruntime.lib"
)

if(MSVC)
  target_compile_options(moonshine_bridge PRIVATE /W3 /O2 /EHsc)
endif()

# Copy onnxruntime.dll alongside moonshine_bridge.dll
add_custom_command(TARGET moonshine_bridge POST_BUILD
  COMMAND ${CMAKE_COMMAND} -E copy_if_different
    "${MOONSHINE_SDK_DIR}/lib/onnxruntime.dll"
    "$<TARGET_FILE_DIR:moonshine_bridge>/onnxruntime.dll"
)
