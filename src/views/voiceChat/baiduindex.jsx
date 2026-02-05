import { useState, useRef, useEffect } from "react";
import "./index.css";
// import { sendAudioMessage } from "@/api/chat";

export default function VoiceChat({ forcedAutoStart }) {
  const [status, setStatus] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [playingId, setPlayingId] = useState(null);
  const [charIndex, setCharIndex] = useState(-1);
  const [isUnlocked, setIsUnlocked] = useState(false);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const chatEndRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const sentBtnRef = useRef(null);

  // 现代浏览器要求第一次播放必须在用户点击事件流中触发
  const unlockTTS = () => {
    if (isUnlocked) return;
    const utterance = new SpeechSynthesisUtterance("");
    utterance.volume = 0; // 静音
    synthRef.current.speak(utterance);
    setIsUnlocked(true);
    console.log("TTS 环境已解锁");
  };

  useEffect(() => {
    const loadVoices = () => {
      synthRef.current.getVoices();
    };
    loadVoices();
    if (synthRef.current.onvoiceschanged !== undefined) {
      synthRef.current.onvoiceschanged = loadVoices;
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 此功能在chrome上可以达到效果,but，服务器上不能装chrome
  // const speak = (text, id) => {
  //   // 强制终止之前的语音
  //   synthRef.current.cancel();

  //   const utterance = new SpeechSynthesisUtterance(text);
  //   utterance.lang = "zh-CN";

  //   const voices = synthRef.current.getVoices();

  //   // Linux 环境兼容性逻辑：如果 voices 为空，尝试重新获取
  //   if (voices.length === 0) {
  //     console.warn("语音列表尚未加载，尝试使用默认语音");
  //   }

  //   const targetVoice =
  //     voices.find(
  //       (v) =>
  //         (v.lang.includes("zh") || v.lang.includes("CN")) &&
  //         (v.name.includes("Xiaoxiao") ||
  //           v.name.includes("Huihui") ||
  //           v.name.includes("Female")),
  //     ) || voices.find((v) => v.lang.includes("zh") || v.lang.includes("CN"));

  //   if (targetVoice) {
  //     utterance.voice = targetVoice;
  //   }

  //   utterance.pitch = 1.2;
  //   utterance.rate = 0.95;

  //   utterance.onstart = () => {
  //     setPlayingId(id);
  //     setCharIndex(0);
  //   };

  //   utterance.onboundary = (event) => {
  //     if (event.name === "word" || event.name === "sentence") {
  //       setCharIndex(event.charIndex);
  //     }
  //   };

  //   utterance.onend = () => {
  //     setPlayingId(null);
  //     setCharIndex(-1);
  //   };

  //   utterance.onerror = (event) => {
  //     console.error("TTS 播放失败:", event);
  //     // 如果报错 synthesis-failed 且是 Ubuntu Snap，通常是权限问题
  //     if (event.error === "synthesis-failed") {
  //       setError(
  //         "语音合成失败。提示：Ubuntu Snap 版浏览器可能存在沙盒限制，请尝试在控制台运行 'snap connect chromium:audio-playback' 或换用官方 Deb 版 Chrome。",
  //       );
  //     }
  //     setPlayingId(null);
  //     setCharIndex(-1);
  //   };

  //   synthRef.current.speak(utterance);
  // };

  const speak = async (text, id) => {
    if (!text) return;

    try {
      // 1. 请求后端文字转语音接口
      // 注意：确保这里的 URL 与你 Node.js 服务的地址一致
      const response = await fetch("/api/chat/text/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) throw new Error("语音合成请求失败");

      // 2. 将返回的二进制流转为 Blob URL
      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      // 3. 使用标准 Audio 对象播放
      const audio = new Audio(audioUrl);

      audio.onstart = () => {
        setPlayingId(id);
        // 注意：mp3 播放无法像原生 TTS 那样提供精确的 charIndex 边界
        // 如果需要高亮，可以根据语速做一个简单的估算计时器
        setCharIndex(0);
      };

      audio.onended = () => {
        setPlayingId(null);
        setCharIndex(-1);
        URL.revokeObjectURL(audioUrl); // 释放内存
      };

      audio.onerror = (e) => {
        console.error("音频播放出错:", e);
        setError("语音播放失败");
        setPlayingId(null);
      };

      // 4. 触发播放
      setPlayingId(id);
      await audio.play();
    } catch (err) {
      console.error("TTS 错误:", err);
      setError("无法调用后端语音服务");
    }
  };

  const startRecording = async () => {
    const silent = new Audio();
    silent.play().catch(() => {});
    // 在用户点击“开始录音”这一刻，立即解锁 TTS
    unlockTTS();

    setError("");
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = "audio/webm";
      const mr = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mr;
      chunksRef.current = [];

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        await uploadAudio(blob, stream);
      };

      mr.start();
      setStatus("recording");
    } catch (err) {
      console.error(err);
      setError("无法获取麦克风权限: " + (err.message || err.name));
      setStatus("idle");
    }
  };

  const stopRecording = () => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === "recording") {
      mr.stop();
      setStatus("processing");
    }
  };

  async function uploadAudio(blob, stream) {
    try {
      setError("");
      setStatus("uploading");
      const res = await sendAudioMessage(blob);
      if (res && res.code === 200) {
        const data = res.data || {};
        const userMsg = {
          id: Date.now(),
          role: "user",
          content: data.text || "（语音输入）",
        };
        const assistantMsg = {
          id: Date.now() + 1,
          role: "assistant",
          content: data.reply || "抱歉，我没有听清楚。",
        };

        setMessages((prev) => [...prev, userMsg, assistantMsg]);
        setStatus("done");

        if (data.reply) {
          // 因为在 startRecording 时已经 unlock 过，这里自动播放成功的概率大大增加
          setTimeout(() => speak(data.reply, assistantMsg.id), 100);
        }
      } else {
        setError("服务器返回异常");
        setStatus("error");
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "上传或识别失败");
      setStatus("error");
    } finally {
      try {
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) {}
    }
  }

  useEffect(() => {
    if (forcedAutoStart) {
      const tryAutoStart = async () => {
        try {
          const permissionStatus = await navigator.permissions.query({
            name: "microphone",
          });
          console.log("麦克风权限状态:", permissionStatus);
          // 注意：即使有权限，如果用户没有点击过页面，TTS 依然无法自动播放
          if (permissionStatus.state === "granted") {
            // 这里不直接 startRecording，因为无法在没有用户交互的情况下解锁 TTS
            // 建议提示用户点击
            setError("点击下方按钮以激活语音对话");
            sentBtnRef.current.dispatchEvent(
              new MouseEvent("click", { bubbles: true }),
            );
          } else {
            setStatus("idle");
          }
        } catch (e) {
          setStatus("idle");
        }
      };
      tryAutoStart();
    }
  }, [forcedAutoStart]);

  const renderText = (content, id) => {
    if (playingId !== id) return content;
    return content.split("").map((char, index) => (
      <span key={index} className={index < charIndex ? "highlight" : ""}>
        {char}
      </span>
    ));
  };

  return (
    <div className="voice-container">
      <header className="chat-header">
        <h1>语音智能聊天</h1>
      </header>

      <main className="voice-main">
        {messages.length === 0 && (
          <div style={{ textAlign: "center", color: "#999", marginTop: 100 }}>
            {!isUnlocked
              ? "请点击下方按钮开启对话（需要一次用户交互以激活语音）"
              : "可以开始说话了"}
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`message-item ${msg.role}`}>
            <div className="message-bubble">
              {msg.role === "assistant" ? (
                <>{renderText(msg.content, msg.id)}</>
              ) : (
                msg.content
              )}
            </div>
          </div>
        ))}
        {(status === "processing" || status === "uploading") && (
          <div className="message-item assistant">
            <div className="message-bubble">正在思考...</div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      {error && (
        <div
          className="error-display"
          style={{
            padding: "10px 20px",
            color: "#f44336",
            textAlign: "center",
            fontSize: "12px",
            background: "#ffebee",
          }}
        >
          {error}
        </div>
      )}

      <div className="voice-actions">
        {status === "recording" ? (
          <button className="recording" onClick={stopRecording}>
            停止录音
          </button>
        ) : (
          <button
            onClick={startRecording}
            disabled={status === "uploading" || status === "processing"}
            ref={sentBtnRef}
          >
            {messages.length > 0 ? "继续对话" : "开始录音"}
          </button>
        )}
      </div>
    </div>
  );
}
