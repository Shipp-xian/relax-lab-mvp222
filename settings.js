/** 手感调参入口。数值单位与作用写在每个参数旁边。 */
export const swipe = Object.freeze({
  // 以摄像头画面宽度为一个单位。调大更难出刀，调小更灵敏。
  speedThreshold: 0.85,
  // 跟踪超过此间隔或单帧跳过太远时，重建轨迹，避免跨帧误切。
  maxFrameGapMs: 150,
  maxFrameJump: 0.24,
});

export const pinch = Object.freeze({
  // 以摄像头画面宽度为一个单位。闭合和释放阈值之间保持原状态。
  triggerDistance: 0.035,
  releaseDistance: 0.055,
  // 从一次有效闭合开始计时。冷却期间闭合也需要再次张开才能重试。
  cooldownMs: 200,
  // 指尖间距单独走更灵敏的 One Euro，避免短促捏合被手部轨迹的平滑滞后吞掉。
  distanceFilter: { minCutoff: 3.6, beta: 10, derivativeCutoff: 1 },
});

export const bubbleAim = Object.freeze({
  guideDistance: 0.13, // 拇指食指靠近到这个距离开始显示泡泡瞄准提示。
  minEdgeAllowance: 14, // 镜头手势允许超过泡泡边缘的最少 CSS 像素。
  screenEdgeAllowance: 0.022, // 大屏幕用较短边计算额外容差。
  pointerEdgeAllowance: 7, // 鼠标和触摸的 CSS 像素容差。
});

export const game = Object.freeze({
  roundDurationMs: 60_000,
  comboWindowMs: 1_900,
  pointsPerTarget: 10,
});

export const oneEuro = Object.freeze({
  minCutoff: 1.5, // Hz。调小能压住静止抖动，也会增加慢移延迟。
  beta: 2.8, // 调大让快速挥手时更跟手。
  derivativeCutoff: 1, // Hz。用于平滑速度估计。
});

export const calibration = Object.freeze({
  // 框的位置和尺寸以摄像头画面宽高为基准，从左上角量起。
  guide: { x: 0.18, y: 0.10, width: 0.64, height: 0.80 },
  holdMs: 550, // 手持续在框内多久后允许开始。
  minPalmSize: 0.07, // 手腕到中指根部的最小距离，单位为画面宽度。
  maxPalmSize: 0.29,
});
