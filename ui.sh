#!/usr/bin/env bash
set -euo pipefail

SOURCE="${BASH_SOURCE[0]:-$0}"
while [[ -L "$SOURCE" ]]; do
  DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  [[ "$SOURCE" != /* ]] && SOURCE="$DIR/$SOURCE"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "錯誤: 未偵測到 Node.js（需要 Node.js >= 18）。" >&2
  echo "請先安裝 Node.js：" >&2
  echo "  - 官方下載: https://nodejs.org/" >&2
  if [[ "$(uname -s)" == "Darwin" ]]; then
    echo "  - macOS (Homebrew): brew install node" >&2
  fi
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo "0")"
if [[ ! "$NODE_MAJOR" =~ ^[0-9]+$ ]] || [[ "$NODE_MAJOR" -lt 18 ]]; then
  echo "錯誤: 目前 Node.js 版本過舊 ($(node -v))，需要 Node.js >= 18。" >&2
  echo "請升級至 LTS 版本: https://nodejs.org/" >&2
  exit 1
fi

if [[ -f "$SCRIPT_DIR/bin/sa-spec.js" ]]; then
  exec node "$SCRIPT_DIR/bin/sa-spec.js" ui "$@"
elif command -v sa-spec >/dev/null 2>&1; then
  exec sa-spec ui "$@"
else
  echo "錯誤: 找不到本地 bin/sa-spec.js 或全域 sa-spec 指令，請先執行 npm install -g @loviusc/sa-spec。" >&2
  exit 1
fi
