/*
 * @Author: songyanan
 * @Date: 2026-01-28 10:18:27
 * @LastEditors: songyanan
 * @LastEditTime: 2026-02-05 10:01:13
 * @Description: 人脸、溯源码识别
 */
import React, { useRef, useEffect, useState } from "react";
import Human from "@vladmandic/human";
import { Html5Qrcode } from "html5-qrcode";
import { humanConfig } from "./config";

import "./index.scss";

/**
 * 视觉扫描组件 - 支持人脸识别和二维码扫描
 * @param {Function} onDetectionComplete - 识别完成回调函数
 */
export default function VisionScanner({ onDetectionComplete }) {
  // 视频元素引用
  const videoRef = useRef(null);
  // 画布元素引用
  const canvasRef = useRef(null);
  // Human.js实例状态
  const [human, setHuman] = useState(null);
  // 当前状态文本
  const [status, setStatus] = useState("正在初始化视觉引擎...");

  // 二维码识别结果状态
  const [qrResult, setQrResult] = useState("");
  // 人脸识别结果状态
  const [faceResult, setFaceResult] = useState("");

  // 二维码扫描器实例引用
  const qrScannerRef = useRef(null);
  // 摄像头启动状态标记
  const isCameraStarting = useRef(false);
  // 上次回调时间戳（用于节流）
  const lastCallbackTime = useRef(0);

  // 组件初始化 - 初始化Human.js引擎
  useEffect(() => {
    const initHuman = async () => {
      try {
        // 创建Human.js实例
        const humanInstance = new Human(humanConfig);
        // 加载模型
        await humanInstance.load();
        // 预热模型
        await humanInstance.warmup();
        // 设置Human.js实例到状态
        setHuman(humanInstance);
        // 更新状态为等待识别
        setStatus("请将人脸或二维码移入框内");
      } catch (err) {
        // 初始化失败时更新状态
        setStatus("初始化失败: " + err);
      }
    };
    // 执行初始化
    initHuman();

    // 组件卸载时清理资源
    return () => {
      if (qrScannerRef.current) {
        qrScannerRef.current.stop().catch((e) => console.warn(e));
      }
    };
  }, []);

  /**
   * 上报识别结果给父组件
   * @param {string} type - 识别类型 ('qr' 或 'face')
   * @param {any} data - 识别数据
   */
  const reportToParent = (type, data) => {
    const now = Date.now();
    // 节流：确保两次回调之间至少间隔1.5秒
    if (now - lastCallbackTime.current > 1500) {
      lastCallbackTime.current = now;
      console.log(`📡 [触发识别] ${type}:`, data);
      // 如果父组件提供了回调函数，则执行回调
      if (typeof onDetectionComplete === "function") {
        onDetectionComplete({ type, data });
      }
    }
  };

  /**
   * 启动摄像头
   * 初始化二维码扫描器和视频流
   */
  const startCamera = async () => {
    // 如果已经存在扫描器或正在启动摄像头，则返回
    if (qrScannerRef.current || isCameraStarting.current) return;
    isCameraStarting.current = true;

    // 创建二维码扫描器实例
    const qrScanner = new Html5Qrcode("reader");
    qrScannerRef.current = qrScanner;

    try {
      // 启动二维码扫描器
      await qrScanner.start(
        { facingMode: "user" }, // 使用前置摄像头
        {
          fps: 15, // 帧率
          qrbox: { width: 300, height: 300 }, // 二维码识别框大小
          aspectRatio: 1.0, // 纵横比
        },
        // 二维码解码成功的回调函数
        (decodedText) => {
          setQrResult((prev) => {
            // 如果识别结果与之前不同，则触发回调
            if (prev !== decodedText) {
              setFaceResult(""); // 清空人脸识别结果
              reportToParent("qr", decodedText); // 上报二维码结果
              return decodedText;
            }
            return prev;
          });
        },
        () => {},
      );

      // 获取视频元素并设置样式
      const videoElement = document.querySelector("#reader video");
      if (videoElement) {
        videoElement.style.width = "100%";
        videoElement.style.height = "100%";
        videoElement.style.objectFit = "cover";
        videoRef.current = videoElement;
        // 添加播放事件监听器，开始人脸检测循环
        videoElement.addEventListener("play", loopDetection);
      }
    } catch (err) {
      // 摄像头启动失败时更新状态
      setStatus("摄像头启动失败");
      isCameraStarting.current = false;
    }
  };

  // 当Human.js实例准备好时启动摄像头
  useEffect(() => {
    if (human) startCamera();
  }, [human]);

  /**
   * 人脸检测循环
   * 持续检测视频流中的人脸并绘制UI
   */
  const loopDetection = async () => {
    // 如果没有视频元素、Human实例或视频暂停，则返回
    if (!videoRef.current || !human || videoRef.current.paused) return;

    try {
      // 使用Human.js检测视频中的人脸
      const result = await human.detect(videoRef.current);

      // 如果存在画布元素，则绘制检测结果
      if (canvasRef.current) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");

        // 同步画布尺寸与视频尺寸
        if (canvas.width !== videoRef.current.clientWidth) {
          canvas.width = videoRef.current.clientWidth;
          canvas.height = videoRef.current.clientHeight;
        }
        // 清空画布
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // 定义ROI区域（红框）- 检测区域的尺寸
        const rectSize = 300;
        const roiX = (canvas.width - rectSize) / 2; // ROI区域X坐标
        const roiY = (canvas.height - rectSize) / 2; // ROI区域Y坐标

        // 绘制红框表示检测区域
        ctx.strokeStyle = "rgba(255, 0, 0, 0.8)";
        ctx.lineWidth = 4;
        ctx.strokeRect(roiX, roiY, rectSize, rectSize);

        // 在红框上方绘制提示文案
        ctx.font = "14px Arial";
        ctx.fillStyle = "rgba(255, 0, 0, 0.8)";
        ctx.fillText("请将人脸移入红框内", roiX, roiY - 10);

        // 如果检测到人脸
        if (result.face && result.face.length > 0) {
          const face = result.face[0]; // 获取第一个人脸

          // 计算缩放比例，将检测结果映射到画布坐标系
          const scaleX = canvas.width / videoRef.current.videoWidth;
          const scaleY = canvas.height / videoRef.current.videoHeight;

          // 计算人脸框在画布上的位置
          const faceX = face.box[0] * scaleX;
          const faceY = face.box[1] * scaleY;
          const faceW = face.box[2] * scaleX;
          const faceH = face.box[3] * scaleY;
          // 计算人脸中心点
          const faceCenterX = faceX + faceW / 2;
          const faceCenterY = faceY + faceH / 2;

          // 判断人脸中心点是否在ROI区域内
          const isInside =
            faceCenterX > roiX &&
            faceCenterX < roiX + rectSize &&
            faceCenterY > roiY &&
            faceCenterY < roiY + rectSize;

          // 获取人脸距离（米）和性别称谓
          const distance = face.distance || 0;
          const genderTitle = face.gender === "male" ? "先生" : "女士";

          if (isInside) {
            // 如果人脸在ROI区域内
            const age = Math.round(face.age); // 年龄
            // 格式化距离字符串
            const distStr =
              distance > 0 ? `${distance.toFixed(1)}米` : "测距中...";

            // 更新人脸识别结果显示
            const faceInfo = `${age}岁 | ${genderTitle} | ${distStr}`;
            setFaceResult(faceInfo);
            setQrResult(""); // 清空二维码识别结果

            // 绘制蓝色成功框
            ctx.strokeStyle = "#1890ff";
            ctx.lineWidth = 4;
            ctx.strokeRect(faceX, faceY, faceW, faceH);

            // 绘制文字背景
            ctx.fillStyle = "rgba(24, 144, 255, 0.8)";
            ctx.fillRect(faceX, faceY + faceH, faceW, 30);
            ctx.fillStyle = "#fff";
            ctx.font = "14px Arial";
            ctx.fillText("识别成功", faceX + 5, faceY + faceH + 20);

            // 如果距离小于0.5米，触发回调（避免频繁触发）
            if (distance > 0 && distance < 0.5) {
              reportToParent("face", { genderTitle, distance });
            }
          } else {
            // 如果人脸不在ROI区域内，显示灰色提示
            setFaceResult("");
            ctx.strokeStyle = "rgba(200, 200, 200, 0.5)";
            ctx.lineWidth = 2;
            ctx.strokeRect(faceX, faceY, faceW, faceH);
            ctx.fillStyle = "#ccc";
            ctx.font = "14px Arial";
            ctx.fillText("请移入框内", faceX, faceY - 5);
          }
        } else {
          // 没有检测到人脸时清空结果
          setFaceResult("");
        }
      }
    } catch (e) {
      // 忽略检测错误
      console.log("检测错误:", e);
    }

    // 继续下一帧检测
    requestAnimationFrame(loopDetection);
  };

  return (
    <div className="vision-scanner-container">
      <h3>👁️ 自动识别中</h3>
      {/* 状态显示 */}
      <p className="status">{status}</p>
      {/* 扫描容器 */}
      <div className="scanner-container">
        {/* 二维码扫描器容器 */}
        <div id="reader" className="reader"></div>
        {/* 人脸识别画布 */}
        <canvas ref={canvasRef} className="canvas" />
        {/* 识别结果展示 */}
        {(qrResult || faceResult) && (
          <div className="result-container">
            {qrResult && <div className="result">📷 二维码: {qrResult}</div>}
            {faceResult && (
              <div className="result face-result">👤 人脸: {faceResult}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
