import request from '../utils/request';

/**
 * 发送文本消息
 * @param {Array} messages 消息列表 [{role: 'user', content: 'hello'}]
 */
export function sendMessage(messages) {
  return request({
    url: '/chat',
    method: 'post',
    data: {
      messages
    }
  });
}

/**
 * 发送语音消息
 * @param {Blob} audioBlob 语音文件
 */
export function sendAudioMessage(audioBlob) {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'record.wav');
  return request({
    url: '/chat/model',
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });
}
