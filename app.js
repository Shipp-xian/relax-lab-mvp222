import { createCamera, getCameraError } from "./camera.js";
import { drawHandSkeleton } from "./art.js";
import { getHandPlacement, HandTracker } from "./gestures.js";
import { Round } from "./round.js";
import { GameScene } from "./scene.js";
import { calibration, swipe } from "./settings.js";

const byId = (id) => document.getElementById(id);
const stage = byId("stage");
const fullscreenButtons = stage.querySelectorAll("[data-fullscreen-toggle]");
const canvas = byId("scene");
const video = byId("camera");
const preview = byId("camera-preview");
const overlay = byId("camera-overlay");
const overlayContext = overlay.getContext("2d");
const statusText = byId("calibration-status");
const calibrationHint = byId("calibration-hint");
const startButton = byId("start-practice");
const retryButton = byId("retry-camera");
const practiceHint = byId("play-hint");
const roundTime = byId("round-time");
const hitIndicator = byId("hit-indicator");
const scene = new GameScene(canvas, { onHit: recordHit, onFrame: updateRound });

const placementHelp = {
  missing: ["请把手伸入画面", "张开手掌，让手腕和手指都能看见。双手也可以一起入镜。"],
  center: ["请把手移到引导框中央", "让手腕和指尖完整入镜。"],
  closer: ["请把手稍微靠近一些", "掌心朝向摄像头，手腕和指尖保持入镜。"],
  farther: ["请把手稍微放远一些", "留一点空间，方便之后横向挥动。"],
};

let screen = "home";
let mode;
let camera;
let frameAspect = 0.75;
let stableSince;
let lastFrame;
let round;
let handTracker = new HandTracker();
let audio;
let soundEnabled = true;
let announcementAnimation;
let nativeFullscreen = false;

function setExpanded(expanded) {
  stage.toggleAttribute("data-expanded", expanded);
  document.documentElement.classList.toggle("game-expanded", expanded);
  for (const button of fullscreenButtons) button.textContent = expanded ? "退出全屏" : "进入全屏";
}

function enterFullscreen() {
  setExpanded(true);
  if (document.fullscreenEnabled && !document.fullscreenElement && typeof stage.requestFullscreen === "function") {
    void stage.requestFullscreen().catch(() => {
      // 嵌入页或设备可能拒绝浏览器全屏，游戏区仍可铺满当前窗口。
    });
  }
}

function exitFullscreen() {
  setExpanded(false);
  if (document.fullscreenElement === stage) void document.exitFullscreen().catch(() => {});
}

document.addEventListener("fullscreenchange", () => {
  const active = document.fullscreenElement === stage;
  if (active && !stage.hasAttribute("data-expanded")) {
    exitFullscreen();
  } else if (!active && nativeFullscreen) {
    setExpanded(false);
    if (screen === "home") byId("enable-camera").focus();
  }
  nativeFullscreen = active;
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && stage.hasAttribute("data-expanded") && document.fullscreenElement !== stage) {
    exitFullscreen();
  }
});

for (const button of fullscreenButtons) {
  button.addEventListener("click", () => {
    if (stage.hasAttribute("data-expanded")) exitFullscreen();
    else enterFullscreen();
  });
}

function audioReady() {
  if (!soundEnabled || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {
    // 音频设备不可用时仍可练习。
  }
}

function playChime(kind) {
  if (!soundEnabled || audio?.state !== "running") return;
  const start = audio.currentTime;
  const bubble = kind === "bubble";
  const tones = bubble ? [[500, 0.067, 0], [265, 0.040, 0.013]] : [[620, 0.06, 0], [940, 0.027, 0.012]];
  for (const [frequency, volume, delay] of tones) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const time = start + delay;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * (bubble ? 0.47 : 1.25), time + 0.07);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.135);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.14);
  }
}

function updateScore() {
  byId("round-score").textContent = String(round.score);
  byId("hit-count").textContent = String(round.fruit);
  byId("pop-count").textContent = String(round.bubble);
  byId("best-combo").textContent = String(round.bestCombo);
}

function recordHit(targets) {
  const now = performance.now();
  const feedback = round?.record(targets, now);
  if (!feedback) {
    updateRound(now);
    return null;
  }
  const kind = targets[0].kind;
  const { combo, points } = feedback;
  updateScore();
  playChime(kind);
  hitIndicator.dataset.kind = kind;
  hitIndicator.dataset.combo = String(combo > 1);
  const label = combo > 1 ? combo + " 连击" : kind === "bubble" ? "啵！" : "切中";
  hitIndicator.textContent = label + "  +" + points;
  announcementAnimation?.cancel();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  announcementAnimation = hitIndicator.animate([
    { opacity: 0, transform: reduced ? "translate(-50%, 0)" : "translate(-50%, 6px)" },
    { opacity: 1, transform: "translate(-50%, 0)", offset: 0.18 },
    { opacity: 1, transform: "translate(-50%, 0)", offset: 0.58 },
    { opacity: 0, transform: reduced ? "translate(-50%, 0)" : "translate(-50%, -9px)" },
  ], { duration: 620, easing: "ease-out" });
  return feedback;
}

function setScreen(next, nextMode) {
  screen = next;
  mode = nextMode;
  stage.dataset.screen = screen;
  stage.dataset.mode = mode ?? "";
  byId("home-screen").hidden = screen !== "home";
  byId("calibration-screen").hidden = screen !== "calibrate";
  byId("play-screen").hidden = screen !== "play";
  byId("results-screen").hidden = screen !== "results";
  byId("counter-card").hidden = screen !== "play";
  scene.open(screen);
  announcementAnimation?.cancel();
  byId("card-title").textContent = screen === "calibrate" ? "校准提示" : "怎么玩";
  updateInstructions();
}

function updateInstructions() {
  let first = ["挥手切水果", "用食指快速划过水果。慢移时可以瞄准。"];
  let second = ["捏合戳泡泡", "瞄到泡泡时边缘会亮起，这时捏合拇指和食指。"];
  if (screen === "calibrate") {
    first = ["对准引导框", "张开手掌，让手腕和指尖都在镜头里。也可以把双手一起伸进来。"];
    second = ["看着屏幕里的手", "游戏区会显示镜像手部骨架。两只手可以分别挥切和捏合。"];
  } else if (mode === "mouse" && screen === "play") {
    first = ["点击上浮的目标", "点击水果模拟切开，点击泡泡模拟戳破。"];
    second = ["连续命中连击", "快速命中下一个目标，粒子和命中反馈会增强。"];
  }
  byId("step-one-title").textContent = first[0];
  byId("step-one-text").textContent = first[1];
  byId("step-two-title").textContent = second[0];
  byId("step-two-text").textContent = second[1];
}

function clearTracking() {
  handTracker.resetTracking();
  stableSince = undefined;
  lastFrame = undefined;
  scene.clearHands();
}

function stopCamera() {
  camera?.close();
  camera = null;
  preview.hidden = true;
  clearTracking();
}

function setCalibration(state, headline, detail) {
  statusText.parentElement.dataset.state = state;
  if (statusText.textContent !== headline) statusText.textContent = headline;
  if (calibrationHint.textContent !== detail) calibrationHint.textContent = detail;
  retryButton.hidden = state !== "error";
  startButton.hidden = state === "error";
  startButton.disabled = state !== "ready";
}

function configurePreview(width, height) {
  frameAspect = height / width;
  preview.style.setProperty("--camera-ratio", width + " / " + height);
  preview.style.setProperty("--camera-aspect", width / height);
  overlay.width = Math.min(width, 480);
  overlay.height = Math.round(overlay.width * frameAspect);
  preview.hidden = false;
  byId("preview-placeholder").hidden = true;
  setCalibration("loading", "正在载入手部识别…", "模型从本地工程加载。");
  drawPreview([], false);
}

function drawPreview(hands, isReady) {
  const ctx = overlayContext;
  const { width, height } = overlay;
  ctx.clearRect(0, 0, width, height);
  if (screen === "calibrate") {
    const guide = calibration.guide;
    ctx.beginPath();
    ctx.roundRect(guide.x * width, guide.y * height, guide.width * width, guide.height * height, 14);
    ctx.strokeStyle = isReady ? "#c7f7ba" : "#fffae6";
    ctx.lineWidth = isReady ? 3.2 : 2.2;
    ctx.setLineDash(isReady ? [] : [8, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const { id, motion } of hands) {
    const points = motion.landmarks.map((point) => ({ x: (1 - point.x) * width, y: point.y * height }));
    drawHandSkeleton(ctx, points, id, 0.90);
  }
}

function onCameraFrame(detections, timestamp) {
  if (lastFrame !== undefined && timestamp - lastFrame > swipe.maxFrameGapMs) stableSince = undefined;
  lastFrame = timestamp;
  const hands = handTracker.update(detections, timestamp, frameAspect);
  if (screen === "calibrate") {
    const placements = hands.map(({ motion }) => getHandPlacement(motion.landmarks, frameAspect));
    if (!placements.includes("in-frame")) {
      stableSince = undefined;
      setCalibration("adjust", ...placementHelp[placements[0] ?? "missing"]);
    } else {
      stableSince ??= timestamp;
      if (timestamp - stableSince >= calibration.holdMs) {
        const hint = hands.length > 1 ? "已识别双手。食指快划切水果，食指和拇指捏合戳泡泡。" : "食指快划切水果，食指和拇指捏合戳泡泡。";
        setCalibration("ready", "位置合适，可以开始", hint);
      } else {
        setCalibration("adjust", "找到手了，请稍等", "把手稳稳地放在框内。");
      }
    }
    drawPreview(hands, !startButton.disabled);
  } else if (screen === "play" && mode === "hand") {
    const guidance = ["手移出画面了，请把手伸回镜头中。", "已识别一只手。快划切水果，捏合戳泡泡。", "已识别双手。快划切水果，捏合戳泡泡。"];
    const hint = guidance[hands.length];
    if (practiceHint.textContent !== hint) practiceHint.textContent = hint;
    drawPreview(hands, false);
    scene.hands(hands, timestamp);
  }
}

function startCamera() {
  stopCamera();
  setScreen("calibrate", "hand");
  byId("preview-placeholder").hidden = false;
  setCalibration("loading", "正在开启摄像头…", "请在浏览器弹窗中允许访问摄像头。");
  byId("from-calibration").focus();
  camera = createCamera(video, {
    onStream: configurePreview,
    onFrame: onCameraFrame,
    onError(error) {
      stopCamera();
      if (screen === "play") {
        mode = "mouse";
        stage.dataset.mode = mode;
        byId("mode-label").textContent = "鼠标测试";
        practiceHint.textContent = "摄像头已断开，本局可继续用鼠标。";
        updateInstructions();
        console.warn("摄像头或手部识别中断", error);
        return;
      }
      setScreen("calibrate", "hand");
      byId("preview-placeholder").hidden = false;
      setCalibration("error", ...getCameraError(error));
      retryButton.focus();
      console.warn("摄像头或手部识别不可用", error);
    },
  });
  void camera.start();
}

function startRound(nextMode) {
  audioReady();
  if (nextMode === "mouse") stopCamera();
  clearTracking();
  handTracker = new HandTracker();
  const now = performance.now();
  round = new Round(now);
  setScreen("play", nextMode);
  updateScore();
  updateRound(now);
  byId("mode-label").textContent = nextMode === "mouse" ? "鼠标测试" : "手势对局";
  practiceHint.textContent = nextMode === "mouse" ? "点击水果或泡泡。" : "快划切水果，捏合戳泡泡。";
  byId("from-play").focus();
}

function updateRound(now) {
  if (screen !== "play") return;
  const remaining = Math.ceil(round.timeLeft(now) / 1000);
  const label = Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  if (roundTime.textContent !== label) {
    roundTime.textContent = label;
    roundTime.dateTime = "PT" + remaining + "S";
    roundTime.closest(".hud").classList.toggle("is-ending", remaining <= 10);
  }
  if (!remaining) finishRound();
}

function finishRound() {
  stopCamera();
  byId("final-score").textContent = String(round.score);
  byId("final-fruit").textContent = String(round.fruit);
  byId("final-bubble").textContent = String(round.bubble);
  byId("final-combo").textContent = String(round.bestCombo);
  setScreen("results", mode);
  byId("results-title").focus();
}

function goHome() {
  stopCamera();
  round = null;
  setScreen("home");
  exitFullscreen();
  byId("enable-camera").focus();
}

byId("enable-camera").addEventListener("click", () => {
  enterFullscreen();
  startCamera();
});
retryButton.addEventListener("click", startCamera);
byId("mouse-mode").addEventListener("click", () => startRound("mouse"));
byId("calibration-mouse").addEventListener("click", () => startRound("mouse"));
startButton.addEventListener("click", () => startRound("hand"));
byId("from-calibration").addEventListener("click", goHome);
byId("from-play").addEventListener("click", goHome);
byId("from-results").addEventListener("click", goHome);
byId("replay").addEventListener("click", () => {
  if (mode === "hand") startCamera();
  else startRound("mouse");
});

canvas.addEventListener("click", (event) => {
  if (screen !== "play" || mode !== "mouse") return;
  audioReady();
  scene.click(event);
});

byId("sound").addEventListener("click", (event) => {
  soundEnabled = !soundEnabled;
  event.currentTarget.setAttribute("aria-pressed", String(soundEnabled));
  byId("sound-label").textContent = soundEnabled ? "音效开" : "音效关";
  audioReady();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden || mode !== "hand") return;
  clearTracking();
  if (screen === "calibrate" && retryButton.hidden) {
    setCalibration("adjust", "请把手伸入画面", "让手腕和手指留在画面中。");
  }
});
window.addEventListener("pagehide", () => {
  if (camera) {
    stopCamera();
    round = null;
    setScreen("home");
  }
  exitFullscreen();
});
