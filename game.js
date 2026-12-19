import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

// ================= ГЛОБАЛЬНОЕ СОСТОЯНИЕ ИГРЫ =================
export const STATE = {
  started: false,
  inCage: true,
  cageBroken: false,
  gameOver: false,
  escaped: false,
  energy: 100,
  hunger: 100,
  fear: 15,
  isRunning: false,
  isCrouching: false,
  playerHP: 100,
  // Прогресс побега со двора
  gateWireCut: false,
  gatePlanksRemoved: false,
  iceKeyMelted: false,
  gateUnlocked: false,
  // Списки объектов
  grabbables: [],
  breakables: [],
  bells: [],
  hidingSpots: [],
  lastNoisePos: null,
  lastNoiseLevel: 0,
  lastNoiseTime: 0,
  santaAway: false,
  santaAwayTimer: 0
};

// ================= СЦЕНА И РЕНДЕР (ОПТИМИЗАЦИЯ QUEST 3S) =================
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060b);
scene.fog = new THREE.FogExp2(0x05070e, 0.048);

export const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 65);
export const playerRig = new THREE.Group();
playerRig.position.set(-4.2, 0, -3.8); // Старт внутри клетки
playerRig.add(camera);
scene.add(playerRig);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const vrButton = VRButton.createButton(renderer);
document.getElementById('vr-btn-container').appendChild(vrButton);

document.getElementById('accept-btn').addEventListener('click', () => {
  STATE.started = true;
  document.getElementById('warning-screen').style.display = 'none';
  if (audioCtx.state === 'suspended') audioCtx.resume();
});

// ================= АУДИО-СИНТЕЗАТОР (ШАГИ, БУБЕНЦЫ, СТЕКЛО, СКРИМЕРЫ) =================
export const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

export function emitNoise(pos, level, type = 'generic') {
  if (level > STATE.lastNoiseLevel || performance.now() - STATE.lastNoiseTime > 1200) {
    STATE.lastNoisePos = pos.clone();
    STATE.lastNoiseLevel = level;
    STATE.lastNoiseTime = performance.now();
  }
  playProceduralSound(type, level);
}

export function playProceduralSound(type, intensity = 0.5) {
  if (audioCtx.state === 'suspended') return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  if (type === 'bell') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.55);
    gain.gain.setValueAtTime(0.28 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  } else if (type === 'glass') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(95, now + 0.35);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
  } else if (type === 'hit' || type === 'thud') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    gain.gain.setValueAtTime(0.45 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  } else if (type === 'scream') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.linearRampToValueAtTime(560, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.68);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
  } else {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
    gain.gain.setValueAtTime(0.12 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  }
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.75);
}

// ================= ПРОЦЕДУРНЫЕ PBR-ТЕКСТУРЫ ДЛЯ МАКСИМАЛЬНОГО РЕАЛИЗМА =================
function createProceduralTexture(kind, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (kind === 'wood') {
    ctx.fillStyle = '#3b2314';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(20,10,4,0.28)' : 'rgba(85,52,30,0.22)';
      ctx.fillRect(0, (i * 3) % 256, 256, 2);
    }
  } else if (kind === 'wallpaper') {
    ctx.fillStyle = '#3c362c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(25,20,15,0.35)';
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 4, 256);
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  } else if (kind === 'coat') {
    ctx.fillStyle = '#6e0b0b';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(140,15,15,0.25)' : 'rgba(20,0,0,0.35)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
    }
    ctx.fillStyle = '#090303';
    for (let p = 0; p < 14; p++) {
      ctx.beginPath();
      const cx = Math.random() * 240 + 8;
      const cy = Math.random() * 240 + 8;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 18, cy + 5);
      ctx.lineTo(cx + 8, cy + 16);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = '#cfd9e6';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,160,185,0.35)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  } else if (kind === 'rust') {
    ctx.fillStyle = '#292422';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 350; i++) {
      ctx.fillStyle = 'rgba(110,45,18,0.35)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 6, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export const MATS = {
  woodFloor: new THREE.MeshStandardMaterial({ map: createProceduralTexture('wood', 8, 8), roughness: 0.55, metalness: 0.05 }),
  woodDark: new THREE.MeshStandardMaterial({ map: createProceduralTexture('wood', 2, 2), color: 0x664433, roughness: 0.65 }),
  wallpaper: new THREE.MeshStandardMaterial({ map: createProceduralTexture('wallpaper', 6, 2), roughness: 0.85 }),
  santaCoat: new THREE.MeshStandardMaterial({ map: createProceduralTexture('coat', 2, 2), roughness: 0.78 }),
  snow: new THREE.MeshStandardMaterial({ map: createProceduralTexture('snow', 12, 12), roughness: 0.9 }),
  rustIron: new THREE.MeshStandardMaterial({ map: createProceduralTexture('rust', 2, 2), roughness: 0.5, metalness: 0.75 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.1 }),
  goldBell: new THREE.MeshStandardMaterial({ color: 0xffcc44, roughness: 0.25, metalness: 0.85 }),
  redBow: new THREE.MeshStandardMaterial({ color: 0xaa0c18, roughness: 0.6 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x0f3818, roughness: 0.85 })
};

// ================= ОСВЕЩЕНИЕ И ФОНАРИК =================
const hemiLight = new THREE.HemisphereLight(0x28385c, 0x1a0e0a, 0.42);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x6c8cc7, 0.55);
moonLight.position.set(12, 18, 10);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
scene.add(moonLight);

export const fireplaceLight = new THREE.PointLight(0xff5511, 2.2, 9);
fireplaceLight.position.set(4.5, 0.9, -4.4);
scene.add(fireplaceLight);

export const treeLight = new THREE.PointLight(0xffcc66, 1.6, 8);
treeLight.position.set(-1.5, 1.8, -4.0);
scene.add(treeLight);

export const flashLight = new THREE.SpotLight(0xfff4dc, 3.8, 18, Math.PI / 5.5, 0.42, 1.1);
flashLight.castShadow = true;
flashLight.shadow.mapSize.set(512, 512);
export const flashLightTarget = new THREE.Object3D();
scene.add(flashLightTarget);
flashLight.target = flashLightTarget;

// ================= НАРУЧНЫЕ ЧАСЫ (НА РУССКОМ ЯЗЫКЕ) =================
const watchCanvas = document.createElement('canvas');
watchCanvas.width = 256;
watchCanvas.height = 128;
const watchCtx = watchCanvas.getContext('2d');
const watchTex = new THREE.CanvasTexture(watchCanvas);

export const wristWatch = new THREE.Mesh(
  new THREE.BoxGeometry(0.075, 0.015, 0.045),
  new THREE.MeshBasicMaterial({ map: watchTex })
);

export function updateWristWatch() {
  watchCtx.fillStyle = '#080a0c';
  watchCtx.fillRect(0, 0, 256, 128);
  watchCtx.strokeStyle = '#444';
  watchCtx.strokeRect(2, 2, 252, 124);

  const drawBar = (y, label, val, color) => {
    watchCtx.fillStyle = '#ccc';
    watchCtx.font = 'bold 14px sans-serif';
    watchCtx.fillText(label, 10, y + 13);
    watchCtx.fillStyle = '#222';
    watchCtx.fillRect(92, y, 150, 16);
    watchCtx.fillStyle = color;
    watchCtx.fillRect(92, y, Math.max(0, (val / 100) * 150), 16);
  };

  drawBar(14, 'ЭНЕРГИЯ', STATE.energy, '#33cc66');
  drawBar(52, 'ГОЛОД', STATE.hunger, '#ffaa22');
  drawBar(90, 'СТРАХ', STATE.fear, '#ff2233');
  watchTex.needsUpdate = true;
}
// ================= ПОСТРОЙКА ЛОКАЦИИ: ДОМ + ДВОР + КЛЕТКА =================
export const wallsColliders = [];
export const cageDoorGroup = new THREE.Group();
export const gateGroup = { wireMesh: null, planksMesh: null, lockMesh: null, leftDoor: null, rightDoor: null };

function addWall(x, y, z, w, h, d, mat = MATS.wallpaper, collide = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);
  if (collide) {
    wallsColliders.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d)));
  }
  return mesh;
}

export function buildWorld() {
  addWall(0, -0.05, 0, 12, 0.1, 10, MATS.woodFloor, false);
  addWall(0, 3.4, 0, 12, 0.15, 10, MATS.woodDark, false);

  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), MATS.snow);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = -0.06;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  addWall(0, 1.7, -5, 12, 3.4, 0.25);
  addWall(-6, 1.7, 0, 0.25, 3.4, 10);

  // Восточная стена с РАЗБИВАЕМЫМ ОКНОМ
  addWall(6, 1.7, -3.1, 0.25, 3.4, 3.8);
  addWall(6, 1.7, 3.1, 0.25, 3.4, 3.8);
  addWall(6, 0.45, 0, 0.25, 0.9, 2.4);
  addWall(6, 2.85, 0, 0.25, 1.1, 2.4);
  createBreakableWindow(6, 1.6, 0, 0.06, 1.4, 2.3);

  // Южная стена с входной дверью и вторым разбиваемым окном
  addWall(3.5, 1.7, 5, 5.0, 3.4, 0.25);
  addWall(-1.5, 1.7, 5, 1.2, 3.4, 0.25);
  addWall(-5.2, 1.7, 5, 1.6, 3.4, 0.25);
  addWall(-3.25, 0.45, 5, 2.3, 0.9, 0.25);
  addWall(-3.25, 2.85, 5, 2.3, 1.1, 0.25);
  addWall(0, 2.85, 5, 1.8, 1.1, 0.25);
  createBreakableWindow(-3.25, 1.6, 5, 2.2, 1.4, 0.06);

  // Внутренняя перегородка с НОВОГОДНЕЙ АРКОЙ И БУБЕНЦАМИ
  addWall(-3.5, 1.7, 0.5, 5.0, 3.4, 0.2);
  addWall(3.5, 1.7, 0.5, 5.0, 3.4, 0.2);
  addWall(0, 2.85, 0.5, 2.0, 1.1, 0.2);
  buildFestiveArchWithBells(0, 0, 0.5);

  // СТАРТОВАЯ КЛЕТКА В УГЛУ ГОСТИНОЙ (-4.2, 0, -3.8)
  buildStartingCage(-4.2, 0, -3.8);

  // НОВОГОДНЯЯ ЁЛКА С ГИРЛЯНДАМИ И ШАРАМИ
  buildChristmasTree(-1.5, 0, -4.0);

  // КАМИН ДЛЯ РАСТОПКИ ЛЕДЯНОГО КЛЮЧА
  buildFireplace(4.5, 0, -4.5);

  // ПРАЗДНИЧНЫЙ СТОЛ С ЕДОЙ И ПРЕДМЕТАМИ
  buildDiningTable(2.5, 0, -2.2);

  // ШКАФ-УКРЫТИЕ
  buildHidingCloset(-4.8, 0, 2.8);

  // ЗАБОР ВОКРУГ ДВОРА И ЗАПЕРТЫЕ ВОРОТА ВЫХОДА
  buildYardAndExitGate();
}

function buildStartingCage(cx, cy, cz) {
  const w = 1.6, h = 2.1, d = 1.6;
  for (let i = -3; i <= 3; i++) {
    const off = i * 0.23;
    const barBack = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), MATS.rustIron);
    barBack.position.set(cx + off, h / 2, cz - d / 2);
    scene.add(barBack);

    const barLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), MATS.rustIron);
    barLeft.position.set(cx - w / 2, h / 2, cz + off);
    scene.add(barLeft);

    const barRight = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), MATS.rustIron);
    barRight.position.set(cx + w / 2, h / 2, cz + off);
    scene.add(barRight);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.08, d + 0.1), MATS.redBow);
  top.position.set(cx, h, cz);
  scene.add(top);

  cageDoorGroup.position.set(cx - w / 2, 0, cz + d / 2);
  for (let i = 0; i <= 6; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), MATS.rustIron);
    bar.position.set(i * 0.25, h / 2, 0);
    cageDoorGroup.add(bar);
  }
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), MATS.goldBell);
  lockBox.position.set(1.45, 1.0, 0.03);
  lockBox.userData = { isCageLock: true };
  cageDoorGroup.add(lockBox);
  scene.add(cageDoorGroup);

  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.6), MATS.woodDark);
  stand.position.set(cx + 0.3, 0.375, cz + 1.25);
  scene.add(stand);

  spawnGrabbable('candlestick', new THREE.Vector3(cx + 0.2, 0.85, cz + 1.15), 2.2, true);
}

function buildFestiveArchWithBells(x, y, z) {
  const archLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.3, 8), MATS.pine);
  archLeft.position.set(x - 0.9, 1.15, z);
  scene.add(archLeft);

  const archRight = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.3, 8), MATS.pine);
  archRight.position.set(x + 0.9, 1.15, z);
  scene.add(archRight);

  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.0, 8), MATS.pine);
  archTop.rotation.z = Math.PI / 2;
  archTop.position.set(x, 2.25, z);
  scene.add(archTop);

  for (let b = -1; b <= 1; b++) {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), MATS.goldBell);
    bell.position.set(x + b * 0.55, 1.98, z);
    scene.add(bell);
    STATE.bells.push(bell);
  }
}

function buildChristmasTree(x, y, z) {
  for (let tier = 0; tier < 4; tier++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1 - tier * 0.22, 1.1, 12), MATS.pine);
    cone.position.set(x, 0.7 + tier * 0.65, z);
    cone.castShadow = true;
    scene.add(cone);
  }
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.5 })
  );
  star.position.set(x, 3.15, z);
  scene.add(star);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    spawnGrabbable('ornament', new THREE.Vector3(x + Math.cos(ang) * 0.75, 1.0 + (i % 3) * 0.45, z + Math.sin(ang) * 0.75), 0.25, false);
  }
}

function buildFireplace(x, y, z) {
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 0.7), MATS.rustIron);
  base.position.set(x, 0.65, z);
  scene.add(base);

  const fireCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.5, 0.35),
    new THREE.MeshBasicMaterial({ color: 0xff5500 })
  );
  fireCore.position.set(x, 0.35, z + 0.22);
  fireCore.userData = { isFireZone: true };
  scene.add(fireCore);
}

function buildDiningTable(x, y, z) {
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.0), MATS.woodDark);
  top.position.set(x, 0.78, z);
  top.castShadow = true;
  scene.add(top);

  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.4, 0.88, z + 0.1), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.25, 0.88, z - 0.15), 0.2, false);
  spawnGrabbable('iceKey', new THREE.Vector3(x + 0.45, 0.9, z), 1.4, false);
  spawnGrabbable('chair', new THREE.Vector3(x - 1.1, 0.45, z), 4.5, true);
  spawnGrabbable('crowbar', new THREE.Vector3(4.8, 0.5, 3.8), 3.2, true);
  spawnGrabbable('pliers', new THREE.Vector3(-4.5, 0.85, 2.8), 1.1, false);
}

function buildHidingCloset(x, y, z) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.8), MATS.woodDark);
  body.position.set(x, 1.1, z);
  scene.add(body);
  STATE.hidingSpots.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1.1, z), new THREE.Vector3(1.1, 2.2, 0.8)));
}

function buildYardAndExitGate() {
  addWall(-6.5, 1.5, 11, 9.0, 3.0, 0.3, MATS.woodDark);
  addWall(6.5, 1.5, 11, 9.0, 3.0, 0.3, MATS.woodDark);
  addWall(-11, 1.5, 3, 0.3, 3.0, 16, MATS.woodDark);
  addWall(11, 1.5, 3, 0.3, 3.0, 16, MATS.woodDark);

  gateGroup.leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 0.18), MATS.rustIron);
  gateGroup.leftDoor.position.set(-0.95, 1.3, 11);
  scene.add(gateGroup.leftDoor);

  gateGroup.rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 0.18), MATS.rustIron);
  gateGroup.rightDoor.position.set(0.95, 1.3, 11);
  scene.add(gateGroup.rightDoor);

  gateGroup.wireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff, emissiveIntensity: 1.4 })
  );
  gateGroup.wireMesh.rotation.z = Math.PI / 2;
  gateGroup.wireMesh.position.set(0, 1.45, 10.85);
  scene.add(gateGroup.wireMesh);

  gateGroup.planksMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.1), MATS.woodDark);
  gateGroup.planksMesh.position.set(0, 1.1, 10.82);
  scene.add(gateGroup.planksMesh);

  gateGroup.lockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), MATS.goldBell);
  gateGroup.lockMesh.position.set(0, 0.8, 10.8);
  scene.add(gateGroup.lockMesh);
}

function createBreakableWindow(x, y, z, w, h, d) {
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MATS.glass);
  pane.position.set(x, y, z);
  pane.userData = { broken: false, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w + 0.3, h, d + 0.3)) };
  scene.add(pane);
  STATE.breakables.push(pane);
}

export function spawnGrabbable(kind, pos, mass = 1.0, heavy = false) {
  let mesh;
  if (kind === 'mandarin') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), new THREE.MeshStandardMaterial({ color: 0xff7700, roughness: 0.4 }));
  } else if (kind === 'ornament') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), new THREE.MeshStandardMaterial({ color: 0xd9162a, roughness: 0.15, metalness: 0.8 }));
  } else if (kind === 'candlestick') {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 0.36, 10), MATS.goldBell);
  } else if (kind === 'crowbar') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 0.05), MATS.rustIron);
  } else if (kind === 'pliers') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.04), MATS.rustIron);
  } else if (kind === 'iceKey') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), new THREE.MeshPhysicalMaterial({ color: 0x88ddff, transparent: true, opacity: 0.72, roughness: 0.1 }));
  } else if (kind === 'chair') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.48), MATS.woodDark);
  } else {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), MATS.redBow);
  }
  mesh.position.copy(pos);
  mesh.castShadow = true;
  mesh.userData = {
    kind,
    mass,
    heavy,
    velocity: new THREE.Vector3(),
    grabbedBy: null,
    isMelted: false,
    thrownBySanta: false
  };
  scene.add(mesh);
  STATE.grabbables.push(mesh);
  return mesh;
}
// ================= МОДЕЛЬ ЗЛОГО ДЕДА МОРОЗА И ЕГО АНИМАЦИИ =================
export const santa = {
  root: new THREE.Group(),
  torso: new THREE.Group(),
  headGroup: new THREE.Group(),
  jaw: null,
  leftArm: new THREE.Group(),
  rightArm: new THREE.Group(),
  leftLeg: new THREE.Group(),
  rightLeg: new THREE.Group(),
  state: 'patrol', // 'patrol' | 'stalk_corner' | 'chase' | 'windup_throw' | 'swing_hit' | 'fly_away'
  heldItem: null,
  animTime: 0,
  twitchTimer: 0,
  twitchAngle: new THREE.Vector3(),
  speakMouthOpen: 0,
  waypoints: [
    new THREE.Vector3(-2.5, 0, -2.5),
    new THREE.Vector3(3.5, 0, -2.5),
    new THREE.Vector3(3.5, 0, 3.2),
    new THREE.Vector3(-3.2, 0, 3.2),
    new THREE.Vector3(0.0, 0, 7.5)
  ],
  wpIndex: 0,
  flightCycleTimer: 65,
  scareCooldown: 12,
  attackCooldown: 0
};

export function buildEvilSanta() {
  const furMat = new THREE.MeshStandardMaterial({ color: 0xeae6df, roughness: 0.95 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb86b58, roughness: 0.65 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x99ffaa });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xd9c89e, roughness: 0.35 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });

  // Ноги
  const makeLeg = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.85, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.55, 10), MATS.santaCoat);
    thigh.position.y = -0.25;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.35, 10), bootMat);
    boot.position.y = -0.68;
    g.add(thigh, boot);
    return g;
  };
  santa.leftLeg = makeLeg(-0.2);
  santa.rightLeg = makeLeg(0.2);
  santa.root.add(santa.leftLeg, santa.rightLeg);

  // Туловище в рваном тулупе
  santa.torso.position.set(0, 0.85, 0);
  const coatBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.95, 14), MATS.santaCoat);
  coatBody.position.y = 0.48;
  coatBody.castShadow = true;
  santa.torso.add(coatBody);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.12, 14), bootMat);
  belt.position.y = 0.35;
  santa.torso.add(belt);

  const furStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.08), furMat);
  furStrip.position.set(0, 0.48, 0.31);
  santa.torso.add(furStrip);

  // Голова с очками, бородой и зубастой пастью (БЕЗ списка)
  santa.headGroup.position.set(0, 1.05, 0.04);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), skinMat);
  skull.scale.set(0.92, 1.12, 0.98);
  santa.headGroup.add(skull);

  // Светящиеся жуткие глаза
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  eyeL.position.set(-0.068, 0.04, 0.185);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;
  santa.headGroup.add(eyeL, eyeR);

  // Круглые очки в тонкой оправе
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.9, roughness: 0.2 });
  const rimL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 8, 16), glassFrameMat);
  rimL.position.set(-0.068, 0.038, 0.205);
  const rimR = rimL.clone();
  rimR.position.x = 0.068;
  santa.headGroup.add(rimL, rimR);

  // Верхние острые зубы
  for (let t = -3; t <= 3; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.035, 5), toothMat);
    tooth.rotation.x = Math.PI;
    tooth.position.set(t * 0.021, -0.045, 0.195);
    santa.headGroup.add(tooth);
  }

  // Нижняя челюсть (двигается в такт русской речи и крикам)
  santa.jaw = new THREE.Group();
  santa.jaw.position.set(0, -0.06, 0.05);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.14), skinMat);
  chin.position.set(0, -0.02, 0.1);
  santa.jaw.add(chin);

  for (let t = -3; t <= 3; t++) {
    const bTooth = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.032, 5), toothMat);
    bTooth.position.set(t * 0.02, 0.015, 0.145);
    santa.jaw.add(bTooth);
  }

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 12), furMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.22, 0.11);
  santa.jaw.add(beard);
  santa.headGroup.add(santa.jaw);

  // Красный колпак с помпоном
  const hatBase = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 16), furMat);
  hatBase.rotation.x = Math.PI / 2;
  hatBase.position.y = 0.14;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.48, 12), MATS.santaCoat);
  hatCone.position.set(-0.05, 0.34, -0.04);
  hatCone.rotation.z = 0.28;
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), furMat);
  pompom.position.set(-0.18, 0.54, -0.06);
  santa.headGroup.add(hatBase, hatCone, pompom);

  santa.torso.add(santa.headGroup);

  // Руки в белых перчатках
  const makeArm = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.88, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.65, 10), MATS.santaCoat);
    sleeve.position.y = -0.3;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 10), furMat);
    cuff.position.y = -0.62;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), gloveMat);
    hand.position.y = -0.72;
    g.add(sleeve, cuff, hand);
    return g;
  };
  santa.leftArm = makeArm(-0.36);
  santa.rightArm = makeArm(0.36);
  santa.torso.add(santa.leftArm, santa.rightArm);

  santa.root.add(santa.torso);
  santa.root.position.set(2.8, 0, -2.5);
  scene.add(santa.root);
}

// Подбор ближайшего свободного предмета (стул, кочерга, лом, шар и т.д.)
function santaGrabNearestObject() {
  if (santa.heldItem) return;
  let best = null;
  let bestDist = 3.2;
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy) continue;
    const d = item.position.distanceTo(santa.root.position);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  if (best) {
    santa.heldItem = best;
    best.userData.grabbedBy = 'santa';
    best.userData.velocity.set(0, 0, 0);
  }
}

// Швырнуть зажатый предмет прямо в игрока
function santaThrowHeldItem(targetPos) {
  const item = santa.heldItem;
  if (!item) return;
  item.userData.grabbedBy = null;
  item.userData.thrownBySanta = true;
  const dir = new THREE.Vector3().subVectors(targetPos, item.position).normalize();
  dir.y += 0.14;
  item.userData.velocity.copy(dir.multiplyScalar(11.5));
  santa.heldItem = null;
  emitNoise(santa.root.position, 0.7, 'hit');
}

export function updateEvilSanta(dt, playerPos, isPlayerHidden, speakFn) {
  if (STATE.gameOver || STATE.escaped) return;
  santa.animTime += dt;
  if (santa.attackCooldown > 0) santa.attackCooldown -= dt;
  if (santa.scareCooldown > 0) santa.scareCooldown -= dt;

  // 1. ЦИКЛ УЛЁТА ДЕДА МОРОЗА ЗА ТЕРРИТОРИЮ ДОМА
  if (!STATE.santaAway) {
    santa.flightCycleTimer -= dt;
    if (santa.flightCycleTimer <= 0 && santa.state === 'patrol') {
      santa.state = 'fly_away';
      STATE.santaAway = true;
      STATE.santaAwayTimer = 38;
      speakFn('Посиди тихо, мне нужно слетать к Настоящему Деду Морозу... скоро вернусь!');
      emitNoise(santa.root.position, 0.9, 'bell');
    }
  } else {
    STATE.santaAwayTimer -= dt;
    santa.root.position.y += dt * 4.5;
    santa.root.rotation.y += dt * 2.0;
    if (STATE.santaAwayTimer <= 0) {
      STATE.santaAway = false;
      santa.flightCycleTimer = 75;
      santa.root.position.set(0, 0, 8.5);
      santa.root.rotation.set(0, 0, 0);
      santa.state = 'patrol';
      emitNoise(santa.root.position, 1.0, 'thud');
      speakFn('О-хо-хо! Я прилетел! Пора проверять мои подарки!');
    }
    return;
  }

  // 2. КОНВУЛЬСИВНЫЕ ХОРРОР-ПОДЁРГИВАНИЯ ГОЛОВОЙ
  santa.twitchTimer -= dt;
  if (santa.twitchTimer <= 0) {
    santa.twitchTimer = 0.4 + Math.random() * 1.8;
    santa.twitchAngle.set(
      (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.65,
      (Math.random() - 0.5) * 0.55
    );
  }
  santa.headGroup.rotation.x = THREE.MathUtils.lerp(santa.headGroup.rotation.x, santa.twitchAngle.x, dt * 14);
  santa.headGroup.rotation.y = THREE.MathUtils.lerp(santa.headGroup.rotation.y, santa.twitchAngle.y, dt * 14);
  santa.headGroup.rotation.z = THREE.MathUtils.lerp(santa.headGroup.rotation.z, santa.twitchAngle.z, dt * 14);

  // Анимация челюсти во время речи или скримера
  const targetJaw = santa.speakMouthOpen > 0 ? Math.abs(Math.sin(santa.animTime * 18)) * 0.42 : 0.06;
  santa.jaw.rotation.x = THREE.MathUtils.lerp(santa.jaw.rotation.x, targetJaw, dt * 20);
  if (santa.speakMouthOpen > 0) santa.speakMouthOpen -= dt;

  // 3. ЗРЕНИЕ, СЛУХ И СКРИМЕРЫ ИЗ-ЗА УГЛА
  const distToPlayer = santa.root.position.distanceTo(playerPos);
  const toPlayer = new THREE.Vector3().subVectors(playerPos, santa.root.position);
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(santa.root.quaternion);
  const angleToPlayer = forward.angleTo(toPlayer.clone().setY(0).normalize());

  const canSeePlayer = !STATE.inCage && !isPlayerHidden && distToPlayer < 11.5 && angleToPlayer < 1.15;
  const heardRecentNoise = !STATE.inCage && STATE.lastNoisePos && (performance.now() - STATE.lastNoiseTime < 3500) &&
    santa.root.position.distanceTo(STATE.lastNoisePos) < (STATE.lastNoiseLevel * 14);

  if (canSeePlayer) {
    if (STATE.fear < 45 && santa.scareCooldown <= 0 && distToPlayer > 3.2) {
      santa.scareCooldown = 20;
      STATE.fear = Math.min(100, STATE.fear + 35);
      santa.speakMouthOpen = 1.2;
      playProceduralSound('scream', 1.0);
      speakFn('БУ-У-У! Бойся сильнее, тогда подарок выйдет слаще!');
    }
    if (santa.state !== 'windup_throw' && santa.state !== 'swing_hit') {
      santa.state = 'chase';
    }
  } else if (heardRecentNoise && santa.state === 'patrol') {

    santa.state = 'stalk_corner';
  }

  // 4. ЛОГИКА ПОВЕДЕНИЯ И БОЕВЫХ АНИМАЦИЙ
  let moveSpeed = 1.55;
  let targetDest = santa.waypoints[santa.wpIndex];

  if (santa.state === 'chase') {
    targetDest = playerPos.clone();
    moveSpeed = 2.35;
    santaGrabNearestObject();

    if (santa.heldItem && distToPlayer > 3.2 && distToPlayer < 7.8 && santa.attackCooldown <= 0) {
      santa.state = 'windup_throw';
      santa.attackCooldown = 1.1;
      santa.speakMouthOpen = 0.9;
      speakFn('Лови подарочек!');
    } else if (distToPlayer <= 1.65 && santa.attackCooldown <= 0) {
      santa.state = 'swing_hit';
      santa.attackCooldown = 0.85;
      santa.speakMouthOpen = 0.8;
    }
  } else if (santa.state === 'stalk_corner' && STATE.lastNoisePos) {
    targetDest = STATE.lastNoisePos.clone();
    moveSpeed = 1.85;
    if (santa.root.position.distanceTo(targetDest) < 1.2) {
      santa.state = 'patrol';
    }
  } else if (santa.state === 'patrol') {
    if (santa.root.position.distanceTo(targetDest) < 1.0) {
      santa.wpIndex = (santa.wpIndex + 1) % santa.waypoints.length;
    }
  }

  if (santa.state === 'windup_throw') {
    santa.rightArm.rotation.x = THREE.MathUtils.lerp(santa.rightArm.rotation.x, -2.6, dt * 10);
    santa.torso.rotation.x = THREE.MathUtils.lerp(santa.torso.rotation.x, -0.25, dt * 10);
    if (santa.attackCooldown <= 0.25) {
      santaThrowHeldItem(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)));
      santa.state = 'chase';
      santa.attackCooldown = 2.2;
    }
  } else if (santa.state === 'swing_hit') {
    santa.rightArm.rotation.x = Math.sin((0.85 - santa.attackCooldown) * 10) * -2.2;
    if (santa.attackCooldown <= 0.35 && distToPlayer < 1.85) {
      STATE.playerHP -= santa.heldItem ? 45 : 30;
      STATE.fear = Math.min(100, STATE.fear + 30);
      playProceduralSound('hit', 1.0);
      santa.attackCooldown = 1.6;
      santa.state = 'chase';
      if (STATE.playerHP <= 0) {
        STATE.gameOver = true;
        speakFn('Вот и готов мой лучший подарок на Новый год! О-хо-хо!');
      }
    }
  } else {
    const dir = new THREE.Vector3().subVectors(targetDest, santa.root.position).setY(0);
    if (dir.lengthSq() > 0.01) {
      dir.normalize();
      santa.root.position.addScaledVector(dir, moveSpeed * dt);
      const targetRot = Math.atan2(dir.x, dir.z);
      santa.root.rotation.y = THREE.MathUtils.lerp(santa.root.rotation.y, targetRot, dt * 6);
    }

    const stride = santa.animTime * (moveSpeed * 3.8);
    santa.leftLeg.rotation.x = Math.sin(stride) * 0.55;
    santa.rightLeg.rotation.x = -Math.sin(stride) * 0.55;
    santa.leftArm.rotation.x = -Math.sin(stride) * 0.45;
    if (!santa.heldItem) {
      santa.rightArm.rotation.x = Math.sin(stride) * 0.45;
    } else {
      santa.rightArm.rotation.x = -1.75 + Math.sin(stride) * 0.15;
    }
    const hunch = santa.state === 'chase' ? 0.34 : 0.12;
    santa.torso.rotation.x = THREE.MathUtils.lerp(santa.torso.rotation.x, hunch, dt * 6);
    santa.torso.rotation.z = Math.cos(stride) * 0.08;
  }

  if (santa.heldItem) {
    const handWorldPos = new THREE.Vector3(0, -0.72, 0.12);
    santa.rightArm.localToWorld(handWorldPos);
    santa.heldItem.position.copy(handWorldPos);
  }
}
// ================= VR-КОНТРОЛЛЕРЫ, ХВАТ С ВЕСОМ И БЕГ РУКАМИ =================
const controllerModelFactory = new XRControllerModelFactory();
export const controllers = [];
const heldByHand = [null, null];
const prevHandPos = [new THREE.Vector3(), new THREE.Vector3()];
const handVelocity = [new THREE.Vector3(), new THREE.Vector3()];

export function setupControllers() {
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    grip.add(controllerModelFactory.createControllerModel(grip));
    playerRig.add(ctrl);
    playerRig.add(grip);

    if (i === 0) {
      ctrl.add(flashLight);
      wristWatch.position.set(0, 0.04, 0.08);
      wristWatch.rotation.x = -0.5;
      ctrl.add(wristWatch);
    }

    ctrl.addEventListener('selectstart', () => tryGrabItem(i));
    ctrl.addEventListener('selectend', () => releaseItem(i));
    ctrl.addEventListener('squeezestart', () => tryGrabItem(i));
    ctrl.addEventListener('squeezeend', () => releaseItem(i));

    controllers.push(ctrl);
  }
}

function tryGrabItem(handIndex) {
  if (heldByHand[handIndex]) return;
  const handPos = new THREE.Vector3();
  controllers[handIndex].getWorldPosition(handPos);

  let closest = null;
  let minDist = 0.35;
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy === 'santa') continue;
    const d = item.position.distanceTo(handPos);
    if (d < minDist) {
      minDist = d;
      closest = item;
    }
  }
  if (closest) {
    heldByHand[handIndex] = closest;
    closest.userData.grabbedBy = handIndex;
    closest.userData.velocity.set(0, 0, 0);
  }
}

function releaseItem(handIndex) {
  const item = heldByHand[handIndex];
  if (!item) return;
  heldByHand[handIndex] = null;
  item.userData.grabbedBy = null;
  const massFactor = Math.max(0.35, 1.4 / item.userData.mass);
  item.userData.velocity.copy(handVelocity[handIndex]).multiplyScalar(massFactor);
}

export function updateHandsAndPhysics(dt) {
  const headPos = new THREE.Vector3();
  camera.getWorldPosition(headPos);

  STATE.isCrouching = headPos.y < 1.15;

  if (controllers[0]) {
    const lPos = new THREE.Vector3();
    const lDir = new THREE.Vector3(0, 0, -1);
    controllers[0].getWorldPosition(lPos);
    lDir.applyQuaternion(controllers[0].getWorldQuaternion(new THREE.Quaternion()));
    flashLightTarget.position.copy(lPos).addScaledVector(lDir, 5);
  }

  const session = renderer.xr.getSession();
  let armSwingEnergy = 0;

  for (let i = 0; i < 2; i++) {
    const ctrl = controllers[i];
    if (!ctrl) continue;
    const curPos = new THREE.Vector3();
    ctrl.getWorldPosition(curPos);
    if (dt > 0) {
      handVelocity[i].subVectors(curPos, prevHandPos[i]).divideScalar(dt);
      armSwingEnergy += handVelocity[i].length();
    }
    prevHandPos[i].copy(curPos);

    const item = heldByHand[i];
    if (item) {
      const twoHands = heldByHand[0] === item && heldByHand[1] === item;
      const lag = twoHands ? 22 : Math.max(4, 18 / item.userData.mass);
      item.position.lerp(curPos, Math.min(1, dt * lag));
      item.quaternion.slerp(ctrl.getWorldQuaternion(new THREE.Quaternion()), Math.min(1, dt * lag));

      // Удар по замку клетки предметом прямо в руке!
      if (STATE.inCage && !STATE.cageBroken) {
        const lockWorld = new THREE.Vector3(-2.75, 1.0, -3.0);
        if (item.position.distanceTo(lockWorld) < 0.45 && item.userData.heavy) {
          STATE.cageBroken = true;
          STATE.inCage = false;
          cageDoorGroup.rotation.y = -1.6;
          emitNoise(lockWorld, 0.95, 'hit');
        }
      }

      // Поедание мандарина
      if (item.userData.kind === 'mandarin' && item.position.distanceTo(headPos) < 0.24) {
        item.visible = false;
        heldByHand[i] = null;
        STATE.hunger = Math.min(100, STATE.hunger + 35);
        STATE.energy = Math.min(100, STATE.energy + 15);
        playProceduralSound('generic', 0.4);
      }

      // Растопка ледяного ключа у камина
      if (item.userData.kind === 'iceKey' && !item.userData.isMelted) {
        if (item.position.distanceTo(new THREE.Vector3(4.5, 0.4, -4.2)) < 0.85) {
          item.userData.isMelted = true;
          STATE.iceKeyMelted = true;
          item.scale.set(0.5, 0.5, 0.5);
          item.material.color.setHex(0xffd700);
          item.material.opacity = 1.0;
          playProceduralSound('bell', 0.6);
        }
      }

      // Применение инструментов на воротах выхода
      if (item.position.distanceTo(new THREE.Vector3(0, 1.2, 10.8)) < 1.1) {
        if (item.userData.kind === 'pliers' && !STATE.gateWireCut) {
          STATE.gateWireCut = true;
          gateGroup.wireMesh.visible = false;
          emitNoise(item.position, 0.5, 'hit');
        }
        if (item.userData.kind === 'crowbar' && !STATE.gatePlanksRemoved) {
          STATE.gatePlanksRemoved = true;
          gateGroup.planksMesh.visible = false;
          emitNoise(item.position, 0.85, 'hit');
        }
        if (item.userData.kind === 'iceKey' && item.userData.isMelted && !STATE.gateUnlocked) {
          STATE.gateUnlocked = true;
          gateGroup.lockMesh.visible = false;
          emitNoise(item.position, 0.4, 'bell');
        }
      }
    }
  }

  // Перемещение игрока стиком
  if (session && session.inputSources) {
    for (const src of session.inputSources) {
      if (src.gamepad && src.gamepad.axes.length >= 4) {
        const ax = src.gamepad.axes[2];
        const ay = src.gamepad.axes[3];
        if (Math.abs(ax) > 0.15 || Math.abs(ay) > 0.15) {
          const wantsSprint = armSwingEnergy > 2.4 && STATE.energy > 5;
          STATE.isRunning = wantsSprint;
          const speed = wantsSprint ? 3.8 : (STATE.isCrouching ? 1.1 : 1.9);

          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          camDir.y = 0;
          camDir.normalize();
          const camRight = new THREE.Vector3().crossVectors(camDir, new THREE.Vector3(0, 1, 0));

          const nextPos = playerRig.position.clone()
            .addScaledVector(camDir, -ay * speed * dt)
            .addScaledVector(camRight, ax * speed * dt);

          if (!checkPlayerBlocked(nextPos)) {
            playerRig.position.copy(nextPos);
          }

          if (wantsSprint) {
            STATE.energy = Math.max(0, STATE.energy - dt * 14);
            if (Math.random() < dt * 4) emitNoise(playerRig.position, 0.75, 'thud');
          } else if (!STATE.isCrouching && Math.random() < dt * 1.5) {
            emitNoise(playerRig.position, 0.22, 'generic');
          }
        } else {
          STATE.isRunning = false;
        }
      }
    }
  }

  // Проверка колокольчиков на новогодней арке
  if (!STATE.isCrouching) {
    for (const bell of STATE.bells) {
      if (bell.position.distanceTo(headPos) < 0.65) {
        emitNoise(bell.position, 0.95, 'bell');
      }
    }
  }

  // Физика свободных/брошенных предметов
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null) continue;

    if (STATE.inCage && !STATE.cageBroken) {
      const lockWorld = new THREE.Vector3(-2.75, 1.0, -3.0);
      if (item.position.distanceTo(lockWorld) < 0.45 && (item.userData.heavy || item.userData.velocity.length() > 1.5)) {
        STATE.cageBroken = true;
        STATE.inCage = false;
        cageDoorGroup.rotation.y = -1.6;
        emitNoise(lockWorld, 0.95, 'hit');
      }
    }

    if (item.position.y > 0.08 || item.userData.velocity.lengthSq() > 0.01) {
      item.userData.velocity.y -= 9.8 * dt;
      item.position.addScaledVector(item.userData.velocity, dt);

      if (item.userData.thrownBySanta && item.position.distanceTo(headPos) < 0.48) {
        STATE.playerHP -= 25;
        STATE.fear = Math.min(100, STATE.fear + 25);
        item.userData.thrownBySanta = false;
        playProceduralSound('hit', 0.9);
      }

      for (const win of STATE.breakables) {
        if (!win.userData.broken && win.userData.box.containsPoint(item.position)) {
          win.userData.broken = true;
          win.visible = false;
          emitNoise(win.position, 1.0, 'glass');
        }
      }

      if (item.position.y <= 0.08) {
        item.position.y = 0.08;
        if (item.userData.velocity.length() > 1.2) {
          emitNoise(item.position, Math.min(0.9, item.userData.mass * 0.35), 'thud');
        }
        item.userData.velocity.set(0, 0, 0);
        item.userData.thrownBySanta = false;
      }
    }
  }
}

function checkPlayerBlocked(pos) {
  if (STATE.inCage && !STATE.cageBroken) {
    if (pos.x < -4.8 || pos.x > -3.55 || pos.z < -4.4 || pos.z > -3.15) return true;
  }
  const pBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(pos.x, 1.0, pos.z),
    new THREE.Vector3(0.45, 1.8, 0.45)
  );
  for (const win of STATE.breakables) {
    if (win.userData.broken && win.userData.box.intersectsBox(pBox)) {
      return false;
    }
  }
  for (const wBox of wallsColliders) {
    if (wBox.intersectsBox(pBox)) return true;
  }
  return false;
}
// ================= РУССКИЙ ГОЛОСОВОЙ ИИ ДЕДА МОРОЗА =================
let lastSpokenTime = 0;

export function speakSanta(text) {
  if (!('speechSynthesis' in window)) return;
  if (performance.now() - lastSpokenTime < 3500) return;
  lastSpokenTime = performance.now();

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ru-RU';
  utter.pitch = 0.35;
  utter.rate = 0.86;
  utter.volume = 1.0;
  santa.speakMouthOpen = Math.max(1.5, text.length * 0.08);
  window.speechSynthesis.speak(utter);
}

const ambientPhrases = [
  'Где же мой маленький подарочек... ёлочка уже ждёт...',
  'Слышу-слышу, как у кого-то в животике урчит...',
  'Не прячься, в коробочке с бантом тебе будет так уютно...',
  'Настоящий Дед Мороз заплатит мне мешок золота за тебя...',
  'Ну же, испугайся... страх делает подарок идеальным!'
];

// ================= ГЛАВНЫЙ ИГРОВОЙ ЦИКЛ =================
const clock = new THREE.Clock();
let ambientSpeechTimer = 14;

buildWorld();
buildEvilSanta();
setupControllers();

setTimeout(() => {
  if (STATE.started) {
    speakSanta('Посиди пока в подарочной клеточке... скоро пойдёшь под ёлочку!');
  }
}, 2500);

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  fireplaceLight.intensity = 2.0 + Math.sin(performance.now() * 0.015) * 0.45;
  treeLight.intensity = 1.5 + Math.cos(performance.now() * 0.01) * 0.25;

  if (STATE.started && !STATE.gameOver && !STATE.escaped) {
    if (!STATE.isRunning) {
      STATE.energy = Math.min(100, STATE.energy + dt * 6.5);
    }
    STATE.hunger = Math.max(0, STATE.hunger - dt * 0.85);
    if (STATE.hunger <= 5 && Math.random() < dt * 0.5) {
      emitNoise(playerRig.position, 0.65, 'generic');
    }

    const pHead = new THREE.Vector3();
    camera.getWorldPosition(pHead);
    let isHidden = false;
    for (const spot of STATE.hidingSpots) {
      if (spot.containsPoint(pHead)) isHidden = true;
    }

    const distSanta = santa.root.position.distanceTo(playerRig.position);
    if (!STATE.santaAway && distSanta < 6.0 && !isHidden) {
      STATE.fear = Math.min(100, STATE.fear + dt * 9.0);
    } else {
      STATE.fear = Math.max(10, STATE.fear - dt * 3.0);
    }

    if (STATE.fear > 70) {
      const session = renderer.xr.getSession();
      if (session && Math.sin(performance.now() * 0.016) > 0.85) {
        for (const src of session.inputSources) {
          if (src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]) {
            src.gamepad.hapticActuators[0].pulse(0.6, 60);
          }
        }
      }
    }

    if (!STATE.santaAway) {
      ambientSpeechTimer -= dt;
      if (ambientSpeechTimer <= 0) {
        ambientSpeechTimer = 18 + Math.random() * 12;
        const phrase = ambientPhrases[Math.floor(Math.random() * ambientPhrases.length)];
        speakSanta(phrase);
      }
    }

    if (STATE.gateWireCut && STATE.gatePlanksRemoved && STATE.gateUnlocked) {
      gateGroup.leftDoor.rotation.y = THREE.MathUtils.lerp(gateGroup.leftDoor.rotation.y, 1.4, dt * 3);
      gateGroup.rightDoor.rotation.y = THREE.MathUtils.lerp(gateGroup.rightDoor.rotation.y, -1.4, dt * 3);
      if (playerRig.position.z > 11.3) {
        STATE.escaped = true;
        speakSanta('НЕТ! Вернись, мой новогодний подарочек!');
      }
    }

    updateHandsAndPhysics(dt);
    updateEvilSanta(dt, playerRig.position, isHidden, speakSanta);
    updateWristWatch();
  }

  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});


