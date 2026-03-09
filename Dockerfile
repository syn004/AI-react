# 构建 React 产物
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# 部署 Nginx
FROM nginx:alpine
# 将打包好的 dist 目录复制到 Nginx 目录下
COPY --from=builder /app/dist /usr/share/nginx/html
# 覆盖默认的 Nginx 配置
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80