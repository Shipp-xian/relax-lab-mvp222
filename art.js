const TAU = 2 * Math.PI;

const handConnections = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [17, 0],
];

export const handColors = [
  { line: "#387e6d", joint: "#c2f3dd", fill: "#76caa73c", cursor: "#1e6d5a" },
  { line: "#ad506a", joint: "#ffd9e1", fill: "#ec9eae3b", cursor: "#9f3957" },
];

export const fruits = [
  { type: "peach", light: "#ffd8ba", dark: "#ec8b86", leaf: "#528d67", spark: "#e68187" },
  { type: "citrus", light: "#ffdf9b", dark: "#eca762", leaf: "#69966a", spark: "#e9a05e" },
  { type: "plum", light: "#eccbe3", dark: "#b284b2", leaf: "#668d70", spark: "#bd86b9" },
  { type: "apple", light: "#fbc2b6", dark: "#e47b8a", leaf: "#507f61", spark: "#de7c88" },
  { type: "pear", light: "#e7eab0", dark: "#adcd88", leaf: "#618a5d", spark: "#93b878" },
];

export const bubbles = [
  { edge: "#70b6b0", light: "#effff9cc", tint: "#a6dedc5e", spark: "#6cb9b4" },
  { edge: "#91aacf", light: "#f8f6ffdb", tint: "#b1caee55", spark: "#829dcc" },
  { edge: "#d0a6bd", light: "#fff3f9dc", tint: "#efc4d35e", spark: "#d499b7" },
];

export function ellipse(ctx, x, y, rx, ry, color, rotation = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU);
  ctx.fill();
}

export function drawHandSkeleton(ctx, points, id, scale = 1) {
  const palette = handColors[id];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const index of [5, 9, 13, 17]) ctx.lineTo(points[index].x, points[index].y);
  ctx.closePath();
  ctx.fillStyle = palette.fill;
  ctx.fill();

  ctx.beginPath();
  for (const [from, to] of handConnections) {
    ctx.moveTo(points[from].x, points[from].y);
    ctx.lineTo(points[to].x, points[to].y);
  }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 5 * scale;
  ctx.strokeStyle = "#fffef0c9";
  ctx.stroke();
  ctx.lineWidth = 2.1 * scale;
  ctx.strokeStyle = palette.line;
  ctx.stroke();

  for (const [index, point] of points.entries()) {
    const size = (index === 8 || index === 4 ? 3.9 : 2.45) * scale;
    ellipse(ctx, point.x, point.y, size, size, palette.line);
    ellipse(ctx, point.x, point.y, size * 0.64, size * 0.64, palette.joint);
  }
  ctx.restore();
}

function fruitShape(ctx, type) {
  ctx.beginPath();
  if (type === "pear") {
    ctx.moveTo(0, -0.85);
    ctx.bezierCurveTo(0.42, -0.96, 0.42, -0.43, 0.70, -0.10);
    ctx.bezierCurveTo(1.24, 0.69, 0.65, 1.04, 0, 0.97);
    ctx.bezierCurveTo(-0.69, 1.04, -1.09, 0.64, -0.70, -0.08);
    ctx.bezierCurveTo(-0.44, -0.40, -0.41, -0.89, 0, -0.85);
  } else if (type === "citrus" || type === "plum") {
    ctx.ellipse(0, 0.05, 0.91, type === "plum" ? 0.83 : 0.88, 0, 0, TAU);
  } else {
    ctx.moveTo(0, -0.62);
    ctx.bezierCurveTo(0.84, -1.21, 1.14, -0.35, 0.83, 0.37);
    ctx.bezierCurveTo(0.64, 0.92, 0.25, 1.05, 0, 0.86);
    ctx.bezierCurveTo(-0.56, 1.14, -0.91, 0.59, -0.94, 0.01);
    ctx.bezierCurveTo(-1.03, -0.64, -0.48, -0.94, 0, -0.62);
  }
  ctx.closePath();
}

export function drawFruit(ctx, fruit, x, y, radius, rotation = 0, shadow = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(radius, radius);

  if (shadow) ellipse(ctx, 0.12, 0.91, 0.81, 0.26, "#486d551c", -0.14);
  const skin = ctx.createLinearGradient(-0.58, -0.79, 0.69, 0.94);
  skin.addColorStop(0, fruit.light);
  skin.addColorStop(1, fruit.dark);
  const { type } = fruit;
  fruitShape(ctx, type);
  ctx.fillStyle = skin;
  ctx.fill();

  if (type === "peach" || type === "plum") {
    ctx.beginPath();
    ctx.moveTo(0.03, -0.65);
    ctx.bezierCurveTo(0.46, -0.42, 0.51, 0.22, 0.31, 0.70);
    ctx.strokeStyle = "#8b4a5824";
    ctx.lineWidth = 0.035;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ellipse(ctx, -0.49, -0.28, 0.12, 0.27, "#fff8de91", 0.58);
  ellipse(ctx, -0.66, 0.02, 0.05, 0.05, "#fff9e0a4");
  ellipse(ctx, 0.47, 0.37, 0.035, 0.035, "#fff9e070");
  ellipse(ctx, 0.55, 0.22, 0.024, 0.024, "#fff9e070");
  ellipse(ctx, 0.38, 0.27, 0.022, 0.022, "#fff9e070");

  ctx.beginPath();
  ctx.moveTo(0.03, -0.63);
  ctx.quadraticCurveTo(0.05, -0.88, 0.14, -0.98);
  ctx.strokeStyle = "#806854";
  ctx.lineWidth = 0.075;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.05, -0.82);
  ctx.quadraticCurveTo(0.26, -1.27, 0.74, -1.16);
  ctx.quadraticCurveTo(0.54, -0.77, 0.05, -0.82);
  ctx.fillStyle = fruit.leaf;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.16, -0.86);
  ctx.quadraticCurveTo(0.39, -0.98, 0.58, -1.07);
  ctx.lineWidth = 0.025;
  ctx.strokeStyle = "#edf0ce87";
  ctx.stroke();
  ctx.restore();
}

function sparkle(ctx, x, y, size, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + 0.18 * size, y - 0.14 * size, x + size, y);
  ctx.quadraticCurveTo(x + 0.16 * size, y + 0.14 * size, x, y + size);
  ctx.quadraticCurveTo(x - 0.18 * size, y + 0.16 * size, x - size, y);
  ctx.quadraticCurveTo(x - 0.18 * size, y - 0.14 * size, x, y - size);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawBubble(ctx, palette, x, y, radius, rotation = 0, aimColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  if (aimColor) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 5, 0, TAU);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#fffef4e8";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = aimColor;
    ctx.stroke();
  }
  const glass = ctx.createRadialGradient(-radius * 0.35, -radius * 0.37, 0, 0, 0, radius);
  glass.addColorStop(0, palette.light);
  glass.addColorStop(0.65, palette.tint);
  glass.addColorStop(1, palette.light);
  ellipse(ctx, 0, 0, radius, radius, glass);
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = Math.max(1.25, radius * 0.036);
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.7, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.77, 3.61, 4.58);
  ctx.lineWidth = Math.max(2, radius * 0.065);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#fffdf4ec";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.80, 0.43, 1.18);
  ctx.lineWidth = Math.max(1, radius * 0.032);
  ctx.strokeStyle = "#fffdf4a8";
  ctx.stroke();
  ellipse(ctx, -radius * 0.65, -radius * 0.06, radius * 0.047, radius * 0.047, "#fffdf4ee");
  ctx.restore();
}

export function drawField(ctx, w, h, isHome, time) {
  const mobile = w < 500;
  const centerX = w * (mobile && isHome ? 0.59 : isHome ? 0.73 : 0.53);
  const centerY = h * (mobile && isHome ? 0.76 : 0.64);
  const unit = Math.min((mobile ? 0.44 : 0.28) * w, h * 0.40);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(-0.16);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, unit * (0.66 + i * 0.25), unit * (0.39 + i * 0.19), 0, 0, TAU);
    ctx.strokeStyle = i === 1 ? "#ffffff98" : "#729b7a26";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  for (const [x, y, r] of [[0.12, 0.2, 4], [0.33, 0.84, 3], [0.47, 0.55, 4], [0.51, 0.21, 4], [0.70, 0.12, 3], [0.93, 0.34, 5], [0.87, 0.78, 5], [0.68, 0.91, 3]]) {
    sparkle(ctx, w * x, h * y, r, "#7cac8a66");
  }
  if (!isHome) return;

  const placements = [
    [0, 0.02, 0.10, 0.53, -0.24],
    [1, 0.67, -0.60, 0.33, 0.30],
    [0, -0.55, 0.60, 0.26, -0.24, true],
    [2, 0.79, 0.43, 0.23, 0.19, true],
    [1, -0.41, -0.62, 0.165, -0.14, true],
  ];
  const float = mobile ? 0.84 : 1;
  placements.sort((left, right) => left[3] - right[3]);
  for (const [i, x, y, r, angle, bubble] of placements) {
    const rise = Math.sin(time * 1.35 + i * 1.22) * 4;
    const draw = bubble ? drawBubble : drawFruit;
    draw(ctx, bubble ? bubbles[i] : fruits[i], centerX + x * unit, centerY + y * unit * float + rise, r * unit, angle);
  }
  sparkle(ctx, centerX - 0.72 * unit, centerY - 0.39 * unit, unit * 0.081, "#fffdf2");
  sparkle(ctx, centerX + 0.94 * unit, centerY - 0.16 * unit, unit * 0.068, "#fffdf2");
  sparkle(ctx, centerX + 0.25 * unit, centerY - 0.67 * unit, unit * 0.047, "#fffdf2");
}

export function drawCut(ctx, cut) {
  const t = cut.age;
  const { x, y, radius, palette, rotation } = cut;
  const fade = 1 - t / cut.duration;
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade ** 1.3);

  ctx.beginPath();
  ctx.arc(x, y, radius * (0.52 + t * 3.8), 0, TAU);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fffcf3";
  ctx.stroke();

  ctx.translate(x, y);
  ctx.rotate(rotation);
  for (const side of [-1, 1]) {
    ctx.save();
    const shift = (5 + t * 80) * side;
    ctx.translate(shift, -t * 23 + 110 * t * t);
    ctx.rotate(t * side);
    ctx.beginPath();
    ctx.rect(side < 0 ? -2 * radius : 0, -2 * radius, 2 * radius, 4 * radius);
    ctx.clip();
    drawFruit(ctx, palette, 0, 0, radius * (1.05 - t * 0.48), 0, false);
    ctx.restore();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  for (const seed of cut.seeds) {
    const px = x + Math.cos(seed.angle) * seed.speed * t;
    const py = y + Math.sin(seed.angle) * seed.speed * t + 115 * t * t;
    if (seed.sparkle) {
      sparkle(ctx, px, py, seed.radius * 1.5, "#fffdf2");
    } else {
      ellipse(ctx, px, py, seed.radius, seed.radius * 0.8, seed.color);
    }
  }
  ctx.restore();
}

export function drawPop(ctx, pop) {
  const { x, y, radius, palette, age, duration, seeds } = pop;
  const progress = Math.min(age / duration, 1);
  const remain = 1 - progress;
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const wave = Math.max(0, progress - i * 0.14);
    ctx.globalAlpha = remain * (i ? 0.45 : 0.85);
    ctx.strokeStyle = i ? "#fffef2" : palette.edge;
    ctx.lineWidth = i ? 2 : 2.6;
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.91 + wave * 1.8), 0, TAU);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.spark;
  ctx.lineCap = "round";
  ctx.globalAlpha = remain;
  for (const fragment of seeds) {
    const offset = radius * 0.75 + fragment.speed * age;
    const px = x + Math.cos(fragment.angle) * offset;
    const py = y + Math.sin(fragment.angle) * offset + 65 * age * age;
    const rotation = fragment.angle + age * 3;
    ctx.lineWidth = fragment.radius * 0.58;
    ctx.beginPath();
    ctx.arc(px, py, fragment.radius, rotation - 0.52, rotation + 0.60);
    ctx.stroke();
    if (fragment.sparkle) sparkle(ctx, px, py, fragment.radius * 1.15, "#fffdf2");
  }
  ctx.restore();
}
