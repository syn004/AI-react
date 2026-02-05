/*
 * @Author: songyanan
 * @Date: 2026-01-15 16:20:51
 * @LastEditors: songyanan
 * @LastEditTime: 2026-01-30 17:20:10
 * @Description: 入口
 */
import { Link } from "react-router-dom";
import "./index.scss";

export default function Home() {
  return (
    <div className="home-container">
      <h1>欢迎</h1>
      <div className="entry-list">
        <Link to="/chat" className="entry-card">
          <h2>聊天机器人</h2>
          <p>文本交互，支持与大模型对话</p>
        </Link>
        <Link to="/voiceChat" className="entry-card">
          <h2>智能语音聊天机器人</h2>
          <p>人脸、溯源码 → 识别 → 大模型应答</p>
          <p>呼叫暗语 → 识别 → 大模型应答</p>
        </Link>
      </div>
    </div>
  );
}
