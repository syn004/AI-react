# 构建 React 产物
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./

# 强制清空 npm 内部的坏缓存: 解决docker build 时 npm install 失败的问题
RUN npm cache clean --force

RUN npm install --registry=https://registry.npmmirror.com

COPY . .
RUN npm run build

# 部署 Nginx
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80