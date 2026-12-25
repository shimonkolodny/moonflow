#pragma once

#include <stdint.h>

#ifdef _WIN32
  #ifdef MOONSHINE_BRIDGE_EXPORTS
    #define MB_API __declspec(dllexport)
  #else
    #define MB_API __declspec(dllimport)
  #endif
#else
  #define MB_API __attribute__((visibility("default")))
#endif

#ifdef __cplusplus
extern "C" {
#endif

MB_API int32_t mb_get_version(void);
MB_API int32_t mb_load_transcriber(const char* model_dir_utf8, uint32_t model_arch);
MB_API void mb_free_transcriber(int32_t handle);
MB_API int32_t mb_create_stream(int32_t handle);
MB_API int32_t mb_free_stream(int32_t handle, int32_t stream_handle);
MB_API int32_t mb_start_stream(int32_t handle, int32_t stream_handle);
MB_API int32_t mb_stop_stream(int32_t handle, int32_t stream_handle);
MB_API int32_t mb_add_audio(int32_t handle, int32_t stream_handle, const float* samples, uint64_t sample_count, int32_t sample_rate);
MB_API int32_t mb_finalize_stream_text(int32_t handle, int32_t stream_handle, char* out_utf8, int32_t out_capacity, int32_t* out_written);
MB_API const char* mb_error_to_string(int32_t error_code);

#ifdef __cplusplus
}
#endif
