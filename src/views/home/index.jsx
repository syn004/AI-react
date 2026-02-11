/*
 * @Author: songyanan
 * @Date: 2026-01-15 16:20:51
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-11 15:41:26
 * @Description: 入口
 */
import { Link } from "react-router-dom";
import "./index.scss";

export default function Home() {
  return (
    <div className="home-container">
      <h1>一物一码AI机器人</h1>
      <div className="entry-list">
        <Link to="/buildRag" className="entry-card">
          <h2>创建知识库</h2>
          <p>仅支持：.txt, .md, .pdf, .docx, .pptx 格式文件</p>
        </Link>
        <Link to="/chat" className="entry-card">
          <h2>文本聊天</h2>
          <p>文本交互，支持与大模型对话</p>
        </Link>
        <Link to="/voiceChat" className="entry-card">
          <h2>智能语音聊天</h2>
          <p>人脸、溯源码 → 识别 → 大模型应答</p>
          <p>呼叫暗语 → 识别 → 大模型应答</p>
        </Link>
      </div>
    </div>
  );
}
