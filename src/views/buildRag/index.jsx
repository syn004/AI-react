/*
 * @Author: songyanan
 * @Date: 2026-02-11 09:15:20
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-11 10:11:37
 * @Description: 构建知识库
 */

import { useState, useRef } from "react";
import { uploadFileToKB } from "@/api/rag-chat";
import "./index.scss";

export default function BuildRag() {
  const [file, setFile] = useState(null);
  const [kbType, setKbType] = useState("product");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(""); // 状态提示信息
  const fileInputRef = useRef(null);

  // 允许的文件后缀
  const ALLOWED_TYPES = [".txt", ".md", ".pdf", ".docx", ".pptx"];

  // 处理文件选择
  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    // 简单的后缀名校验
    const fileName = selectedFile.name.toLowerCase();
    const isValid = ALLOWED_TYPES.some((ext) => fileName.endsWith(ext));

    if (!isValid) {
      alert(`不支持的文件格式！请上传 ${ALLOWED_TYPES.join(", ")}`);
      e.target.value = ""; // 清空选择
      setFile(null);
      return;
    }

    setFile(selectedFile);
    setStatusMsg("");
  };

  // 处理上传
  const handleUpload = async () => {
    if (!file) {
      alert("请先选择文件！");
      return;
    }

    setLoading(true);
    setStatusMsg(" 正在上传并处理...");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kb_type", kbType);

      const res = await uploadFileToKB(formData);

      if (res.code === 200) {
        setStatusMsg(`✅ ${res.message || "上传成功！知识库已自动更新。"}`);
        // 清空表单
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        setStatusMsg(`❌ 上传失败: ${res.message || "未知错误"}`);
      }
    } catch (error) {
      console.error(error);
      setStatusMsg("❌ 网络请求失败，请检查后端服务。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="build-rag-container">
      <div className="upload-card">
        <h1>📚 知识库文件上传</h1>
        <p className="subtitle">上传文档后，机器人将自动学习新内容</p>

        <div className="form-group">
          <label>知识库类型：</label>
          <select
            value={kbType}
            onChange={(e) => setKbType(e.target.value)}
            disabled={loading}
          >
            <option value="product">📦 产品介绍 (Product)</option>
            <option value="manual">📖 操作手册 (Manual)</option>
          </select>
        </div>

        <div className="upload-area">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".txt,.md,.pdf,.docx,.pptx" // 前端第一道防线
            disabled={loading}
            id="file-upload"
          />
          <label
            htmlFor="file-upload"
            className={`file-label ${file ? "has-file" : ""}`}
          >
            {file ? (
              <>
                <span className="icon">📄</span>
                <span className="filename">{file.name}</span>
              </>
            ) : (
              <>
                <span className="icon">☁️</span>
                <span>点击选择文件 (支持 PDF, Word, PPT, MD, TXT)</span>
              </>
            )}
          </label>
        </div>

        {statusMsg && (
          <div
            className={`status-msg ${statusMsg.includes("❌") ? "error" : "success"}`}
          >
            {statusMsg}
          </div>
        )}

        <button
          className="upload-btn"
          onClick={handleUpload}
          disabled={loading || !file}
        >
          {loading ? "🚀 处理中..." : "开始上传"}
        </button>
      </div>
    </div>
  );
}
