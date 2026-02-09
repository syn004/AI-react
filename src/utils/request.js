/*
 * @Author: songyanan
 * @Date: 2026-01-15 15:58:29
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-09 15:36:44
 * @Description: 请求封装
 */
import axios from "axios";

// 创建 axios 实例
const service = axios.create({
  baseURL: "/",
  timeout: 1200000,
});

// 请求拦截器
service.interceptors.request.use(
  (config) => {
    return config;
  },
  (error) => {
    console.log(error);
    return Promise.reject(error);
  },
);

// 响应拦截器
service.interceptors.response.use(
  (response) => {
    if (response.config.responseType === "blob") {
      return response.data;
    }
    const res = response.data;
    if (res.code !== 200 && response.status !== 200) {
      return Promise.reject(new Error(res.message || "Error"));
    } else {
      return res;
    }
  },
  (error) => {
    console.log("err" + error);
    return Promise.reject(error);
  },
);

export default service;
