/*
 * @Author: songyanan
 * @Date: 2026-01-22 14:15:23
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-05 09:58:04
 * @Description: 调用大模型接口
 */
import request from "../utils/request";

/**
 * 发送文本消息
 * @param {Array} messages 消息列表 [{role: 'user', content: 'hello'}]
 * @param {Object} options 可选：{ model, temperature, top_p }
 */
export function sendMessage(messages, options = {}) {
  const { model, temperature, top_p } = options;
  return request({
    url: "/ali/chat",
    method: "post",
    data: { messages, model, temperature, top_p },
    baseURL: "/robot",
  });
}

// 文本转语音接口
export function textToSpeech(text) {
  return request({
    url: "/ali/chat/text/audio",
    method: "post",
    data: { text },
    baseURL: "/robot",
  });
}

/**
 * 发送音频进行语音识别
 * @param {Blob} audioBlob 音频文件
 */
export function sendAudio(audioBlob) {
  return request({
    url: "/ali/voice/asr",
    method: "post",
    data: audioBlob,
    headers: { "Content-Type": "application/octet-stream" },
    baseURL: "/robot",
  });
}

/**
 * 获取文本转语音音频
 * @param {string} text 要转换的文本
 */
export function getSpeechAudio(text) {
  return request({
    url: "/ali/voice/tts",
    method: "post",
    data: { text },
    responseType: "arraybuffer",
    baseURL: "/robot",
  });
}
