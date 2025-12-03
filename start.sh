#!/bin/bash

# LowCodeForC 启动脚本
# 同时启动后端和前端服务

echo "🚀 启动 LowCodeForC 服务..."

# 检查Rust是否安装
if ! command -v cargo &> /dev/null; then
    echo "❌ 错误: 未找到 cargo，请先安装 Rust"
    exit 1
fi

# 检查Node.js是否安装
if ! command -v node &> /dev/null; then
    echo "❌ 错误: 未找到 node，请先安装 Node.js"
    exit 1
fi

# 使用固定端口 8257
export PORT=8257
echo "📦 启动后端服务 (端口 8257)..."

# 启动后端服务（后台运行）
cargo run --release > backend.log 2>&1 &
BACKEND_PID=$!

# 等待后端启动（release 模式需要更长时间编译）
echo "⏳ 等待后端服务启动（这可能需要一些时间，特别是首次运行）..."
sleep 5

# 检查后端是否启动成功
BACKEND_PORT=${PORT:-8257}
MAX_RETRIES=10
RETRY_COUNT=0
BACKEND_READY=false

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -s http://localhost:${BACKEND_PORT}/health > /dev/null 2>&1; then
        BACKEND_READY=true
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT + 1))
    echo "   等待中... ($RETRY_COUNT/$MAX_RETRIES)"
    sleep 2
done

if [ "$BACKEND_READY" = true ]; then
    echo "✅ 后端服务已启动在端口 ${BACKEND_PORT}"
    export VITE_API_URL=http://localhost:${BACKEND_PORT}
else
    echo "❌ 错误: 后端服务启动失败，请检查 backend.log"
    echo "   查看日志: tail -f backend.log"
    kill $BACKEND_PID 2>/dev/null
    exit 1
fi

# 进入前端目录
cd frontend

# 检查是否已安装依赖
if [ ! -d "node_modules" ]; then
    echo "📦 安装前端依赖..."
    npm install
fi

# 启动前端服务
echo "🎨 启动前端服务 (端口 3000)..."
echo ""
echo "=========================================="
echo "✅ 服务已启动！"
echo "📱 前端地址: http://localhost:3000"
echo "🔧 后端地址: http://localhost:${BACKEND_PORT:-8257}"
echo "=========================================="
echo ""
echo "按 Ctrl+C 停止服务"
echo ""

# 设置环境变量，让前端知道后端端口
export VITE_API_URL=http://localhost:${BACKEND_PORT:-8080}
npm run dev

# 清理：当脚本退出时停止后端
trap "kill $BACKEND_PID 2>/dev/null" EXIT

