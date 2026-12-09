import { HAND_COUNT } from "./gestures.js";

const root = new URL("../vendor/mediapipe/", import.meta.url);

export function getCameraError(error) {
  switch (error?.name) {
    case "NotAllowedError":
      return ["摄像头权限未开启", "允许浏览器访问摄像头后重试，也可以用鼠标测试。"];
    case "NotFoundError":
      return ["没有找到摄像头", "请连接或启用摄像头，也可以用鼠标测试。"];
    case "NotReadableError":
      return ["摄像头暂时不可用", "检查系统权限，并关闭占用摄像头的其他应用后重试。"];
    case "InsecureContextError":
      return ["当前地址无法使用摄像头", "请用 Live Server 在 localhost 打开，或使用 HTTPS 地址。"];
    case "TrackEndedError":
      return ["摄像头已断开", "重新连接后重试，或切换到鼠标测试。"];
    default:
      return ["手部识别启动或运行失败", "请用 Chrome 或 Edge 重试，并检查解压后的 vendor 目录是否完整。"];
  }
}

export function createCamera(video, { onStream, onFrame, onError }) {
  let stream;
  let landmarker;
  let pendingFrame;
  let cancelFrame;
  let lastVideoTime = -1;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    if (pendingFrame !== undefined) cancelFrame(pendingFrame);
    stream?.getTracks().forEach((track) => track.stop());
    video.pause();
    video.srcObject = null;
    landmarker?.close();
  }

  function fail(error) {
    if (closed) return;
    close();
    onError(error);
  }

  function tick(timestamp) {
    pendingFrame = undefined;
    if (closed) return;
    try {
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const result = landmarker.detectForVideo(video, timestamp);
        const handedness = result.handedness ?? result.handednesses;
        const detections = result.landmarks.map((landmarks, index) => {
          const category = handedness?.[index]?.[0];
          return { landmarks, side: category?.score >= 0.75 ? category.categoryName : undefined };
        });
        onFrame(detections, timestamp);
      }
      if (!closed) pendingFrame = requestFrame(tick);
    } catch (error) {
      fail(error);
    }
  }

  const requestFrame = video.requestVideoFrameCallback
    ? video.requestVideoFrameCallback.bind(video)
    : requestAnimationFrame;
  cancelFrame = video.cancelVideoFrameCallback
    ? video.cancelVideoFrameCallback.bind(video)
    : cancelAnimationFrame;

  async function start() {
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new DOMException("Use localhost or HTTPS", "InsecureContextError");
      }
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      });
      if (closed) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = acquired;
      stream.getVideoTracks()[0].addEventListener("ended", () => {
        fail(new DOMException("Camera track ended", "TrackEndedError"));
      });
      video.srcObject = stream;
      await video.play();
      if (closed) return;
      onStream(video.videoWidth, video.videoHeight);

      const { FilesetResolver, HandLandmarker } = await import(new URL("vision_bundle.mjs", root));
      if (closed) return;
      const fileset = await FilesetResolver.forVisionTasks(new URL("wasm/", root).href.replace(/\/$/, ""));
      if (closed) return;
      const loaded = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL("hand_landmarker.task", root).href, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: HAND_COUNT,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
      if (closed) {
        loaded.close();
        return;
      }
      landmarker = loaded;
      pendingFrame = requestFrame(tick);
    } catch (error) {
      fail(error);
    }
  }

  return { close, start };
}
