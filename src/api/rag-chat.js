/*
 * @Author: songyanan
 * @Date: 2026-02-06 16:14:38
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-06 16:28:50
 * @Description: 向量数据
 */
import request from "../utils/request";

// 智能体发送文本聊天
export function sendMessage(messages, options = {}) {
  const { model, temperature, top_p } = options;
  return request({
    url: "/agent/chat",
    method: "post",
    data: { messages, model, temperature, top_p },
    baseURL: "/robot",
  });
}

// 智能体构建知识库
export function buildRobotData() {
  return request({
    url: "/agent/rebuild",
    method: "post",
    baseURL: "/robot",
  });
}
