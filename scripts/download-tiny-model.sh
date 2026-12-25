#!/usr/bin/env bash
set -euo pipefail

DEST_DIR="${1:-}"
if [[ -z "$DEST_DIR" ]]; then
  echo "Usage: $0 <destination-directory>" >&2
  exit 1
fi

MODEL_NAME="tiny-streaming-en"
BASE_URL="https://download.moonshine.ai/model/${MODEL_NAME}/quantized"
FILES=(
  "adapter.ort"
  "cross_kv.ort"
  "decoder_kv.ort"
  "encoder.ort"
  "frontend.ort"
  "streaming_config.json"
  "tokenizer.bin"
)

TARGET="${DEST_DIR}/${MODEL_NAME}"
mkdir -p "$TARGET"

for f in "${FILES[@]}"; do
  OUT="${TARGET}/${f}"
  if [[ -s "$OUT" ]]; then
    echo "Already present: ${OUT}"
    continue
  fi
  echo "Downloading ${MODEL_NAME}/${f}..."
  curl -fSL --retry 3 --retry-delay 2 -A "whisprgo-build/1.0" "${BASE_URL}/${f}" -o "${OUT}.tmp"
  mv "${OUT}.tmp" "$OUT"
done

echo "Bundled ${MODEL_NAME} ready at ${TARGET}"
ls -lh "$TARGET"
