import * as THREE from '/vendor/three/three.module.js';
import { obstacle, OfficeNavigation } from './navigation.js';
import { PoolMotion, BALL_RADIUS, cueGap } from './pool-motion.js';
import {
  box,
  cylinder,
  mesh,
  material,
  group,
  chair,
  desk,
  human,
  plant,
  sofa,
  sphere
} from './models.js';

const STATIONS = [
  {
    role: 'COO',
    department: 'Executive',
    x: -10.6,
    z: -2.1,
    color: 0x785c9b,
    skin: 0xdcb08a,
    hair: 0x473528
  },
  {
    role: 'PM',
    department: 'Product',
    x: 7.8,
    z: -5.9,
    color: 0xcd9461,
    skin: 0xb87954,
    hair: 0x2b2428
  },
  {
    role: 'FE',
    department: 'Engineering',
    x: -8.1,
    z: 1.5,
    color: 0x507fa6,
    skin: 0xe0b28e,
    hair: 0x594536
  },
  {
    role: 'BE',
    department: 'Engineering',
    x: -4.7,
    z: 1.5,
    color: 0x448f83,
    skin: 0xb78369,
    hair: 0x322a27
  },
  {
    role: 'QA',
    department: 'Quality',
    x: 5.3,
    z: 1.5,
    color: 0xba6c72,
    skin: 0xe2b590,
    hair: 0x8e5836
  },
  {
    role: 'Reviewer',
    department: 'Quality',
    x: 8.8,
    z: 1.5,
    color: 0x7b83a7,
    skin: 0xad795c,
    hair: 0x282829
  }
];

function woodFloor() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const context = canvas.getContext('2d');
  const shades = ['#b49470', '#c0a27e', '#b99b76', '#ad8d6b', '#c4a680', '#b59772'];
  let seed = 21;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  context.fillStyle = '#a28363';
  context.fillRect(0, 0, 1024, 768);
  for (let y = 0, row = 0; y < 768; y += 21, row++) {
    for (let x = -(row % 3) * 65; x < 1024; x += 195) {
      context.fillStyle = shades[Math.floor(random() * shades.length)];
      context.fillRect(x + 1, y + 1, 193, 19);
      for (let i = 0; i < 7; i++) {
        context.strokeStyle = i % 2 ? '#7f604522' : '#f5e7d22b';
        context.beginPath();
        const line = y + random() * 18;
        context.moveTo(x, line);
        context.bezierCurveTo(
          x + 45,
          line + random() * 3,
          x + 130,
          line - random() * 3,
          x + 193,
          line
        );
        context.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82 });
}

function rug(parent, x, z, width, depth, color) {
  box(parent, width, 0.025, depth, color, x, 0.022, z);
  box(parent, width - 0.12, 0.028, depth - 0.12, material(color, 0.95), x, 0.038, z);
}

function glassPartition(parent, x, z, width, rotation = 0, solidLower = false) {
  const p = group(parent, x, 0, z, rotation);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fc9c4,
    transparent: true,
    opacity: 0.22,
    roughness: 0.22,
    depthWrite: false
  });
  const panels = Math.ceil(width / 1.5);
  const pane = width / panels;
  for (let i = 0; i < panels; i++) {
    const offset = -width / 2 + (i + 0.5) * pane;
    const surface = box(p, pane - 0.04, 1.66, 0.035, glass, offset, 1.0, 0);
    surface.castShadow = false;
    box(p, 0.055, 1.85, 0.055, 0x899c9d, offset - pane / 2, 0.925, 0);
  }
  box(p, 0.055, 1.85, 0.055, 0x899c9d, width / 2, 0.925, 0);
  box(p, width, 0.07, 0.095, 0x9eaaa8, 0, 1.85, 0);
  box(p, width, 0.1, 0.095, 0x899a98, 0, 0.05, 0);
  if (solidLower) box(p, width, 0.77, 0.12, 0x608d8c, 0, 0.41, 0);
}

function floorLabel(parent, text, x, z, width = 2.8) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 100;
  const context = canvas.getContext('2d');
  context.font = '700 40px Arial';
  context.fillStyle = '#526c6b';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 256, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = mesh(
    new THREE.PlaneGeometry(width, (width * 100) / 512),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    parent,
    x,
    0.064,
    z
  );
  label.rotation.x = -Math.PI / 2;
  label.castShadow = false;
}

function cabinet(parent, x, z, rotation = 0) {
  const p = group(parent, x, 0, z, rotation);
  box(p, 1.65, 0.85, 0.56, 0xb9b8aa, 0, 0.43, 0);
  box(p, 1.7, 0.07, 0.59, 0xa5815e, 0, 0.89, 0);
  for (const offset of [-0.52, 0, 0.52]) {
    box(p, 0.48, 0.72, 0.03, 0xd9d8cc, offset, 0.43, 0.29);
    box(p, 0.15, 0.035, 0.035, 0x6c7d7c, offset, 0.65, 0.32);
  }
  box(p, 0.42, 0.04, 0.32, 0x587b86, -0.45, 0.945, 0);
  cylinder(p, 0.15, 0.24, 0xe2e2d6, 0.48, 1.04, 0);
}

function windowWall(parent, x, z, length, rotation = 0) {
  const p = group(parent, x, 0, z, rotation);
  box(p, length, 0.28, 0.2, 0xe1dfd1, 0, 0.14, 0);
  box(p, length, 0.35, 0.2, 0xd7d7c9, 0, 2.6, 0);
  const panes = Math.ceil(length / 2.3);
  const width = length / panes;
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa4c4cc,
    roughness: 0.24,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  for (let i = 0; i < panes; i++) {
    const offset = -length / 2 + (i + 0.5) * width;
    const pane = box(p, width - 0.1, 2.12, 0.07, glass, offset, 1.32, 0);
    pane.castShadow = false;
    box(p, 0.1, 2.78, 0.22, 0x485b60, offset - width / 2, 1.39, 0);
    box(p, width, 0.08, 0.18, 0x59696b, offset, 1.3, 0);
  }
  box(p, 0.1, 2.78, 0.22, 0x485b60, length / 2, 1.39, 0);
}

function bookshelf(parent, x, z, rotation = 0) {
  const p = group(parent, x, 0, z, rotation);
  box(p, 2.1, 2.1, 0.48, 0x6f6254, 0, 1.05, 0);
  for (let row = 0; row < 4; row++) {
    box(p, 2.02, 0.07, 0.55, 0xc7bca8, 0, 0.16 + row * 0.48, 0.03);
    for (let i = 0; i < 8; i++) {
      const colors = [0x3e606b, 0xcbab65, 0x7a7065, 0x6c8e88, 0xc8ccc3];
      box(
        p,
        0.15,
        0.25 + (i % 3) * 0.04,
        0.3,
        colors[(row + i) % 5],
        -0.83 + i * 0.22,
        0.34 + row * 0.48,
        0.15
      );
    }
  }
}

function meeting(parent, x, z) {
  rug(parent, x, z, 5.7, 3.8, 0x9faeaa);
  const p = group(parent, x, 0, z);
  box(p, 3.5, 0.13, 1.35, 0x9a765c, 0, 0.86, 0);
  for (const side of [-1, 1]) {
    box(p, 0.15, 0.78, 0.65, 0x5c6869, side * 1.22, 0.39, 0);
    for (const offset of [-1.15, 0, 1.15]) chair(p, offset, side * 1.02, side === 1 ? 0 : Math.PI);
  }
  box(p, 0.45, 0.04, 0.3, 0x383e43, 0, 0.95, 0);
  for (const side of [-1, 1]) box(p, 0.45, 0.025, 0.36, 0xe9e6da, side * 0.8, 0.947, 0);
  return p;
}

function lounge(parent) {
  rug(parent, -0.5, 6.1, 5.4, 3.2, 0xc1b6a5);
  sofa(parent, -0.55, 7.0, Math.PI);
  sofa(parent, -2.4, 5.7, -Math.PI / 2);
  const coffee = group(parent, 0.4, 5.8);
  box(coffee, 1.35, 0.1, 0.8, 0x997456, 0, 0.48, 0);
  for (const side of [-1, 1])
    for (const front of [-1, 1])
      box(coffee, 0.065, 0.44, 0.065, 0x526064, side * 0.58, 0.22, front * 0.31);
  box(coffee, 0.38, 0.035, 0.26, 0x48677b, 0.2, 0.55, 0.1);
  cylinder(coffee, 0.09, 0.14, 0xe6dfc9, -0.4, 0.6, 0.05);
  plant(parent, 2.2, 7.4, 0.9);
}

export function createOfficeWorld(scene) {
  const root = group(scene);
  box(root, 24.6, 0.48, 18.6, 0x657779, 0, -0.28, 0);
  box(root, 24.25, 0.05, 18.25, woodFloor(), 0, -0.012, 0);
  box(root, 24.6, 0.14, 0.16, 0xc4c8c1, 0, 0.035, 9.25);
  box(root, 0.16, 0.14, 18.6, 0xc4c8c1, 12.25, 0.035, 0);
  windowWall(root, 0, -9.15, 24.4);
  windowWall(root, -12.15, 0, 18.4, -Math.PI / 2);

  rug(root, -8.9, -4.55, 6.0, 7.0, 0xbbc1bb);
  rug(root, 7.8, -5.8, 5.5, 4.3, 0xc1b7a0);
  rug(root, -6.5, 1.75, 7.5, 4.7, 0xbbc5bc);
  rug(root, 7.0, 1.75, 7.4, 4.7, 0xb7bec7);
  glassPartition(root, -8.9, -0.65, 6.2, 0, true);
  glassPartition(root, 8.1, -2.85, 5.8);
  glassPartition(root, -3.1, 1.3, 4.8, Math.PI / 2, true);
  glassPartition(root, 3.1, 1.3, 4.8, Math.PI / 2, true);
  glassPartition(root, 0, -7.8, 6.5);
  meeting(root, 0, -5.1);
  lounge(root);
  const billiards = group(root, -6.15, 0, 6.6);
  box(billiards, 2.75, 0.2, 1.5, 0x533f33, 0, 0.84);
  box(billiards, 2.58, 0.03, 1.33, 0x277356, 0, 0.955);
  for (const z of [-0.71, 0.71]) box(billiards, 2.75, 0.11, 0.09, 0x51382c, 0, 1.01, z);
  for (const x of [-1.33, 1.33]) box(billiards, 0.09, 0.11, 1.42, 0x51382c, x, 1.01, 0);
  for (const x of [-1.12, 1.12])
    for (const z of [-0.55, 0.55]) {
      box(billiards, 0.15, 0.78, 0.15, 0x533f33, x, 0.39, z);
    }
  const balls = [0xffffef, 0xd34d57, 0xeaba56, 0x526cb6];
  const pool = new PoolMotion();
  const poolBalls = balls.map((color, index) =>
    sphere(
      billiards,
      color,
      pool.balls[index].x,
      0.97 + BALL_RADIUS,
      pool.balls[index].z,
      BALL_RADIUS,
      BALL_RADIUS,
      BALL_RADIUS
    )
  );
  const cue = box(billiards, 1.35, 0.027, 0.027, 0xcba275, 0, 0.97 + BALL_RADIUS, 0);
  cue.visible = false;
  let lastPoolElapsed = null;

  desk(root, -6.7, -6.5, 0, true);
  floorLabel(root, 'CEO', -6.7, -4.9, 1.2);
  floorLabel(root, 'ENGINEERING', -6.5, 3.75);
  floorLabel(root, 'QUALITY', 7, 3.75);
  floorLabel(root, 'PRODUCT', 7.8, -3.9);
  const stations = [];
  for (const station of STATIONS) {
    desk(root, station.x, station.z, 0, station.role === 'COO');
    const character = human(
      root,
      station.x,
      station.z + 0.99,
      0,
      station.color,
      station.skin,
      station.hair
    );
    stations.push({
      ...station,
      character,
      anchor: new THREE.Vector3(station.x, 2.04, station.z + 1)
    });
  }
  bookshelf(root, -10.8, 6.6, Math.PI / 2);
  bookshelf(root, 10.8, -6.5, -Math.PI / 2);
  cabinet(root, -9.2, -6.9);
  cabinet(root, 5.2, 5.5);
  cabinet(root, 10.7, -3.9, -Math.PI / 2);
  for (const [x, z] of [
    [-10.9, -7.9],
    [-4.1, -8.1],
    [4, -8],
    [10.8, 7.5],
    [-10.9, 7.8],
    [-3.4, 4.25],
    [3.4, 4.25]
  ])
    plant(root, x, z, 0.95);
  // Kitchen counter and coffee machine on the right-hand wall.
  box(root, 2.6, 0.91, 0.75, 0xd5d9d2, 8.2, 0.455, 7.55);
  box(root, 2.65, 0.085, 0.8, 0x52686c, 8.2, 0.95, 7.55);
  box(root, 0.47, 0.5, 0.46, 0x343e42, 7.55, 1.25, 7.55);
  box(root, 0.27, 0.3, 0.08, 0x9baaa8, 7.55, 1.25, 7.95);
  cylinder(root, 0.09, 0.14, 0xe7d6c5, 8.3, 1.05, 7.5);
  // Coffee stools and hallway props.
  for (const x of [7.65, 8.6, 9.55]) {
    cylinder(root, 0.23, 0.07, 0x987357, x, 0.65, 6.75);
    cylinder(root, 0.045, 0.6, 0x52616a, x, 0.32, 6.75);
  }
  return {
    stations,
    navigation: new OfficeNavigation([
      obstacle(-8.9, -0.65, 6.2, 0.12),
      obstacle(8.1, -2.85, 5.8, 0.12),
      obstacle(-3.1, 1.3, 0.12, 4.8),
      obstacle(3.1, 1.3, 0.12, 4.8),
      obstacle(0, -7.8, 6.5, 0.12),
      obstacle(-6.7, -6.5, 2.6, 1.14),
      ...STATIONS.map((station) =>
        obstacle(station.x, station.z, station.role === 'COO' ? 2.6 : 2.2, 1.14)
      ),
      obstacle(0, -5.1, 3.5, 1.35),
      obstacle(-6.15, 6.6, 2.75, 1.5),
      obstacle(8.2, 7.55, 2.65, 0.8),
      obstacle(-0.55, 7.43, 2.35, 0.2),
      obstacle(-2.4, 5.7, 0.96, 2.35),
      obstacle(0.4, 5.8, 1.35, 0.8),
      obstacle(-10.8, 6.6, 0.55, 2.1),
      obstacle(10.8, -6.5, 0.55, 2.1),
      obstacle(-9.2, -6.9, 1.7, 0.59),
      obstacle(5.2, 5.5, 1.7, 0.59),
      obstacle(10.7, -3.9, 0.59, 1.7)
    ]),
    animatePool(elapsed) {
      if (elapsed !== null && lastPoolElapsed === null) pool.reset();
      const positions = pool.update(elapsed);
      positions.forEach((ball, index) => {
        poolBalls[index].position.x = ball.x;
        poolBalls[index].position.z = ball.z;
      });
      cue.visible = elapsed !== null && elapsed < 3.45;
      if (cue.visible) cue.position.x = -0.76 - BALL_RADIUS - 1.35 / 2 - cueGap(elapsed);
      lastPoolElapsed = elapsed;
    },
    areas: [
      { id: 'ceo', label: 'CEO · GIAO VIỆC', anchor: new THREE.Vector3(-6.7, 0.2, -4.9) },
      { id: 'meeting', label: 'PHÒNG HỌP', anchor: new THREE.Vector3(0, 1.65, -5.1) },
      { id: 'lounge', label: 'KHU NGHỈ', anchor: new THREE.Vector3(-0.5, 1.45, 6.1) }
    ]
  };
}
