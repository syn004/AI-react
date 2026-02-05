/*
 * @Author: songyanan
 * @Date: 2026-01-15 15:48:37
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-05 09:57:29
 * @Description: 前端Vite配置
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    port: 8080,
    proxy: {
      "/robot": {
        // target: "http://10.8.114.249:3000",
        target: "http://127.0.0.1:3000", // 本地调试时使用
        changeOrigin: true,
      },
      "/v1": {
        target: "https://ip-test.bjzmjk.com",
        changeOrigin: true,
      },
    },
  },
});
