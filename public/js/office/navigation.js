const STEP = 0.35;
const CLEARANCE = 0.24;
const LIMIT_X = 33;
const LIMIT_Z = 24;
const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

export function obstacle(x, z, width, depth) {
  return {
    minX: x - width / 2 - CLEARANCE,
    maxX: x + width / 2 + CLEARANCE,
    minZ: z - depth / 2 - CLEARANCE,
    maxZ: z + depth / 2 + CLEARANCE
  };
}

export class OfficeNavigation {
  constructor(obstacles) {
    this.obstacles = obstacles;
  }

  canWalk(start, end) {
    return !this.obstacles.some((box) => {
      let enter = 0;
      let exit = 1;
      for (const [axis, min, max] of [
        [0, box.minX, box.maxX],
        [1, box.minZ, box.maxZ]
      ]) {
        const delta = end[axis] - start[axis];
        if (!delta) {
          if (start[axis] < min || start[axis] > max) return false;
          continue;
        }
        const near = (min - start[axis]) / delta;
        const far = (max - start[axis]) / delta;
        enter = Math.max(enter, Math.min(near, far));
        exit = Math.min(exit, Math.max(near, far));
        if (enter > exit) return false;
      }
      return true;
    });
  }

  findPath(start, end) {
    if (this.canWalk(start, end)) return [end];
    const point = ([x, z]) => [x * STEP, z * STEP];
    const key = ([x, z]) => x + ',' + z;
    const initial = start.map((value) => Math.round(value / STEP));
    const queue = [];
    const previous = new Map();
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) {
        const cell = [initial[0] + x, initial[1] + z];
        if (this.canWalk(start, point(cell))) {
          queue.push(cell);
          previous.set(key(cell), null);
        }
      }
    for (let index = 0; index < queue.length; index++) {
      const cell = queue[index];
      if (this.canWalk(point(cell), end)) {
        const path = [end];
        for (let current = cell; current; current = previous.get(key(current))) {
          path.push(point(current));
        }
        return path.reverse();
      }
      for (const [dx, dz] of DIRECTIONS) {
        const next = [cell[0] + dx, cell[1] + dz];
        if (
          Math.abs(next[0]) > LIMIT_X ||
          Math.abs(next[1]) > LIMIT_Z ||
          previous.has(key(next)) ||
          !this.canWalk(point(cell), point(next))
        )
          continue;
        previous.set(key(next), cell);
        queue.push(next);
      }
    }
    return [];
  }
}
