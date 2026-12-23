export const BALL_RADIUS = 0.055;
export const SHOT_TIME = 3;
const TABLE_X = 1.24;
const TABLE_Z = 0.61;
const STEP = 1 / 120;

// One unhurried shot, followed by rolling balls that lose speed on the cloth.
export function cueGap(elapsed) {
  if (elapsed < 1) return 0.24;
  if (elapsed < 2.65) return 0.12 + Math.sin((elapsed - 1) * 5) * 0.07;
  if (elapsed < SHOT_TIME) return (0.24 * (SHOT_TIME - elapsed)) / 0.35;
  return -0.08 * Math.min(1, (elapsed - SHOT_TIME) / 0.2);
}

export class PoolMotion {
  constructor() {
    this.reset();
  }

  reset() {
    this.balls = [
      { x: -0.76, z: 0 },
      { x: 0.18, z: 0 },
      { x: 0.32, z: -0.075 },
      { x: 0.32, z: 0.075 }
    ].map((ball) => ({ ...ball, vx: 0, vz: 0 }));
    this.simulated = 0;
    this.elapsed = 0;
    this.struck = false;
  }

  update(elapsed) {
    if (elapsed === null) return this.balls;
    if (elapsed < this.elapsed) this.reset();
    this.elapsed = elapsed;
    if (elapsed < SHOT_TIME) return this.balls;
    if (!this.struck) {
      this.struck = true;
      this.balls[0].vx = 2.1;
    }
    const target = Math.min(elapsed - SHOT_TIME, 7);
    while (this.simulated + STEP <= target) {
      this.integrate();
      this.simulated += STEP;
    }
    return this.balls;
  }

  integrate() {
    for (const ball of this.balls) {
      ball.x += ball.vx * STEP;
      ball.z += ball.vz * STEP;
      const speed = Math.hypot(ball.vx, ball.vz);
      const friction = speed ? Math.max(0, speed - 0.47 * STEP) / speed : 0;
      ball.vx *= friction;
      ball.vz *= friction;
      if (Math.abs(ball.x) > TABLE_X) {
        ball.x = Math.sign(ball.x) * TABLE_X;
        ball.vx *= -0.72;
      }
      if (Math.abs(ball.z) > TABLE_Z) {
        ball.z = Math.sign(ball.z) * TABLE_Z;
        ball.vz *= -0.72;
      }
    }
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i],
          b = this.balls[j];
        const dx = b.x - a.x,
          dz = b.z - a.z;
        const distance = Math.hypot(dx, dz);
        if (!distance || distance >= BALL_RADIUS * 2) continue;
        const nx = dx / distance,
          nz = dz / distance;
        const overlap = (BALL_RADIUS * 2 - distance) / 2;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;
        const approach = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (approach <= 0) continue;
        const impulse = approach * 0.96;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        b.vx += impulse * nx;
        b.vz += impulse * nz;
      }
    }
  }
}
