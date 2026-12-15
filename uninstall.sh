#!/usr/bin/env bash
set -e

PACKAGE_NAME="@loviusc/sa-spec"
SCRIPT_PATH="${BASH_SOURCE[0]:-$0}"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"

echo "[sa-spec] 開始解除安裝 (${OSTYPE:-macOS/Linux})..."

if ! command -v npm >/dev/null 2>&1; then
  echo "[錯誤] 未偵測到 npm，無法解除安裝 ${PACKAGE_NAME}。"
  exit 1
fi

if [ -f "${SCRIPT_DIR}/package.json" ] && grep -qE '"name"[[:space:]]*:[[:space:]]*"@loviusc/sa-spec"' "${SCRIPT_DIR}/package.json" 2>/dev/null; then
  (cd "${SCRIPT_DIR}" && npm unlink -g 2>/dev/null) || true
fi

if ! npm uninstall -g "${PACKAGE_NAME}"; then
  echo "[錯誤] npm uninstall -g ${PACKAGE_NAME} 執行失敗，請確認權限。"
  exit 1
fi

echo "[完成] 已解除安裝 sa-spec！"
