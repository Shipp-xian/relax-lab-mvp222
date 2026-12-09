import { game } from "./settings.js";

export class Round {
  constructor(now) {
    this.deadline = now + game.roundDurationMs;
    this.score = 0;
    this.fruit = 0;
    this.bubble = 0;
    this.bestCombo = 0;
    this.lastHitAt = -Infinity;
    this.lastCombo = 0;
  }

  timeLeft(now) {
    return Math.max(0, this.deadline - now);
  }

  comboAt(now) {
    return now - this.lastHitAt <= game.comboWindowMs ? this.lastCombo : 0;
  }

  record(targets, now) {
    if (!this.timeLeft(now) || !targets.length) return null;

    const combo = this.comboAt(now) + targets.length;
    const points = targets.length * game.pointsPerTarget;
    for (const target of targets) {
      if (target.kind === "fruit") this.fruit++;
      if (target.kind === "bubble") this.bubble++;
    }
    this.lastHitAt = now;
    this.lastCombo = combo;
    this.bestCombo = Math.max(this.bestCombo, combo);
    this.score += points;
    return { combo, points };
  }
}
