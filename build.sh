#!/bin/sh
# FunctionWeb 构建脚本：只构建，固定输出目录 deploy-node/
# 不依赖本地 node_modules：远程构建会自行 npm ci，依赖走 npmmirror 镜像。
set -eu

BASE_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
cd "$BASE_DIR"

OUTPUT_DIR="deploy-node"
NPM_REGISTRY="https://registry.npmmirror.com"

npm ci --registry="$NPM_REGISTRY" --no-audit --no-fund

# 每次从干净输出目录开始，避免残留旧产物
rm -rf "$OUTPUT_DIR"
npm run build
npm run build:deploy

# 产物断言：入口、静态 index、服务端入口，缺任一即非零退出
if [ ! -f "$OUTPUT_DIR/package.json" ]; then
  echo "[build] 缺少入口文件：$OUTPUT_DIR/package.json" >&2
  exit 1
fi
if [ ! -f "$OUTPUT_DIR/dist/index.html" ]; then
  echo "[build] 缺少静态入口：$OUTPUT_DIR/dist/index.html" >&2
  exit 1
fi
if [ ! -f "$OUTPUT_DIR/server/index.js" ]; then
  echo "[build] 缺少服务端入口：$OUTPUT_DIR/server/index.js" >&2
  exit 1
fi

echo "[build] 构建完成：$OUTPUT_DIR/（入口 package.json · 静态 dist/index.html · 服务端 server/index.js）"
