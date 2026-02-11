/*
 * @Author: songyanan
 * @Date: 2026-01-15 15:48:37
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-11 09:18:28
 * @Description: 入口文件
 */
import { StrictMode } from "react";
import { ReactDOM, createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./index.scss";
import Home from "./views/home/index.jsx";
import Chat from "./views/chat/index.jsx";
import VoiceChat from "./views/voiceChat/index.jsx";
import VisionScanner from "./views/VisionScanner/index.jsx";
import BuildRag from "./views/buildRag/index.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/voiceChat" element={<VoiceChat />} />
        <Route path="/visionScanner" element={<VisionScanner />} />
        <Route path="/buildRag" element={<BuildRag />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
