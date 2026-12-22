import * as THREE from '/vendor/three/three.module.js';

export class OfficeCamera {
  constructor(camera, canvas, onChange) {
    this.camera = camera;
    this.canvas = canvas;
    this.onChange = onChange;
    this.target = new THREE.Vector3(0, 0, 0);
    this.zoom = 1;
    this.yaw = Math.PI / 4;
    this.drag = null;
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.setZoom(this.zoom * Math.exp(-event.deltaY * 0.001));
      },
      { passive: false }
    );
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.drag = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (event) => this.pan(event));
    const release = () => {
      this.drag = null;
      canvas.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    this.update();
  }

  setZoom(value) {
    this.zoom = THREE.MathUtils.clamp(value, 0.65, 2.7);
    this.update();
  }

  rotate() {
    this.yaw += Math.PI / 2;
    this.update();
  }

  reset() {
    this.target.set(0, 0, 0);
    this.zoom = 1;
    this.yaw = Math.PI / 4;
    this.update();
  }

  pan(event) {
    if (!this.drag) return;
    const scale = (this.camera.top - this.camera.bottom) / (this.canvas.clientHeight * this.zoom);
    const dx = (event.clientX - this.drag.x) * scale,
      dy = (event.clientY - this.drag.y) * scale;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.target.addScaledVector(right, -dx);
    this.target.addScaledVector(forward, -dy * 1.4);
    this.target.x = THREE.MathUtils.clamp(this.target.x, -15, 15);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -15, 15);
    this.drag = { x: event.clientX, y: event.clientY };
    this.update();
  }

  update() {
    this.camera.position.set(
      this.target.x + 25 * Math.sin(this.yaw),
      25,
      this.target.z + 25 * Math.cos(this.yaw)
    );
    this.camera.lookAt(this.target);
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
    this.onChange();
  }
}
