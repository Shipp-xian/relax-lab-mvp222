import { calibration, oneEuro, pinch, swipe } from "./settings.js";

export const HAND_COUNT = 2;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const SMOOTHED_AXES = ["x", "y", "z"];
const unmatchedCost = swipe.maxFrameJump + 0.08;
const oppositeHandCost = 0.17;

function alpha(cutoff, seconds) {
  const step = 2 * Math.PI * cutoff * seconds;
  return step / (1 + step);
}

function smooth(previous, value, weight) {
  return previous + weight * (value - previous);
}

export class OneEuroFilter {
  constructor(value) {
    this.value = value;
    this.raw = value;
    this.derivative = 0;
  }

  update(value, seconds, options) {
    const speed = (value - this.raw) / seconds;
    this.derivative = smooth(this.derivative, speed, alpha(options.derivativeCutoff, seconds));
    const cutoff = options.minCutoff + options.beta * Math.abs(this.derivative);
    this.raw = value;
    this.value = smooth(this.value, value, alpha(cutoff, seconds));
    return this.value;
  }
}

// x/y 均来自 MediaPipe 的归一化坐标。统一换成画面宽度单位再比较距离。
export function handDistance(a, b, aspect) {
  return Math.hypot(a.x - b.x, (a.y - b.y) * aspect);
}

export class HandMotion {
  reset() {
    this.filters = null;
    this.pinchDistanceFilter = null;
    this.previous = null;
  }

  update(points, timestamp, aspect) {
    if (points?.length !== 21) {
      this.reset();
      return null;
    }
    const previous = this.previous;
    const elapsed = previous ? timestamp - previous.time : 0;
    const continuous = previous && elapsed > 0 && elapsed <= swipe.maxFrameGapMs
      && handDistance(previous.rawTip, points[INDEX_TIP], aspect) <= swipe.maxFrameJump;
    const rawPinchDistance = handDistance(points[THUMB_TIP], points[INDEX_TIP], aspect);

    let landmarks;
    if (continuous) {
      landmarks = points.map((point, i) => {
        const filtered = {};
        for (const axis of SMOOTHED_AXES) {
          filtered[axis] = this.filters[i][axis].update(point[axis], elapsed / 1000, oneEuro);
        }
        return filtered;
      });
    } else {
      this.filters = points.map(({ x, y, z }) => ({
        x: new OneEuroFilter(x),
        y: new OneEuroFilter(y),
        z: new OneEuroFilter(z),
      }));
      this.pinchDistanceFilter = new OneEuroFilter(rawPinchDistance);
      landmarks = points.map(({ x, y, z }) => ({ x, y, z }));
    }

    const pinchDistance = continuous
      ? this.pinchDistanceFilter.update(rawPinchDistance, elapsed / 1000, pinch.distanceFilter)
      : rawPinchDistance;
    const tip = landmarks[INDEX_TIP];
    const speed = continuous ? handDistance(previous.tip, tip, aspect) / (elapsed / 1000) : 0;
    const from = continuous ? previous.tip : null;
    this.previous = { time: timestamp, tip, rawTip: points[INDEX_TIP] };
    return { landmarks, tip, from, speed, pinchDistance, canSlice: speed >= swipe.speedThreshold };
  }
}

export class PinchGesture {
  constructor() {
    this.lastTrigger = -Infinity;
    this.resetTracking();
  }

  resetTracking() {
    // 初次入镜或追踪中断后，先看到完整张开，再允许下一次捏合。
    this.state = "waiting";
  }

  update(landmarks, timestamp, aspect, distance = handDistance(landmarks[THUMB_TIP], landmarks[INDEX_TIP], aspect)) {
    const thumb = landmarks[THUMB_TIP];
    const index = landmarks[INDEX_TIP];
    const wasClosed = this.state === "closed";
    let triggered = false;

    if (distance >= pinch.releaseDistance) {
      this.state = "open";
    } else if (distance <= pinch.triggerDistance && this.state === "open") {
      this.state = "closed";
      if (timestamp - this.lastTrigger >= pinch.cooldownMs) {
        this.lastTrigger = timestamp;
        triggered = true;
      }
    }

    return {
      center: { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 },
      distance,
      closed: this.state === "closed",
      suppressSwipe: wasClosed || this.state === "closed" || this.state === "waiting",
      triggered,
    };
  }
}

function palmCenter(points) {
  return { x: (points[0].x + points[9].x) / 2, y: (points[0].y + points[9].y) / 2 };
}

function chooseHandMatches(tracks, observations, timestamp, aspect) {
  const costs = tracks.map((track) => observations.map((observation) => {
    if (!track.palm || timestamp - track.seenAt > swipe.maxFrameGapMs) return Infinity;
    const distance = handDistance(track.palm, observation.palm, aspect);
    if (distance > swipe.maxFrameJump) return Infinity;
    const opposite = track.side && observation.side && track.side !== observation.side;
    return distance + (opposite ? oppositeHandCost : 0);
  }));

  // 两个追踪位一起分配，防止检测结果改变顺序或两手靠近时，先分到的手抢占另一只。
  let best = [-1, -1];
  let bestCost = 2 * unmatchedCost;
  for (let first = -1; first < observations.length; first++) {
    for (let second = -1; second < observations.length; second++) {
      if (first >= 0 && first === second) continue;
      const cost = (first < 0 ? unmatchedCost : costs[0][first]) + (second < 0 ? unmatchedCost : costs[1][second]);
      if (cost < bestCost) {
        best = [first, second];
        bestCost = cost;
      }
    }
  }
  return best;
}

export class HandTracker {
  constructor() {
    this.tracks = Array.from({ length: HAND_COUNT }, () => ({ motion: new HandMotion(), pinch: new PinchGesture() }));
  }

  resetTracking() {
    for (const track of this.tracks) {
      track.palm = null;
      track.motion.reset();
      track.pinch.resetTracking();
    }
  }

  update(detections, timestamp, aspect) {
    const observations = detections.filter(({ landmarks }) => landmarks.length === 21).slice(0, HAND_COUNT)
      .map(({ landmarks, side }) => ({ landmarks, side, palm: palmCenter(landmarks) }));
    const matched = chooseHandMatches(this.tracks, observations, timestamp, aspect);
    const assignment = [...matched];
    for (const [index, observation] of observations.entries()) {
      if (matched.includes(index)) continue;
      let id = this.tracks.findIndex((track, i) => assignment[i] < 0 && observation.side && track.side === observation.side);
      if (id < 0) id = assignment.indexOf(-1);
      assignment[id] = index;
    }

    const hands = [];
    for (const [id, track] of this.tracks.entries()) {
      const observation = observations[assignment[id]];
      if (matched[id] < 0) {
        track.motion.reset();
        track.pinch.resetTracking();
      }
      if (!observation) continue;
      track.palm = observation.palm;
      track.seenAt = timestamp;
      if (matched[id] < 0 || !track.side) track.side = observation.side;

      const motion = track.motion.update(observation.landmarks, timestamp, aspect);
      if (!motion.from) track.pinch.resetTracking();
      const gesture = track.pinch.update(motion.landmarks, timestamp, aspect, motion.pinchDistance);
      hands.push({ id, motion, gesture });
    }
    return hands;
  }
}

export function getHandPlacement(points, aspect) {
  if (!points) return "missing";
  const { x, y, width, height } = calibration.guide;
  const fullyVisible = points.every((point) => (
    point.x > 0.035 && point.x < 0.965 && point.y > 0.035 && point.y < 0.965
  ));
  const palm = palmCenter(points);
  const size = handDistance(points[0], points[9], aspect);
  if (size < calibration.minPalmSize) return "closer";
  if (size > calibration.maxPalmSize) return "farther";
  if (!fullyVisible || palm.x < x || palm.x > x + width || palm.y < y || palm.y > y + height) {
    return "center";
  }
  return "in-frame";
}

export function distanceToSegmentSquared(point, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return (point.x - from.x) ** 2 + (point.y - from.y) ** 2;

  const progress = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared));
  return (point.x - from.x - progress * dx) ** 2 + (point.y - from.y - progress * dy) ** 2;
}
