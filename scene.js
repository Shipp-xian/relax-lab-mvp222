import { bubbles, drawBubble, drawCut, drawField, drawFruit, drawHandSkeleton, drawPop, ellipse, fruits, handColors } from "./art.js";
import { distanceToSegmentSquared } from "./gestures.js";
import { bubbleAim } from "./settings.js";

const lanes = [0.29, 0.71, 0.15, 0.56, 0.85, 0.41];
const spawnOrder = ["fruit", "bubble", "fruit", "bubble", "bubble", "fruit"];

export class GameScene {
  constructor(canvas, { onHit, onFrame }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onHit = onHit;
    this.onFrame = onFrame;
    this.motionSetting = matchMedia("(prefers-reduced-motion: reduce)");
    this.open("home");
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.lastTime = performance.now();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const pixelRatio = Math.min(devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && pixelRatio === this.pixelRatio) return;
    this.clearHands();
    this.effects = [];
    this.pixelRatio = pixelRatio;
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.pixelRatio);
    this.canvas.height = Math.round(height * this.pixelRatio);
  }

  open(screen) {
    this.screen = screen;
    this.targets = [];
    this.effects = [];
    this.clearHands();
    this.pulse = 0;
    this.pulseStrength = 0;
    if (screen !== "play") return;

    this.sequence = 0;
    this.paletteIndex = { fruit: 0, bubble: 0 };
    this.spawnIn = 0.95;
    this.spawn("fruit", 0.53, 0.32, 0);
    this.spawn("bubble", 0.75, 0.20, 0);
  }

  clearHands() {
    this.handVisuals = new Map();
  }

  spawn(kind, lane, progress = 0, drift = Math.random() * 2 - 1) {
    const palettes = kind === "fruit" ? fruits : bubbles;
    this.targets.push({
      kind,
      palette: palettes[this.paletteIndex[kind]++ % palettes.length],
      baseLane: lane,
      age: 0,
      progress,
      rise: 0.10 + Math.random() * 0.028,
      radiusFactor: (kind === "fruit" ? 0.88 : 0.80) + Math.random() * 0.20,
      drift,
    });
  }

  measure(target) {
    const radius = Math.max(23, Math.min(43, this.width * 0.057)) * target.radiusFactor;
    return {
      x: target.baseLane * this.width + Math.sin(target.age * 1.24) * 16 * target.drift,
      y: this.height + 1.17 * radius - target.progress * (this.height + 2.5 * radius),
      radius: radius * (1 + 0.029 * Math.sin(target.age * 2.35)),
      rotation: 0.14 * Math.sin(target.age * 1.18 + target.baseLane * 6) * target.drift,
    };
  }

  toField(point) {
    return { x: (1 - point.x) * this.width, y: point.y * this.height };
  }

  hands(hands, now) {
    if (this.screen !== "play") return;
    const trackedIds = new Set(hands.map(({ id }) => id));
    for (const id of this.handVisuals.keys()) {
      if (!trackedIds.has(id)) this.handVisuals.delete(id);
    }
    for (const hand of hands) this.updateHand(hand, now);
  }

  updateHand({ id, motion, gesture }, now) {
    if (this.screen !== "play") return;
    const visual = this.handVisuals.get(id) ?? { trail: [] };
    const to = this.toField(motion.tip);
    const from = motion.from ? this.toField(motion.from) : null;
    const fast = motion.canSlice && !gesture.suppressSwipe;
    visual.points = motion.landmarks.map((point) => this.toField(point));
    visual.tip = { ...to, fast };
    visual.at = now;
    const center = gesture.distance <= bubbleAim.guideDistance ? this.toField(gesture.center) : null;
    const bubble = center && (!gesture.suppressSwipe || gesture.triggered) ? this.aimBubble(center, to) : null;
    visual.pinchCursor = center ? { ...center, closed: gesture.closed, aiming: Boolean(bubble) } : null;
    visual.aimedBubble = gesture.triggered ? null : bubble;

    if (!from || gesture.suppressSwipe) {
      visual.trail = [];
    } else {
      visual.trail.push({ from, to, at: now, fast });
    }
    this.handVisuals.set(id, visual);
    if (fast && from) this.slice(from, to);
    if (gesture.triggered && bubble) this.hitTargets([bubble], 0);
  }

  click(event) {
    if (this.screen !== "play") return;
    const bounds = this.canvas.getBoundingClientRect();
    const point = {
      x: (event.clientX - bounds.left) * this.width / bounds.width,
      y: (event.clientY - bounds.top) * this.height / bounds.height,
    };
    const target = this.targets.findLast((candidate) => (
      this.intersects(candidate, point, point, candidate.kind === "bubble" ? bubbleAim.pointerEdgeAllowance : 2)
    ));
    if (target) this.hitTargets([target], -0.18);
  }

  intersects(target, from, to, tolerance) {
    const bounds = this.measure(target);
    const radius = bounds.radius * (target.kind === "fruit" ? 0.94 : 1);
    return distanceToSegmentSquared(bounds, from, to) <= (radius + tolerance) ** 2;
  }

  slice(from, to) {
    const hits = this.targets.filter((target) => target.kind === "fruit" && this.intersects(target, from, to, 4));
    this.hitTargets(hits, Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2);
  }

  aimBubble(center, tip) {
    const padding = Math.max(bubbleAim.minEdgeAllowance, Math.min(this.width, this.height) * bubbleAim.screenEdgeAllowance);
    let closest = null;
    let bestDistance = Infinity;
    for (const target of this.targets) {
      if (target.kind !== "bubble") continue;
      const bounds = this.measure(target);
      const distance = distanceToSegmentSquared(bounds, center, tip);
      if (distance <= (bounds.radius + padding) ** 2 && distance < bestDistance) {
        closest = target;
        bestDistance = distance;
      }
    }
    return closest;
  }

  hitTargets(hits, angle) {
    if (this.screen !== "play" || !hits.length) return;
    const feedback = this.onHit(hits);
    if (!feedback) return;

    this.targets = this.targets.filter((target) => !hits.includes(target));
    for (const target of hits) this.makeEffect(target, angle, feedback.combo);
    this.pulse = 1;
    this.pulseStrength = Math.min(0.018, 0.010 + feedback.combo * 0.0016);
  }

  makeEffect(target, angle, combo) {
    const bounds = this.measure(target);
    const { kind, palette } = target;
    const quantity = (kind === "fruit" ? 18 : 11) + Math.min(combo - 1, 4) * 3;
    const seeds = Array.from({ length: quantity }, (_, index) => ({
      angle: index / quantity * Math.PI * 2 + Math.random() * 0.34,
      speed: 45 + Math.random() * (kind === "fruit" ? 135 : 100),
      radius: 1.7 + Math.random() * 3.1,
      color: index % 2 ? palette.spark : (palette.leaf ?? palette.edge),
      sparkle: index % 4 === 0,
    }));
    this.effects.push({ ...bounds, kind, palette, rotation: angle, age: 0, duration: kind === "fruit" ? 0.56 : 0.52, seeds });
  }

  update(seconds, now) {
    this.spawnIn -= seconds;
    if (this.spawnIn <= 0) {
      const slot = this.sequence++ % lanes.length;
      this.spawn(spawnOrder[slot], lanes[slot]);
      this.spawnIn = 1.10 + Math.random() * 0.65;
    }
    for (const target of this.targets) {
      target.age += seconds;
      target.progress += seconds * target.rise;
    }
    this.targets = this.targets.filter((target) => target.progress < 1);
    for (const effect of this.effects) effect.age += seconds;
    this.effects = this.effects.filter((effect) => effect.age < effect.duration);
    for (const visual of this.handVisuals.values()) {
      visual.trail = visual.trail.filter((segment) => now - segment.at <= 155);
    }
    this.pulse = Math.max(0, this.pulse - seconds * 4.4);
  }

  drawHands(now) {
    for (const [id, visual] of this.handVisuals) {
      if (now - visual.at >= 180) continue;
      this.drawHand(id, visual, now);
    }
  }

  drawHand(id, visual, now) {
    const ctx = this.ctx;
    const palette = handColors[id];
    const scale = this.width < 500 ? 0.84 : 1;
    drawHandSkeleton(ctx, visual.points, id, scale);
    ctx.save();
    ctx.lineCap = "round";
    for (const { from, to, at, fast } of visual.trail) {
      ctx.globalAlpha = (1 - (now - at) / 155) * (fast ? 0.87 : 0.26);
      ctx.lineWidth = fast ? 5 : 2.2;
      ctx.strokeStyle = fast ? "#fffdf0" : palette.line;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (visual.pinchCursor) {
      const { x, y, closed, aiming } = visual.pinchCursor;
      const size = closed || aiming ? 12 : 9;
      ellipse(ctx, x, y, size, size, "#fffdf0af");
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.strokeStyle = palette.cursor;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    const { x, y, fast } = visual.tip;
    ellipse(ctx, x, y, fast ? 9 : 7, fast ? 9 : 7, "#fffdf1e8");
    ellipse(ctx, x, y, 3.3, 3.3, palette.cursor);
    ctx.restore();
  }

  frame(now) {
    const seconds = Math.min(0.085, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.onFrame(now);

    const { ctx, width, height } = this;
    const reduced = this.motionSetting.matches;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawField(ctx, width, height, this.screen === "home", reduced ? 0 : now / 1000);
    if (this.screen === "play") {
      this.update(seconds, now);
      ctx.save();
      if (!reduced && this.pulse > 0) {
        const zoom = 1 + this.pulse * this.pulseStrength;
        ctx.translate(width / 2 * (1 - zoom), height / 2 * (1 - zoom));
        ctx.scale(zoom, zoom);
      }
      const aimedBubbles = new Map();
      for (const [id, visual] of this.handVisuals) {
        if (visual.aimedBubble && now - visual.at < 180) aimedBubbles.set(visual.aimedBubble, handColors[id].cursor);
      }
      for (const target of this.targets) {
        const { x, y, radius, rotation } = this.measure(target);
        if (target.kind === "fruit") drawFruit(ctx, target.palette, x, y, radius, rotation);
        else drawBubble(ctx, target.palette, x, y, radius, rotation, aimedBubbles.get(target));
      }
      for (const effect of this.effects) {
        const draw = effect.kind === "fruit" ? drawCut : drawPop;
        draw(ctx, effect);
      }
      ctx.restore();
      this.drawHands(now);
    }
    requestAnimationFrame(this.frame);
  }
}
