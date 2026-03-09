# 构建 React 产物
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
# 强制安装包含 vite 在内的所有依赖
RUN npm config set registry https://registry.npmmirror.com && npm install --include=dev
COPY . .
RUN npm run build

# 部署 Nginx
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80