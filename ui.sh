#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"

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
if [[ "$NODE_MAJOR" -lt 18 ]]; then
  echo "錯誤: 目前 Node.js 版本過舊 ($(node -v))，需要 Node.js >= 18。" >&2
  echo "請升級至 LTS 版本: https://nodejs.org/" >&2
  exit 1
fi

exec node "$SCRIPT_DIR/bin/sa-spec.js" ui "$@"
