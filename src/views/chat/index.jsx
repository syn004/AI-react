/*
 * @Author: songyanan
 * @Date: 2026-01-15 15:48:37
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-06 16:32:56
 * @Description: 文字聊天组件
 */
import { useState, useRef, useEffect } from "react";
import { sendMessage } from "@/api/rag-chat";
import "./index.scss";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function Chat() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMessage = { role: "user", content: input };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    try {
      const res = await sendMessage(newMessages);
      if (res && res.code === 200) {
        const payload = res.data;
        let replyText = "";

        if (payload && typeof payload.content === "string") {
          replyText = payload.content;
        }
        if (payload.choices && payload.choices[0]) {
          replyText =
            payload.choices[0].message?.content ||
            payload.choices[0].text ||
            "";
        }
        if (!replyText) {
          if (payload.result) {
            if (typeof payload.result === "string") replyText = payload.result;
            else if (Array.isArray(payload.result)) {
              const first = payload.result[0];
              if (typeof first === "string") replyText = first;
              else
                replyText = first?.content || first?.text || first?.value || "";
            } else {
              replyText = payload.result.content || payload.result.text || "";
            }
          }
        }
        if (!replyText && payload.output && Array.isArray(payload.output)) {
          const out = payload.output[0];
          replyText = out?.content?.[0]?.text || out?.text || "";
        }
        if (!replyText) {
          replyText =
            payload.data?.[0]?.text || payload.message || payload.answer || "";
        }
        if (!replyText) replyText = JSON.stringify(payload).slice(0, 1000);

        const tryParseJsonContent = (text) => {
          if (!text || typeof text !== "string") return null;
          const s = text.trim();
          if (!(s.startsWith("{") || s.startsWith("["))) return null;
          try {
            return JSON.parse(s);
          } catch (e) {
            return null;
          }
        };

        const parsed = tryParseJsonContent(replyText);
        if (parsed) {
          const extractFromParsed = (p) => {
            if (!p) return null;
            if (typeof p === "string") return p;
            if (p.output && p.output.choices && p.output.choices[0]) {
              return (
                p.output.choices[0].message?.content ||
                p.output.choices[0].text ||
                null
              );
            }
            if (p.choices && p.choices[0]) {
              return p.choices[0].message?.content || p.choices[0].text || null;
            }
            if (p.message && p.message.content) return p.message.content;
            if (p.content) return p.content;
            if (p.result) {
              if (typeof p.result === "string") return p.result;
              if (Array.isArray(p.result)) {
                const f = p.result[0];
                return (
                  (typeof f === "string" && f) || f?.content || f?.text || null
                );
              }
              return p.result.content || p.result.text || null;
            }
            return null;
          };
          const inner = extractFromParsed(parsed);
          if (inner) replyText = inner;
          else replyText = JSON.stringify(parsed).slice(0, 1000);
        }

        setMessages([
          ...newMessages,
          { role: "assistant", content: replyText },
        ]);
      }
    } catch (error) {
      console.error("发送失败:", error);
      setMessages([
        ...newMessages,
        { role: "assistant", content: "抱歉，我遇到了一些问题。" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-container">
      <header className="chat-header">
        <h1>智能聊天机器人</h1>
      </header>

      <div className="messages-list">
        {messages.length === 0 && (
          <div className="welcome-msg">您好！请问有什么可以帮您的？</div>
        )}
        {messages.map((msg, index) => (
          <div key={index} className={`message-item ${msg.role}`}>
            <div className="message-bubble">
              {msg.role === "assistant" ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {msg.content}
                </ReactMarkdown>
              ) : (
                msg.content
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="message-item assistant">
            <div className="message-bubble loading">正在思考...</div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="input-area">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={(e) => e.key === "Enter" && handleSend()}
          placeholder="请输入您的问题..."
          disabled={loading}
        />
        <button onClick={handleSend} disabled={loading || !input.trim()}>
          发送
        </button>
      </div>
    </div>
  );
}

export default Chat;
