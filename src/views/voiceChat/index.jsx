import React, { useState, useRef, useEffect } from "react";
import "./index.scss";
import ModernVision from "@/views/visionScanner/index.jsx";
import { queryProductInfo } from "@/api/product";
import { getSpeechAudio } from "@/api/chat";

// 音频活动检测阈值 - 防止环境噪音误触发打断
const VAD_THRESHOLD = 10;
// 静默持续时间 - 超过此时间认为用户停止说话
const SILENCE_DURATION = 1000;
// 音频缓冲区大小
const BUFFER_SIZE = 4096;
// 空闲超时时间 - 超时后返回待机状态
const IDLE_TIMEOUT = 120000;
// 目标采样率 - 用于音频处理
const TARGET_SAMPLE_RATE = 16000;

/**
 * 头像组件 - 根据角色显示不同头像
 * @param {string} role - 角色类型 ("assistant" 或其他)
 */
const Avatar = ({ role }) => {
  const isAi = role === "assistant";
  const avatarUrl = isAi
    ? "https://api.dicebear.com/9.x/notionists/svg?seed=Felix"
    : "https://api.dicebear.com/9.x/avataaars/svg?seed=User123";
  return (
    <div className="avatar">
      <img src={avatarUrl} alt={role} />
    </div>
  );
};

/**
 * 卡拉OK文本组件 - 实现AI回复文字的渐变高亮效果
 * @param {string} content - 显示的文本内容
 * @param {string} status - 文本状态 ("loading", "playing", "read")
 * @param {number} duration - 播放持续时间
 */

const KaraokeText = ({ content, status, duration }) => {
  // 如果还在加载或内容为空，显示灰色占位
  if (status === "loading" || !content) {
    return <span style={{ color: "#999" }}>{content || "..."}</span>;
  }

  // 如果已经读完，直接显示最终的高亮样式
  if (status === "read") {
    return <span className="highlight-text-js finished">{content}</span>;
  }

  // 播放中：使用自定义 Hook 或 RAF 实时计算高亮进度

  const [charIndex, setCharIndex] = React.useState(0);
  const startTimeRef = React.useRef(null);
  const reqRef = React.useRef(null);

  React.useEffect(() => {
    if (status === "playing") {
      startTimeRef.current = Date.now();
      const totalChars = content.length;
      const durationMs = duration * 1000; // 秒转毫秒

      const animate = () => {
        const now = Date.now();
        const elapsed = now - startTimeRef.current;

        // 计算当前进度百分比 (0 ~ 1)
        let progress = elapsed / durationMs;
        if (progress > 1) progress = 1;

        // 计算当前应该高亮多少个字符
        const currentChars = Math.floor(progress * totalChars);
        setCharIndex(currentChars);

        if (progress < 1) {
          reqRef.current = requestAnimationFrame(animate);
        }
      };

      reqRef.current = requestAnimationFrame(animate);
    } else {
      // 如果状态不是 playing (比如被打断)，重置或直接填满
      setCharIndex(content.length);
    }

    return () => {
      if (reqRef.current) cancelAnimationFrame(reqRef.current);
    };
  }, [status, duration, content.length]);

  return (
    <span className="highlight-text-js">
      {/* 已读部分：高亮色 */}
      <span style={{ color: "var(--error-color)" }}>
        {content.slice(0, charIndex)}
      </span>
      {/* 未读部分：灰色 */}
      <span style={{ color: "#999", transition: "color 0.2s" }}>
        {content.slice(charIndex)}
      </span>
    </span>
  );
};

export default function VoiceChat() {
  // 控制视觉扫描模态框的显示状态
  const [showVisionModal, setShowVisionModal] = useState(true);
  // 系统状态：idle(空闲)、listening_wake(监听唤醒词)、waking_up(唤醒响应)、
  // listening_user(监听用户输入)、processing(处理中)、playing_audio(AI播放音频)
  const [systemState, setSystemState] = useState("idle");
  // 聊天消息数组
  const [messages, setMessages] = useState([]);
  // 临时文本（ASR实时识别结果）
  const [tempText, setTempText] = useState("");
  // WebSocket连接状态
  const [isWsConnected, setIsWsConnected] = useState(false);

  // Refs - 存储不会引起重新渲染的数据
  const wsRef = useRef(null); // WebSocket实例引用
  const audioCtxRef = useRef(null); // 麦克风音频上下文
  const playCtxRef = useRef(null); // 播放音频上下文
  const sourceRef = useRef(null); // 播放源
  const bottomRef = useRef(null); // 滚动到底部的引用
  const silenceStartRef = useRef(null); // 静默开始时间
  const isSpeakingRef = useRef(false); // 是否正在说话标志
  const stateRef = useRef(systemState); // 系统状态引用（用于闭包）
  const idleTimerRef = useRef(null); // 空闲计时器
  const hasInitialized = useRef(false); // 是否已初始化
  const reconnectTimeoutRef = useRef(null); // 重连延时器
  const processingTimeoutRef = useRef(null); // 处理超时计时器

  const manualStopRef = useRef(false); // 手动停止标志
  const messagesRef = useRef(messages); // 消息数组引用（用于闭包）

  // 同步messages到messagesRef，避免闭包问题
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // 同步systemState到stateRef，并滚动到底部
  useEffect(() => {
    stateRef.current = systemState;
    // 当状态变化或消息更新时，自动滚动到底部
    if (bottomRef.current)
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
  }, [systemState, messages, tempText]);

  /**
   * 连接WebSocket服务
   * 初始化WebSocket连接并设置各种事件处理器
   */
  const connectWebSocket = () => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    const wsProtocol =
      window.location.protocol === "https:" ? "wss://" : "ws://";
    const wsHost = window.location.host; // 会自动获取用户访问的域名或 IP

    const isProduction = import.meta.env.MODE === "production";

    const wsUrl = isProduction
      ? `${wsProtocol}${wsHost}/ws`
      : "ws://127.0.0.1:3000/ws";
    console.log("🔌 连接 WebSocket...");
    const socket = new WebSocket(wsUrl);
    socket.binaryType = "arraybuffer";

    socket.onopen = () => {
      console.log("✅ WebSocket 连接成功");
      setIsWsConnected(true);
      // 清除重连定时器
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      // 并行模式：连接成功即开启唤醒监听
      console.log("👂 自动启动唤醒监听...");
      startWakeWordDetection();
    };

    socket.onmessage = async (e) => {
      // 如果是音频数据包，调用音频处理函数
      if (e.data instanceof ArrayBuffer) {
        await handleAudioPacket(e.data);
      } else {
        try {
          const data = JSON.parse(e.data);

          // 收到任何服务器消息时，清除处理超时计时器
          if (processingTimeoutRef.current) {
            clearTimeout(processingTimeoutRef.current);
            processingTimeoutRef.current = null;
          }

          // 唤醒成功 - 用户说出唤醒词
          if (data.type === "wake_success") {
            console.log("🎤 语音唤醒成功");
            stopRecording(false);
            setSystemState("waking_up");
            setShowVisionModal(false); // 关闭视觉层
          }
          // 强制进入对话模式
          if (data.type === "force_conversation") {
            startConversationRecording();
          }
          // ASR实时识别文本 - 用于显示临时文本
          if (data.type === "asr_text") {
            setTempText(data.text);
            isSpeakingRef.current = true; // 标记正在说话
            silenceStartRef.current = Date.now(); // 重置静默开始时间
            startIdleTimer(); // 开始空闲计时
          }
          // 用户最终文本 - 完整的语音转文字结果
          if (data.type === "user_text") {
            setMessages((prev) => [
              ...prev,
              { role: "user", content: data.text },
            ]);
            setTempText(""); // 清空临时文本
            setSystemState("processing"); // 设置为处理中状态

            // 设置15秒处理超时，如果未收到AI回复则恢复到待机状态
            processingTimeoutRef.current = setTimeout(() => {
              if (stateRef.current === "processing") {
                console.warn("响应超时");
                setSystemState("idle");
                // 移除可能存在的加载中的AI消息
                setMessages((p) => {
                  const last = p[p.length - 1];
                  if (last.role === "assistant" && last.status === "loading")
                    return p.slice(0, -1);
                  return p;
                });
                startWakeWordDetection();
              }
            }, 15000);
          }

          // AI回复文本 - 接收AI生成的回复
          if (data.type === "ai_text") {
            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];
              const newMsg = {
                role: "assistant",
                content: data.text,
                status: "loading",
                duration: 0,
              };

              // 如果最后一条消息是加载中的AI消息，则更新它
              if (
                lastMsg &&
                lastMsg.role === "assistant" &&
                lastMsg.status === "loading"
              ) {
                const newArr = [...prev];
                newArr[newArr.length - 1] = newMsg;
                return newArr;
              } else {
                // 否则添加新消息
                return [...prev, newMsg];
              }
            });

            // 根据是否为唤醒模式设置状态
            if (data.isWakeUp) setSystemState("waking_up");
            else setSystemState("processing");
          }

          // 无语音输入 - 服务器检测到没有语音输入
          if (data.type === "no_voice") {
            if (stateRef.current === "listening_user") {
              // 如果在用户输入监听状态下，继续监听
              startConversationRecording();
            } else {
              // 否则回到唤醒监听状态
              startWakeWordDetection();
            }
          }
        } catch (err) {
          console.warn("WS 消息错误:", err);
        }
      }
    };

    socket.onclose = (e) => {
      console.warn("⚠️ WebSocket 断开:", e.code);
      setIsWsConnected(false);
      wsRef.current = null;
      // 如果在处理中状态断开，返回空闲状态
      if (stateRef.current === "processing") setSystemState("idle");
      // 如果没有重连定时器，则启动重连机制
      if (!reconnectTimeoutRef.current) {
        reconnectTimeoutRef.current = setTimeout(() => {
          reconnectTimeoutRef.current = null;
          connectWebSocket();
        }, 2000);
      }
    };

    socket.onerror = (e) => socket.close();
    wsRef.current = socket;
  };

  // 组件挂载时连接WebSocket，并在卸载时清理资源
  useEffect(() => {
    connectWebSocket();
    return () => {
      // 组件卸载时关闭WebSocket连接
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      // 清除重连定时器
      if (reconnectTimeoutRef.current)
        clearTimeout(reconnectTimeoutRef.current);
    };
  }, []);

  /**
   * 降采样函数 - 将音频缓冲区从一个采样率转换到另一个采样率
   * @param {Float32Array} buffer - 输入音频缓冲区
   * @param {number} inputSampleRate - 输入采样率
   * @param {number} outputSampleRate - 输出采样率
   * @returns {Float32Array} 降采样后的音频缓冲区
   */
  const downsampleBuffer = (buffer, inputSampleRate, outputSampleRate) => {
    // 如果采样率相同，直接返回原缓冲区
    if (outputSampleRate === inputSampleRate) return buffer;
    // 计算采样率比例
    const sampleRateRatio = inputSampleRate / outputSampleRate;
    // 计算新的缓冲区长度
    const newLength = Math.round(buffer.length / sampleRateRatio);
    // 创建新的Float32Array用于存储降采样后的数据
    const result = new Float32Array(newLength);
    let offsetResult = 0; // 结果缓冲区偏移
    let offsetBuffer = 0; // 输入缓冲区偏移
    // 遍历结果缓冲区，计算平均值进行降采样
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
      let accum = 0, // 累加值
        count = 0; // 计数
      // 对应输入缓冲区范围内的样本求平均
      for (
        let i = offsetBuffer;
        i < nextOffsetBuffer && i < buffer.length;
        i++
      ) {
        accum += buffer[i];
        count++;
      }
      // 计算平均值作为降采样结果
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  };

  /**
   * 视觉检测完成回调
   * 处理视觉扫描结果，如二维码或人脸识别
   * @param {Object} detectionResult - 检测结果对象
   */
  const handleVisionDetectionComplete = (detectionResult) => {
    console.log("🔥 视觉触发:", detectionResult);
    stopRecording(false);

    if (detectionResult.type === "qr") {
      handleProductQuery(detectionResult.data);
    } else if (detectionResult.type === "face") {
      const { genderTitle } = detectionResult.data;
      const welcomeText = `尊敬的${genderTitle}，请问您需要什么帮助？`;
      processProductTTS(welcomeText);
    }
  };

  /**
   * 处理产品查询
   * 根据扫码结果查询产品信息
   * @param {string} rawText - 原始文本（可能是URL或产品码）
   */
  const handleProductQuery = async (rawText) => {
    let queryCode = rawText;
    try {
      if (rawText.startsWith("http")) {
        const url = new URL(rawText);
        queryCode = url.searchParams.get("c") || rawText;
      }
      const res = await queryProductInfo(queryCode);
      if (res.result !== 0) {
        alert("商品不存在");
        startWakeWordDetection();
        return;
      }
      const skuName = res.data?.epcDetailList?.[0]?.skuName;
      if (!skuName) {
        alert("商品名为空");
        startWakeWordDetection();
        return;
      }
      const welcomeText = `请问您是想查询商品 ${skuName} 的详细信息吗？`;
      await processProductTTS(welcomeText);
    } catch (e) {
      console.error("查询失败", e);
      startWakeWordDetection();
    }
  };

  /**
   * 处理产品TTS
   * 将文本转换为语音并播放
   * @param {string} text - 要转换的文本
   */
  const processProductTTS = async (text) => {
    try {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: text, status: "loading" },
      ]);
      const res = await getSpeechAudio(text);
      const audioData = res instanceof ArrayBuffer ? res : res.data;

      if (audioData && audioData.byteLength > 0) {
        setShowVisionModal(false);
        await playWelcomeAudio(audioData, text);
      } else {
        setShowVisionModal(false);
        startConversationRecording();
      }
    } catch (e) {
      console.error("TTS 错误", e);
      setShowVisionModal(false);
      startConversationRecording();
    }
  };

  // 播放逻辑
  const playWelcomeAudio = async (arrayBuffer, text) => {
    if (!playCtxRef.current)
      playCtxRef.current = new (
        window.AudioContext || window.webkitAudioContext
      )();
    if (playCtxRef.current.state === "suspended")
      await playCtxRef.current.resume();

    try {
      const audioBuffer = await playCtxRef.current.decodeAudioData(arrayBuffer);

      if (sourceRef.current) {
        sourceRef.current.onended = null;
        try {
          sourceRef.current.stop();
        } catch (e) {}
      }

      const source = playCtxRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(playCtxRef.current.destination);
      sourceRef.current = source;

      setSystemState("playing_audio");
      setMessages((prev) => {
        const newMsgs = [...prev];
        const lastIndex = newMsgs.findLastIndex((m) => m.role === "assistant");
        if (lastIndex > -1) {
          newMsgs[lastIndex] = {
            ...newMsgs[lastIndex],
            status: "playing",
            duration: audioBuffer.duration,
          };
        }
        return newMsgs;
      });

      source.start(0);

      // 在播放时启动"打断监听模式"
      // 这里的 'barge_in' 模式只听不发，一旦听到声音就触发 handleInterrupt
      startRecordingInternal("barge_in");

      source.onended = () => {
        finalizeMessageStatus();
        console.log("🔊 播报完毕，启动对话...");
        // 播放正常结束，停止打断监听，进入正式录音
        stopRecording(false);

        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          connectWebSocket();
          setTimeout(() => startConversationRecording(), 1000);
        } else {
          startConversationRecording();
        }
      };
    } catch (e) {
      console.error("播放失败", e);
      startConversationRecording();
    }
  };

  // 统一的打断处理函数
  const handleInterrupt = () => {
    console.log("🛑 触发打断！");

    // 停止播放
    if (sourceRef.current) {
      sourceRef.current.onended = null; // 移除回调，防止触发 onended 逻辑
      try {
        sourceRef.current.stop();
      } catch (e) {}
    }

    //  停止当前的监听（无论是 barge_in 还是 wake_word）
    stopRecording(false);

    // 更新 UI 和状态
    finalizeMessageStatus();

    //  立即进入正式对话录音
    startConversationRecording();
  };

  /**
   * 开始对话录音
   * 进入用户输入监听状态
   */
  const startConversationRecording = async () => {
    setSystemState("listening_user");
    setTempText("");

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      console.warn("⚠️ WS 重连中...");
      connectWebSocket();
      setTimeout(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN)
          startRecordingInternal("conversation");
      }, 1000);
      return;
    }
    await startRecordingInternal("conversation");
  };

  /**
   * 开始唤醒词检测
   * 进入唤醒词监听状态
   */
  const startWakeWordDetection = async () => {
    setSystemState("listening_wake");
    setTempText("正在监听唤醒词：小宋小宋...");
    await startRecordingInternal("wake_word");
  };

  // 核心录音函数（支持三种模式：wake_word, conversation, barge_in）
  const startRecordingInternal = async (mode) => {
    // 如果不是打断模式，需要检查 WS 连接
    if (
      mode !== "barge_in" &&
      (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)
    ) {
      return;
    }

    silenceStartRef.current = Date.now();
    isSpeakingRef.current = false;
    manualStopRef.current = false;

    try {
      if (!playCtxRef.current)
        playCtxRef.current = new (
          window.AudioContext || window.webkitAudioContext
        )();
      if (playCtxRef.current.state === "suspended")
        await playCtxRef.current.resume();

      // 这是实现"边播边听"且不自己听自己的关键配置
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      audioCtxRef.current = new (
        window.AudioContext || window.webkitAudioContext
      )();
      const source = audioCtxRef.current.createMediaStreamSource(stream);
      const processor = audioCtxRef.current.createScriptProcessor(
        BUFFER_SIZE,
        1,
        1,
      );
      const inputSampleRate = audioCtxRef.current.sampleRate;

      // 只有在非打断模式下，才发送 start_asr 指令
      if (mode !== "barge_in") {
        const currentMessages = messagesRef.current;
        const history = currentMessages
          .filter(
            (m) => m.role !== "system" && m.status !== "loading" && m.content,
          )
          .map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: m.content,
          }));

        console.log(`🎤 启动录音 (${mode})`);
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: "start_asr",
              taskId: Date.now().toString(),
              mode,
              history,
            }),
          );
        }
      } else {
        console.log("👂 启动打断监听 (Barge-in Mode)...");
      }

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);

        // 处理打断逻辑 (Barge-in)
        if (mode === "barge_in") {
          // 计算音量
          let sum = 0;
          for (let i = 0; i < inputData.length; i++)
            sum += inputData[i] * inputData[i];
          const rms = Math.sqrt(sum / inputData.length);

          // 如果检测到用户说话（音量大于阈值），触发打断
          if (rms > VAD_THRESHOLD) {
            console.log(`⚡ 检测到声音 (RMS: ${rms.toFixed(4)}), 执行打断！`);
            handleInterrupt();
            // 停止处理后续逻辑
            if (window.localProcessor) window.localProcessor.disconnect();
            return;
          }
          // 打断模式下不需要发送音频给后端，也不需要处理 VAD
          return;
        }

        // 处理正常录音逻辑 (非 barge-in)
        const downsampledData = downsampleBuffer(
          inputData,
          inputSampleRate,
          TARGET_SAMPLE_RATE,
        );
        const pcmData = new Int16Array(downsampledData.length);
        for (let i = 0; i < downsampledData.length; i++) {
          let s = Math.max(-1, Math.min(1, downsampledData[i]));
          pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          try {
            wsRef.current.send(pcmData.buffer);
          } catch (e) {}
        }

        if (mode === "conversation") {
          checkVAD(inputData);
        }
      };

      source.connect(processor);
      processor.connect(audioCtxRef.current.destination);
      window.localProcessor = processor;
      window.localStream = stream;
    } catch (err) {
      console.error("麦克风启动失败:", err);
    }
  };

  /**
   * 语音活动检测
   * 检测用户是否在说话，实现静音自动发送功能
   * @param {Float32Array} data - 音频数据
   */
  const checkVAD = (data) => {
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    if (rms > VAD_THRESHOLD) {
      silenceStartRef.current = Date.now();
      isSpeakingRef.current = true;
      if (stateRef.current === "listening_user") startIdleTimer();
    } else {
      if (
        isSpeakingRef.current &&
        Date.now() - silenceStartRef.current > SILENCE_DURATION
      ) {
        handleManualStop();
        isSpeakingRef.current = false;
      }
    }
  };

  /**
   * 停止录音
   * 清理音频资源并根据参数决定是否发送停止指令
   * @param {boolean} sendCmd - 是否向服务器发送停止指令
   */
  const stopRecording = (sendCmd = true) => {
    if (window.localProcessor) {
      window.localProcessor.disconnect();
      window.localProcessor = null;
    }
    if (window.localStream) {
      window.localStream.getTracks().forEach((t) => t.stop());
      window.localStream = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (sendCmd && wsRef.current?.readyState === WebSocket.OPEN)
      wsRef.current.send(JSON.stringify({ type: "stop_asr" }));
  };

  /**
   * 手动停止录音
   * 用户点击按钮手动停止录音并切换到处理状态
   */
  const handleManualStop = () => {
    stopRecording(true);
    manualStopRef.current = true;
    if (stateRef.current === "listening_user") setSystemState("processing");
  };

  /**
   * 系统启动处理
   * 只在第一次被调用时启动唤醒词检测
   */
  const handleSystemStart = async () => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;
    startWakeWordDetection();
  };

  /**
   * 最终化消息状态
   * 将最后一条消息的状态设置为"已读"
   */
  const finalizeMessageStatus = () => {
    setMessages((p) => {
      const n = [...p];
      if (n.length) n[n.length - 1].status = "read";
      return n;
    });
  };

  /**
   * 开始空闲计时器
   * 当用户长时间不操作时，系统会自动返回待机状态
   */
  const startIdleTimer = () => {
    clearIdleTimer();
    idleTimerRef.current = setTimeout(handleIdleTimeout, IDLE_TIMEOUT);
  };

  /**
   * 清除空闲计时器
   * 清除空闲超时计时器
   */
  const clearIdleTimer = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
  };

  /**
   * 空闲超时处理
   * 当用户长时间无操作时执行的处理函数
   */
  const handleIdleTimeout = () => {
    if (isSpeakingRef.current) {
      startIdleTimer();
      return;
    }
    setMessages((p) => [...p, { role: "system", content: "对话已超时" }]);
    startWakeWordDetection();
  };

  /**
   * 处理音频数据包
   * 接收来自服务器的音频流并播放
   * @param {ArrayBuffer} ab - 音频数据缓冲区
   */
  const handleAudioPacket = async (ab) => {
    if (!playCtxRef.current)
      playCtxRef.current = new (
        window.AudioContext || window.webkitAudioContext
      )();
    try {
      const audioBuffer = await playCtxRef.current.decodeAudioData(ab);

      if (sourceRef.current) {
        sourceRef.current.onended = null;
        try {
          sourceRef.current.stop();
        } catch (e) {}
      }

      const source = playCtxRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(playCtxRef.current.destination);
      sourceRef.current = source;

      source.start(0);
      setSystemState("playing_audio");

      setMessages((prev) => {
        const n = [...prev];
        if (n.length && n[n.length - 1].role === "assistant") {
          n[n.length - 1].status = "playing";
          n[n.length - 1].duration = audioBuffer.duration;
        }
        return n;
      });

      // 流式播放时也启动"打断监听"
      startRecordingInternal("barge_in");

      source.onended = () => {
        finalizeMessageStatus();
        console.log("🔊 流式播报完毕，进入对话模式...");
        // 停止打断监听
        stopRecording(false);

        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          connectWebSocket();
          setTimeout(() => startConversationRecording(), 1000);
        } else {
          startConversationRecording();
        }
      };
    } catch (e) {
      finalizeMessageStatus();
      startConversationRecording();
    }
  };

  return (
    <div className="voice-container">
      {showVisionModal && (
        <div className="vision-modal-overlay">
          <div className="vision-modal-content">
            <ModernVision onDetectionComplete={handleVisionDetectionComplete} />
          </div>
        </div>
      )}

      <div className="voice-content">
        <header className="chat-header">
          <h1>🎙️ 智能语音助手</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: isWsConnected ? "#52c41a" : "#ff4d4f",
                boxShadow: `0 0 8px ${isWsConnected ? "#52c41a" : "#ff4d4f"}`,
              }}
              title={isWsConnected ? "连接正常" : "连接断开"}
            />
            <span
              className={`status-badge ${systemState === "idle" ? "" : "connected"}`}
            >
              {systemState === "listening_wake"
                ? "👂 待机中"
                : systemState === "waking_up"
                  ? "🤖 唤醒响应..."
                  : systemState === "listening_user"
                    ? "🎤 聆听中..."
                    : systemState === "processing" ||
                        systemState === "playing_audio"
                      ? "💬 对话中..."
                      : "○ 就绪"}
            </span>
          </div>
        </header>

        <main className="voice-main">
          {messages.map((msg, i) => (
            <div key={i} className={`message-row ${msg.role}`}>
              <Avatar role={msg.role} />
              <div className="message-bubble">
                {msg.role === "assistant" ? (
                  <KaraokeText
                    content={msg.content}
                    status={msg.status}
                    duration={msg.duration}
                  />
                ) : msg.role === "system" ? (
                  <span
                    style={{
                      fontSize: "13px",
                      color: "#999",
                      fontStyle: "italic",
                    }}
                  >
                    {msg.content}
                  </span>
                ) : (
                  <span>{msg.content}</span>
                )}
              </div>
            </div>
          ))}
          {systemState === "processing" && (
            <div className="message-row assistant">
              <Avatar role="assistant" />
              <div className="message-bubble">
                <span className="loading-dots">正在思考</span>
              </div>
            </div>
          )}
          {tempText && (
            <div className="message-row user" style={{ opacity: 0.7 }}>
              <Avatar role="user" />
              <div className="message-bubble">
                {tempText}{" "}
                <span
                  className="loading-dots"
                  style={{ display: "inline-block" }}
                ></span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </main>

        <div className="voice-actions">
          {systemState === "listening_user" ? (
            <button className="btn-mic recording" onClick={handleManualStop}>
              <span style={{ fontSize: "12px", fontWeight: "bold" }}>
                点击
                <br />
                发送
              </span>
            </button>
          ) : systemState === "listening_wake" ? (
            <button className="btn-mic idle" style={{ background: "#52c41a" }}>
              👂
            </button>
          ) : systemState === "playing_audio" ? (
            <button
              className="btn-mic"
              style={{ background: "#ff4d4f", color: "white" }}
              onClick={handleInterrupt}
            >
              ✋
            </button>
          ) : (
            <button className="btn-mic idle" disabled>
              ⏳
            </button>
          )}
          <div className="btn-label">
            {systemState === "listening_wake"
              ? "呼叫'小宋小宋'"
              : systemState === "listening_user"
                ? "正在听... (检测到静音自动发送)"
                : systemState === "playing_audio"
                  ? "AI 正在说话 (点击按钮打断 / 直接说话)"
                  : systemState === "idle"
                    ? "点击页面启动"
                    : "思考中..."}
          </div>
        </div>
      </div>
    </div>
  );
}
