#include "moonshine_bridge.h"
#include "moonshine-c-api.h"

#include <cstring>
#include <string>

static int32_t copy_transcript_to_buffer(const struct transcript_t* transcript, char* out_utf8, int32_t out_capacity, int32_t* out_written) {
  std::string combined;
  if (transcript != nullptr && transcript->lines != nullptr) {
    for (uint64_t i = 0; i < transcript->line_count; ++i) {
      const char* line = transcript->lines[i].text;
      if (line == nullptr || line[0] == '\0') {
        continue;
      }
      if (!combined.empty()) {
        combined.push_back(' ');
      }
      combined.append(line);
    }
  }

  if (out_written != nullptr) {
    *out_written = static_cast<int32_t>(combined.size());
  }
  if (out_utf8 == nullptr || out_capacity <= 0) {
    return MOONSHINE_ERROR_NONE;
  }

  const size_t max_copy = static_cast<size_t>(out_capacity - 1);
  const size_t to_copy = combined.size() < max_copy ? combined.size() : max_copy;
  if (to_copy > 0) {
    std::memcpy(out_utf8, combined.data(), to_copy);
  }
  out_utf8[to_copy] = '\0';
  return MOONSHINE_ERROR_NONE;
}

extern "C" {

MB_API int32_t mb_get_version(void) {
  return moonshine_get_version();
}

MB_API int32_t mb_load_transcriber(const char* model_dir_utf8, uint32_t model_arch) {
  if (model_dir_utf8 == nullptr) {
    return MOONSHINE_ERROR_INVALID_ARGUMENT;
  }
  return moonshine_load_transcriber_from_files(
      model_dir_utf8,
      model_arch,
      nullptr,
      0,
      MOONSHINE_HEADER_VERSION);
}

MB_API void mb_free_transcriber(int32_t handle) {
  if (handle >= 0) {
    moonshine_free_transcriber(handle);
  }
}

MB_API int32_t mb_create_stream(int32_t handle) {
  return moonshine_create_stream(handle, 0);
}

MB_API int32_t mb_free_stream(int32_t handle, int32_t stream_handle) {
  return moonshine_free_stream(handle, stream_handle);
}

MB_API int32_t mb_start_stream(int32_t handle, int32_t stream_handle) {
  return moonshine_start_stream(handle, stream_handle);
}

MB_API int32_t mb_stop_stream(int32_t handle, int32_t stream_handle) {
  return moonshine_stop_stream(handle, stream_handle);
}

MB_API int32_t mb_add_audio(int32_t handle, int32_t stream_handle, const float* samples, uint64_t sample_count, int32_t sample_rate) {
  if (samples == nullptr || sample_count == 0) {
    return MOONSHINE_ERROR_NONE;
  }
  return moonshine_transcribe_add_audio_to_stream(
      handle,
      stream_handle,
      samples,
      sample_count,
      sample_rate,
      0);
}

MB_API int32_t mb_finalize_stream_text(int32_t handle, int32_t stream_handle, char* out_utf8, int32_t out_capacity, int32_t* out_written) {
  struct transcript_t* transcript = nullptr;
  int32_t err = moonshine_transcribe_stream(
      handle,
      stream_handle,
      MOONSHINE_FLAG_FORCE_UPDATE,
      &transcript);
  if (err != MOONSHINE_ERROR_NONE) {
    return err;
  }
  return copy_transcript_to_buffer(transcript, out_utf8, out_capacity, out_written);
}

MB_API const char* mb_error_to_string(int32_t error_code) {
  return moonshine_error_to_string(error_code);
}

}
