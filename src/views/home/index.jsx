/*
 * @Author: songyanan
 * @Date: 2026-01-15 16:20:51
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-09 16:30:11
 * @Description: 入口
 */
import { Link } from "react-router-dom";
import { buildRobotData } from "@/api/rag-chat";
import "./index.scss";

export default function Home() {
  // 投喂数据
  const buildData = async () => {
    try {
      const res = await buildRobotData();
      console.log("构建知识库结果:", res);
      if (res && res.code === 200) {
        alert(`${res.message}`);
        return;
      }
    } catch (error) {
      alert(error);
    }
  };

  return (
    <div className="home-container">
      <h1>欢迎</h1>
      <div className="entry-list">
        <button onClick={() => buildData()} className="entry-card">
          构建知识库
        </button>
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
