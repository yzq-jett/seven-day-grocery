#!/bin/sh
# FunctionWeb 启动脚本：单进程、单端口，静态页与 /api 同源。
# 首行必须是 #!/bin/sh；本文件保持 UTF-8 无 BOM、LF 换行、可执行。
set -eu

BASE_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

if [ -f "$BASE_DIR/deploy-node/server/index.js" ]; then
  APP_DIR="$BASE_DIR/deploy-node"
elif [ -f "$BASE_DIR/server/index.js" ]; then
  APP_DIR="$BASE_DIR"
else
  echo "[run] 未找到服务端入口，请先执行 ./build.sh" >&2
  exit 1
fi
cd "$APP_DIR"

# 启动前创建可写目录（本地 JSON 仅当前实例有效，重新部署即清空）
DATA_DIR="${QCR_DATA_DIR:-./data}"
mkdir -p "$DATA_DIR"
if [ -n "${QCR_DATA_FILE:-}" ]; then
  mkdir -p "$(dirname "$QCR_DATA_FILE")"
fi

export HOST=0.0.0.0
export PORT="${PORT:-8080}"
exec node server/index.js
