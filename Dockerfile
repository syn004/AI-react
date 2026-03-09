# 构建 React 产物
FROM node:18-alpine AS builder
WORKDIR /app

# 只复制 package.json，故意丢弃 package-lock.json
# 这样能强制 npm 在当前的 Linux 环境下重新计算并下载最适合的包
COPY package.json ./

#  强制清除可能残存的坏缓存，并使用淘宝源安装依赖
RUN npm cache clean --force
RUN npm install --registry=https://registry.npmmirror.com

# 强行在容器里再装一遍 vite
RUN npm install vite --save-dev

# 复制源代码并打包
COPY . .
RUN npm run build

# 部署到 Nginx 
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80