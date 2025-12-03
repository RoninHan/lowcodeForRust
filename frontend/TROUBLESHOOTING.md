# 故障排除指南

## 页面空白问题

如果启动后页面是空白的，请检查以下几点：

### 1. 检查浏览器控制台

打开浏览器开发者工具（F12），查看Console标签页是否有错误信息。

### 2. 检查依赖是否安装

```bash
cd frontend
npm install
```

### 3. 检查后端服务是否运行

```bash
# 检查后端是否在运行
curl http://localhost:8080/health
```

应该返回 `ok`

### 4. 清除缓存重新启动

```bash
cd frontend
rm -rf node_modules
rm package-lock.json
npm install
npm run dev
```

### 5. 检查端口占用

```bash
# 检查3000端口是否被占用
lsof -i :3000

# 检查8080端口是否被占用
lsof -i :8080
```

### 6. 手动测试

在浏览器控制台运行：

```javascript
// 检查React是否加载
console.log(window.React)

// 检查LogicFlow是否加载
console.log(window.LogicFlow)
```

## 常见错误

### LogicFlow未定义

如果看到 `LogicFlow is not defined` 错误，可能是：
- 依赖未正确安装
- 需要重新安装：`npm install @logicflow/core @logicflow/extension`

### CORS错误

如果看到CORS相关错误，确保后端已添加CORS支持（已在main.rs中配置）。

### 404错误

如果API请求返回404，检查：
- 后端服务是否运行
- Vite代理配置是否正确（vite.config.ts）

