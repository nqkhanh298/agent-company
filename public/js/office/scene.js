import * as THREE from '/vendor/three/three.module.js';
import { createOfficeWorld } from './world.js';
import { OfficeCamera } from './camera.js';
import { OfficeActivities } from './activities.js';

export class OfficeScene {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xadbdbd);
    this.camera = new THREE.OrthographicCamera(-20, 20, 14, -14, 0.1, 150);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'office-webgl';
    container.replaceChildren(this.renderer.domElement);
    this.labels = document.createElement('div');
    this.labels.className = 'office-world-labels';
    container.append(this.labels);

    this.scene.add(new THREE.HemisphereLight(0xe5f3ff, 0xb9a087, 1.8));
    const sun = new THREE.DirectionalLight(0xfff0d9, 2.7);
    sun.position.set(-13, 28, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -19,
      right: 19,
      top: 19,
      bottom: -19,
      near: 0.1,
      far: 60
    });
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xb9dcf4, 0.85);
    fill.position.set(17, 10, -10);
    this.scene.add(fill);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x9baeb0, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.53;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const world = createOfficeWorld(this.scene);
    this.stations = world.stations;
    this.areas = world.areas;
    this.animatePool = world.animatePool;
    this.activities = new OfficeActivities(this.stations, world.navigation);
    this.raycaster = new THREE.Raycaster();
    this.bindPicking();
    this.controls = new OfficeCamera(this.camera, this.renderer.domElement, () => {
      this.dirty = true;
    });
    this.dirty = true;
    this.projected = new THREE.Vector3();
    this.firstFrame = new Promise((resolve, reject) => {
      this.firstFrameCallbacks = { resolve, reject };
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  bindPicking() {
    const canvas = this.renderer.domElement;
    let pointerStart;
    canvas.addEventListener('pointerdown', (event) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointerup', (event) => {
      if (
        !pointerStart ||
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6
      )
        return;
      const rect = canvas.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(pointer, this.camera);
      const visible = this.stations.filter((station) => station.character.body.visible);
      const hit = this.raycaster.intersectObjects(
        visible.map((station) => station.character.body),
        true
      )[0];
      if (!hit) return;
      let object = hit.object;
      while (object && !visible.some((station) => station.character.body === object))
        object = object.parent;
      const station = visible.find((candidate) => candidate.character.body === object);
      if (station) station.label?.click();
    });
  }

  resize() {
    const width = this.container.clientWidth,
      height = this.container.clientHeight;
    if (!width || !height) return;
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    const aspect = width / height;
    const halfHeight = Math.max(11.8, 18.4 / aspect);
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.dirty = true;
  }

  update(stationData, onTask, onMeeting, onNewMission) {
    this.stations.forEach((station) => {
      const data = stationData.find((item) => item.role === station.role);
      station.working = data?.tone === 'working';
      if (!station.label) {
        const label = document.createElement('button');
        label.type = 'button';
        label.className = 'world-agent';
        label.dataset.role = station.role;
        label.innerHTML =
          '<span class="world-agent-name"></span><span class="world-agent-state"><i class="status-dot"></i><span></span></span>';
        this.labels.append(label);
        station.label = label;
      }
      const label = station.label;
      label.dataset.task = data?.taskId || '';
      label.dataset.employeeId = data?.employeeId || '';
      label.dataset.mission = data?.missionId || '';
      label.title = data?.project ? 'Project: ' + data.project : '';
      label.classList.toggle('is-selected', !!data?.selected);
      label.classList.toggle('blocked', data?.tone === 'blocked');
      label.hidden = !!data?.hidden;
      label.querySelector('.world-agent-name').textContent =
        data?.name === station.role || !data?.name
          ? station.role
          : station.role + ' · ' + data.name;
      label.querySelector('.world-agent-state span').textContent = data?.label || 'Rảnh';
      label.querySelector('.status-dot').className = 'status-dot ' + (data?.tone || 'idle');
      let project = label.querySelector('.world-agent-project');
      if (!project) {
        project = document.createElement('small');
        project.className = 'world-agent-project';
        label.append(project);
      }
      project.textContent = data?.project || '';
      project.hidden = !data?.project;
      label.onclick = () => onTask(data?.taskId || null, station.role, data?.missionId);
      station.character.body.visible = !data?.hidden;
    });
    for (const area of this.areas) {
      if (!area.labelElement) {
        const label = document.createElement(
          ['meeting', 'ceo'].includes(area.id) ? 'button' : 'span'
        );
        label.className = 'world-area';
        label.textContent = area.label;
        if (area.id === 'meeting') label.id = 'meetingOpen';
        if (area.id === 'ceo') label.id = 'ceoDesk';
        this.labels.append(label);
        area.labelElement = label;
      }
      if (area.id === 'meeting') area.labelElement.onclick = onMeeting;
      if (area.id === 'ceo') area.labelElement.onclick = onNewMission;
    }
    this.dirty = true;
  }

  positionLabel(element, anchor) {
    this.projected.copy(anchor).project(this.camera);
    const x = (this.projected.x * 0.5 + 0.5) * this.container.clientWidth;
    const y = (-this.projected.y * 0.5 + 0.5) * this.container.clientHeight;
    element.style.left = x + 'px';
    element.style.top = y + 'px';
    element.style.visibility =
      this.projected.z > 1 ||
      x < 0 ||
      y < 0 ||
      x > this.container.clientWidth ||
      y > this.container.clientHeight
        ? 'hidden'
        : 'visible';
  }

  frame(time) {
    if (this.failed) return;
    requestAnimationFrame(this.frame);
    if (!this.container.clientWidth || !this.container.clientHeight) return;
    const reduced = document.documentElement.classList.contains('reduce-motion');
    if (this.lastReduced !== reduced) {
      this.lastReduced = reduced;
      this.dirty = true;
    }
    const delta = Math.min((time - (this.lastFrameTime ?? time)) / 1000, 0.05);
    this.lastFrameTime = time;
    const moving = this.activities.step(time, delta, reduced);
    const motionChanged = this.wasMoving !== moving;
    this.wasMoving = moving;
    if (!this.dirty && !moving && !motionChanged) return;
    const player = this.stations.find((station) => station.pose === 'pool');
    this.animatePool(!reduced && player ? player.activityElapsed : null);
    try {
      this.renderer.render(this.scene, this.camera);
      for (const station of this.stations)
        if (station.label) this.positionLabel(station.label, station.anchor);
      for (const area of this.areas)
        if (area.labelElement) this.positionLabel(area.labelElement, area.anchor);
    } catch (error) {
      if (!this.firstFrameCallbacks) throw error;
      this.failed = true;
      this.resizeObserver.disconnect();
      this.firstFrameCallbacks.reject(error);
      this.firstFrameCallbacks = null;
      return;
    }
    this.dirty = false;
    this.firstFrameCallbacks?.resolve();
    this.firstFrameCallbacks = null;
  }
}
