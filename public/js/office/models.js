import * as THREE from '/vendor/three/three.module.js';
import { cueGap } from './pool-motion.js';

const materials = new Map();

export function material(color, roughness = 0.75) {
  const key = color + ':' + roughness;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness }));
  return materials.get(key);
}

export function mesh(geometry, surface, parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export function box(parent, width, height, depth, color, x = 0, y = 0, z = 0) {
  return mesh(
    new THREE.BoxGeometry(width, height, depth),
    typeof color === 'object' ? color : material(color),
    parent,
    x,
    y,
    z
  );
}

export function cylinder(parent, radius, height, color, x = 0, y = 0, z = 0, top = radius) {
  return mesh(
    new THREE.CylinderGeometry(top, radius, height, 16),
    material(color),
    parent,
    x,
    y,
    z
  );
}

export function sphere(parent, color, x, y, z, sx, sy, sz) {
  const object = mesh(new THREE.SphereGeometry(1, 16, 12), material(color), parent, x, y, z);
  object.scale.set(sx, sy, sz);
  return object;
}

export function group(parent, x = 0, y = 0, z = 0, rotation = 0) {
  const object = new THREE.Group();
  object.position.set(x, y, z);
  object.rotation.y = rotation;
  parent.add(object);
  return object;
}

export function plant(parent, x, z, height = 1.1) {
  const p = group(parent, x, 0, z);
  cylinder(p, 0.27, 0.34, 0x565e61, 0, 0.17, 0, 0.34);
  cylinder(p, 0.035, height, 0x6e5337, 0, 0.35 + height / 2, 0);
  for (let index = 0; index < 8; index++) {
    const angle = (index * Math.PI) / 4;
    const leaf = sphere(
      p,
      index % 2 ? 0x527b43 : 0x3e693d,
      Math.cos(angle) * 0.22,
      0.55 + height * 0.45 + (index % 3) * 0.16,
      Math.sin(angle) * 0.22,
      0.18,
      0.32,
      0.11
    );
    leaf.rotation.z = Math.sin(angle) * 0.8;
    leaf.rotation.x = Math.cos(angle) * 0.8;
  }
  return p;
}

export function chair(parent, x, z, rotation = 0) {
  const p = group(parent, x, 0, z, rotation);
  cylinder(p, 0.07, 0.42, 0x4c5459, 0, 0.23, 0);
  for (let i = 0; i < 5; i++) {
    const foot = group(p, 0, 0.07, 0, (i * Math.PI * 2) / 5);
    box(foot, 0.065, 0.06, 0.38, 0x454b50, 0, 0, 0.18);
    sphere(foot, 0x272c30, 0, -0.015, 0.38, 0.06, 0.06, 0.06);
  }
  box(p, 0.55, 0.12, 0.56, 0x343c43, 0, 0.5, 0);
  box(p, 0.55, 0.56, 0.1, 0x424b50, 0, 0.82, 0.24);
  for (const side of [-1, 1]) {
    box(p, 0.05, 0.24, 0.06, 0x687379, side * 0.31, 0.65, 0.02);
    box(p, 0.09, 0.07, 0.4, 0x343c43, side * 0.31, 0.76, 0.02);
  }
  return p;
}

function monitor(parent, x, z) {
  const display = group(parent, x, 0.89, z);
  box(display, 0.73, 0.46, 0.07, 0x26333b, 0, 0.35, 0);
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 160;
  screenCanvas.height = 96;
  const ctx = screenCanvas.getContext('2d');
  ctx.fillStyle = '#162735';
  ctx.fillRect(0, 0, 160, 96);
  ctx.fillStyle = '#29455c';
  ctx.fillRect(0, 0, 42, 96);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#81e0c9' : '#6296cc';
    ctx.fillRect(49, 8 + i * 9, 26 + (i % 4) * 17, 3);
  }
  const texture = new THREE.CanvasTexture(screenCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.MeshBasicMaterial({ map: texture });
  mesh(new THREE.PlaneGeometry(0.65, 0.39), screen, display, 0, 0.35, 0.038);
  box(display, 0.1, 0.2, 0.08, 0x79848b, 0, 0.13, -0.02);
  box(display, 0.36, 0.035, 0.24, 0x66747d, 0, 0.025, 0.025);
}

export function desk(parent, x, z, rotation = 0, executive = false) {
  const p = group(parent, x, 0, z, rotation);
  const width = executive ? 2.6 : 2.2;
  box(p, width, 0.11, 1.14, 0xa67e59, 0, 0.86, 0);
  for (const sx of [-1, 1]) {
    box(p, 0.08, 0.78, 0.08, 0x68737a, sx * (width / 2 - 0.12), 0.39, -0.45);
    box(p, 0.08, 0.78, 0.08, 0x68737a, sx * (width / 2 - 0.12), 0.39, 0.45);
    box(p, 0.1, 0.06, 0.94, 0x536169, sx * (width / 2 - 0.12), 0.29, 0);
  }
  monitor(p, -0.43, -0.36);
  monitor(p, 0.38, -0.36);
  box(p, 0.58, 0.035, 0.22, 0x292d32, 0, 0.937, 0.22);
  for (let i = 0; i < 8; i++) box(p, 0.055, 0.007, 0.14, 0x48525c, -0.24 + i * 0.064, 0.959, 0.22);
  box(p, 0.12, 0.037, 0.2, 0x333b43, 0.48, 0.94, 0.23);
  box(p, 0.19, 0.21, 0.29, 0x34424d, -width / 2 + 0.22, 0.985, -0.22);
  cylinder(p, 0.08, 0.13, 0xd7d9d1, width / 2 - 0.22, 0.98, 0.2);
  box(p, 0.38, 0.035, 0.42, 0xece6d7, width / 2 - 0.4, 0.936, 0.26);
  chair(p, 0, 0.99);
  return p;
}

export function sofa(parent, x, z, rotation = 0) {
  const p = group(parent, x, 0, z, rotation);
  box(p, 2.35, 0.36, 0.96, 0x394c51, 0, 0.24, 0);
  box(p, 2.35, 0.64, 0.2, 0x435b60, 0, 0.63, -0.43);
  for (const side of [-1, 1]) box(p, 0.22, 0.54, 0.95, 0x435b60, side * 1.08, 0.49, 0);
  for (const offset of [-0.67, 0, 0.67]) {
    box(p, 0.62, 0.13, 0.7, 0x546a6d, offset, 0.49, 0.02);
    box(p, 0.6, 0.38, 0.18, 0x53686b, offset, 0.73, -0.29);
  }
  return p;
}

export function human(parent, x, z, rotation, shirt, skin = 0xd5a37c, hair = 0x3e3028) {
  const body = group(parent, x, 0, z, rotation);
  const torso = group(body, 0, 0.77, 0);
  sphere(torso, shirt, 0, 0.25, 0, 0.26, 0.36, 0.18);
  sphere(torso, skin, 0, 0.62, -0.005, 0.16, 0.11, 0.15);
  const head = group(torso, 0, 0.78, -0.015);
  sphere(head, skin, 0, 0, 0, 0.19, 0.23, 0.19);
  sphere(head, hair, 0, 0.115, 0.015, 0.2, 0.145, 0.2);
  sphere(head, hair, 0, 0.005, 0.13, 0.19, 0.2, 0.08);
  for (const side of [-1, 1]) {
    sphere(head, skin, side * 0.184, -0.01, 0, 0.043, 0.065, 0.04);
    sphere(head, 0x263036, side * 0.068, 0.015, -0.17, 0.021, 0.024, 0.012);
  }
  const arms = [];
  const seatedLegs = group(body);
  const standingLegs = group(body);
  for (const side of [-1, 1]) {
    const arm = group(torso, side * 0.24, 0.37, 0);
    const upper = sphere(arm, shirt, side * 0.035, -0.11, -0.02, 0.09, 0.17, 0.09);
    upper.rotation.z = side * 0.22;
    const lower = sphere(arm, skin, side * 0.02, -0.21, -0.18, 0.075, 0.075, 0.19);
    sphere(arm, skin, side * 0.02, -0.21, -0.34, 0.08, 0.055, 0.1);
    arms.push({ arm, lower });
    sphere(seatedLegs, 0x354351, side * 0.11, 0.47, -0.19, 0.105, 0.11, 0.29);
    sphere(seatedLegs, 0x354351, side * 0.11, 0.29, -0.41, 0.1, 0.21, 0.1);
    box(seatedLegs, 0.18, 0.12, 0.32, 0x27333d, side * 0.11, 0.09, -0.48);
    const leg = group(standingLegs, side * 0.12, 0.93);
    sphere(leg, 0x354351, 0, -0.42, 0, 0.105, 0.44, 0.105);
    box(leg, 0.18, 0.12, 0.27, 0x27333d, 0, -0.86, -0.04);
  }
  const cup = cylinder(arms[1].arm, 0.075, 0.13, 0xf0dcc1, 0.03, -0.17, -0.36);
  return {
    body,
    torso,
    head,
    arms,
    animate(time, pose, reduced, elapsed = 0) {
      const seated = pose === 'sit' || pose === 'work';
      const walking = pose === 'walk';
      const swing = reduced ? 0 : Math.sin(time * 10);
      seatedLegs.visible = seated;
      standingLegs.visible = !seated;
      cup.visible = pose === 'coffee';
      torso.position.y = seated ? 0.77 : 1.05 + (walking ? Math.abs(swing) * 0.055 : 0);
      torso.rotation.x = pose === 'pool' && elapsed < 3.45 ? -0.72 : 0;
      head.rotation.y = reduced || pose === 'sit' ? 0 : Math.sin(time * 2) * 0.16;
      standingLegs.children.forEach((leg, index) => {
        leg.rotation.x = walking ? swing * (index ? -0.45 : 0.45) : 0;
      });
      arms.forEach(({ arm }, index) => {
        const phase = reduced ? 0 : Math.sin(time * 7 + index * 2);
        arm.rotation.x = seated
          ? pose === 'work'
            ? phase * 0.13
            : 0.12
          : pose === 'coffee' && index === 1
            ? -0.7 + phase * 0.15
            : pose === 'pool'
              ? elapsed < 3.45
                ? 0.04 + (index === 1 ? cueGap(elapsed) * 0.65 : 0)
                : 0.65
              : 0.65 +
                (walking ? swing * (index ? -0.19 : 0.19) : phase * (pose === 'talk' ? 0.4 : 0.06));
      });
    }
  };
}
