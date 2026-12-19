import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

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

// ================= СЦЕНА И РЕНДЕР (META QUEST 3S) =================
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03050a);
scene.fog = new THREE.FogExp2(0x05070e, 0.045);

export const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 75);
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
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const vrButton = VRButton.createButton(renderer);
document.getElementById('vr-btn-container').appendChild(vrButton);

// Автоматический запуск игры при входе в VR-режим шлема!
renderer.xr.addEventListener('sessionstart', () => {
  STATE.started = true;
  const warn = document.getElementById('warning-screen');
  if (warn) warn.style.display = 'none';
  if (audioCtx.state === 'suspended') audioCtx.resume();
  startAmbientWind();
});

const acceptBtn = document.getElementById('accept-btn');
if (acceptBtn) {
  acceptBtn.addEventListener('click', () => {
    STATE.started = true;
    document.getElementById('warning-screen').style.display = 'none';
    if (audioCtx.state === 'suspended') audioCtx.resume();
    startAmbientWind();
  });
}

// ================= АУДИО-СИНТЕЗАТОР (МЕТЕЛЬ, СЕРДЦЕ, ШАГИ, СКРИМЕРЫ) =================
export const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let windGainNode = null;

function startAmbientWind() {
  if (windGainNode || audioCtx.state === 'suspended') return;
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  let lastOut = 0.0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    output[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = output[i];
    output[i] *= 2.6;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;

  windGainNode = audioCtx.createGain();
  windGainNode.gain.value = 0.045;

  src.connect(filter);
  filter.connect(windGainNode);
  windGainNode.connect(audioCtx.destination);
  src.start(0);
}

export function emitNoise(pos, level, type = 'generic') {
  if (level > STATE.lastNoiseLevel || performance.now() - STATE.lastNoiseTime > 1100) {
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
    osc.frequency.setValueAtTime(1520, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.55);
    gain.gain.setValueAtTime(0.3 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  } else if (type === 'glass') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.linearRampToValueAtTime(85, now + 0.38);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
  } else if (type === 'hit' || type === 'thud') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.28);
    gain.gain.setValueAtTime(0.45 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  } else if (type === 'scream') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(590, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.72);
    gain.gain.setValueAtTime(0.46, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
  } else if (type === 'heartbeat') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    gain.gain.setValueAtTime(0.36 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  } else {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(0.14 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  }
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.8);
}

// ================= ПРОЦЕДУРНЫЕ PBR-ТЕКСТУРЫ С РЕЛЬЕФОМ =================
function createProceduralTexture(kind, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (kind === 'wood') {
    ctx.fillStyle = '#382112';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(18,8,3,0.32)' : 'rgba(92,56,32,0.24)';
      ctx.fillRect(0, (i * 3) % 512, 512, 2);
    }
    for (let p = 0; p < 512; p += 64) {
      ctx.fillStyle = 'rgba(10,5,2,0.55)';
      ctx.fillRect(p, 0, 3, 512);
    }
  } else if (kind === 'wallpaper') {
    ctx.fillStyle = '#3b3429';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(22,17,12,0.38)';
    for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 4, 512);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (kind === 'brick') {
    ctx.fillStyle = '#4a1b14';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#261e1c';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(0, y, 512, 4);
      const offset = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = offset; x < 512; x += 64) ctx.fillRect(x, y, 4, 32);
    }
  } else if (kind === 'coat') {
    ctx.fillStyle = '#6b0909';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(150,15,15,0.25)' : 'rgba(18,0,0,0.38)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 5, 5);
    }
    ctx.fillStyle = '#070202';
    for (let p = 0; p < 22; p++) {
      ctx.beginPath();
      const cx = Math.random() * 480 + 16;
      const cy = Math.random() * 480 + 16;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 26, cy + 7);
      ctx.lineTo(cx + 12, cy + 24);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = '#cad6e6';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(130,150,180,0.35)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (kind === 'rust') {
    ctx.fillStyle = '#26211f';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 750; i++) {
      ctx.fillStyle = 'rgba(115,45,16,0.38)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 8, 5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

const woodTex = createProceduralTexture('wood', 8, 8);
const rustTex = createProceduralTexture('rust', 2, 2);
const coatTex = createProceduralTexture('coat', 2, 2);
const brickTex = createProceduralTexture('brick', 2, 2);

export const MATS = {
  woodFloor: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.015, roughness: 0.52 }),
  woodDark: new THREE.MeshStandardMaterial({ map: createProceduralTexture('wood', 2, 2), color: 0x634130, roughness: 0.65 }),
  wallpaper: new THREE.MeshStandardMaterial({ map: createProceduralTexture('wallpaper', 6, 2), roughness: 0.85 }),
  brick: new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickTex, bumpScale: 0.025, roughness: 0.8 }),
  santaCoat: new THREE.MeshStandardMaterial({ map: coatTex, bumpMap: coatTex, bumpScale: 0.02, roughness: 0.78 }),
  snow: new THREE.MeshStandardMaterial({ map: createProceduralTexture('snow', 14, 14), roughness: 0.92 }),
  rustIron: new THREE.MeshStandardMaterial({ map: rustTex, bumpMap: rustTex, bumpScale: 0.018, roughness: 0.48, metalness: 0.78 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.1 }),
  goldBell: new THREE.MeshStandardMaterial({ color: 0xffcc44, roughness: 0.22, metalness: 0.88 }),
    redBow: new THREE.MeshStandardMaterial({ color: 0xaa0c18, roughness: 0.58 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x0e3616, roughness: 0.86 })
};

// ================= ОСВЕЩЕНИЕ И ФОНАРИК =================
const hemiLight = new THREE.HemisphereLight(0x28385c, 0x1a0e0a, 0.46);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x6c8cc7, 0.6);
moonLight.position.set(14, 22, 12);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
scene.add(moonLight);

export const fireplaceLight = new THREE.PointLight(0xff5511, 2.4, 10);
fireplaceLight.position.set(4.5, 0.9, -4.4);
scene.add(fireplaceLight);

export const treeLight = new THREE.PointLight(0xffcc66, 1.8, 9);
treeLight.position.set(-1.5, 1.8, -4.0);
scene.add(treeLight);

export const flashLight = new THREE.SpotLight(0xfff4dc, 4.5, 22, Math.PI / 5.2, 0.42, 1.1);
flashLight.castShadow = true;
flashLight.shadow.mapSize.set(512, 512);
export const flashLightTarget = new THREE.Object3D();
scene.add(flashLightTarget);
flashLight.target = flashLightTarget;

// ================= УМНЫЕ НАРУЧНЫЕ ЧАСЫ (НА РУССКОМ ЯЗЫКЕ) =================
const watchCanvas = document.createElement('canvas');
watchCanvas.width = 256;
watchCanvas.height = 128;
const watchCtx = watchCanvas.getContext('2d');
const watchTex = new THREE.CanvasTexture(watchCanvas);

export const wristWatch = new THREE.Mesh(
  new THREE.BoxGeometry(0.078, 0.016, 0.048),
  new THREE.MeshBasicMaterial({ map: watchTex })
);

export function updateWristWatch() {
  watchCtx.fillStyle = '#07090b';
  watchCtx.fillRect(0, 0, 256, 128);
  watchCtx.strokeStyle = '#4a4a4a';
  watchCtx.strokeRect(2, 2, 252, 124);

  const drawBar = (y, label, val, color) => {
    watchCtx.fillStyle = '#ddd';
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
// ================= ПОСТРОЙКА ДОМА, СНЕГОПАДА, КЛЕТКИ И АРКИ =================
export const wallsColliders = [];
export const cageDoorGroup = new THREE.Group();
export const gateGroup = { wireMesh: null, planksMesh: null, lockMesh: null, leftDoor: null, rightDoor: null };
export let snowParticles = null;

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
  // Пол с красным ковром в центре гостиной
  addWall(0, -0.05, 0, 12, 0.1, 10, MATS.woodFloor, false);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.015, 3.8), MATS.redBow);
  carpet.position.set(-0.5, 0.008, -2.2);
  carpet.receiveShadow = true;
  scene.add(carpet);

  // Потолок с деревянными балками
  addWall(0, 3.4, 0, 12, 0.15, 10, MATS.woodDark, false);
  for (let bz = -4; bz <= 4; bz += 2) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.18, 0.22), MATS.woodDark);
    beam.position.set(0, 3.25, bz);
    scene.add(beam);
  }

  // Заснеженный двор
  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), MATS.snow);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = -0.06;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  // Наружные стены с оконными рамами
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

  // Внутренняя перегородка с новогодней аркой и бубенцами
  addWall(-3.5, 1.7, 0.5, 5.0, 3.4, 0.2);
  addWall(3.5, 1.7, 0.5, 5.0, 3.4, 0.2);
  addWall(0, 2.85, 0.5, 2.0, 1.1, 0.2);
  buildFestiveArchWithBells(0, 0, 0.5);

  // Детализированные объекты интерьера и двора
  buildSnowfall();
  buildStartingCage(-4.2, 0, -3.8);
  buildChristmasTree(-1.5, 0, -4.0);
  buildFireplace(4.5, 0, -4.5);
  buildDiningTable(2.5, 0, -2.2);
  buildHidingCloset(-4.8, 0, 2.8);
  buildYardAndExitGate();
}

function buildSnowfall() {
  const count = 900;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 28;
    pos[i * 3 + 1] = Math.random() * 9;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 28;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xeef5ff, size: 0.065, transparent: true, opacity: 0.85 });
  snowParticles = new THREE.Points(geo, mat);
  scene.add(snowParticles);
}

function buildStartingCage(cx, cy, cz) {
  const w = 1.6, h = 2.1, d = 1.6;
  // Угловые кованые стойки + поперечины
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [sx, sz] of corners) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), MATS.rustIron);
    post.position.set(cx + sx * (w / 2), h / 2, cz + sz * (d / 2));
    scene.add(post);
  }
  for (let i = -3; i <= 3; i++) {
    const off = i * 0.22;
    const barBack = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    barBack.position.set(cx + off, h / 2, cz - d / 2);
    scene.add(barBack);

    const barLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    barLeft.position.set(cx - w / 2, h / 2, cz + off);
    scene.add(barLeft);

    const barRight = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    barRight.position.set(cx + w / 2, h / 2, cz + off);
    scene.add(barRight);
  }
  // Крышка-подарок с объёмным красным бантом
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14), MATS.redBow);
  top.position.set(cx, h + 0.04, cz);
  scene.add(top);

  // Дверца клетки с петлями и навесным замком
  cageDoorGroup.position.set(cx - w / 2, 0, cz + d / 2);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), MATS.rustIron);
  frameTop.position.set(w / 2, h - 0.03, 0);
  const frameBot = frameTop.clone();
  frameBot.position.y = 0.03;
  cageDoorGroup.add(frameTop, frameBot);

  for (let i = 0; i <= 6; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    bar.position.set(i * 0.25, h / 2, 0);
    cageDoorGroup.add(bar);
  }
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), MATS.goldBell);
  lockBox.position.set(1.45, 1.0, 0.03);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 12, Math.PI), MATS.rustIron);
  shackle.position.set(1.45, 1.1, 0.03);
  cageDoorGroup.add(lockBox, shackle);
  scene.add(cageDoorGroup);

  // Резная тумбочка перед клеткой с массивным канделябром
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.76, 0.62), MATS.woodDark);
  stand.position.set(cx + 0.3, 0.38, cz + 1.25);
  stand.castShadow = true;
  scene.add(stand);

  spawnGrabbable('candlestick', new THREE.Vector3(cx + 0.2, 0.86, cz + 1.15), 2.2, true);
}

function buildFestiveArchWithBells(x, y, z) {
  const archLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.3, 10), MATS.pine);
  archLeft.position.set(x - 0.9, 1.15, z);
  const archRight = archLeft.clone();
  archRight.position.x = x + 0.9;
  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.05, 10), MATS.pine);
  archTop.rotation.z = Math.PI / 2;
  archTop.position.set(x, 2.25, z);
  scene.add(archLeft, archRight, archTop);

  for (let b = -1; b <= 1; b++) {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(x + b * 0.55, 1.98, z);
    const cup = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 12), MATS.goldBell);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), MATS.goldBell);
    clapper.position.y = -0.06;
    bellGroup.add(cup, clapper);
    scene.add(bellGroup);
    STATE.bells.push(bellGroup);
  }
}
function buildChristmasTree(x, y, z) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, y, z);

  // Ствол и крестовина
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 10), MATS.woodDark);
  trunk.position.y = 0.35;
  treeGroup.add(trunk);

  // 5 ярусов пушистых хвойных лап с лёгким поворотом
  for (let tier = 0; tier < 5; tier++) {
    const rBottom = 1.25 - tier * 0.21;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rBottom, 0.95, 16), MATS.pine);
    cone.position.y = 0.75 + tier * 0.52;
    cone.rotation.y = tier * 0.45;
    cone.castShadow = true;
    cone.receiveShadow = true;
    treeGroup.add(cone);
  }

  // Светящиеся разноцветные лампочки гирлянды по спирали
  const bulbColors = [0xff2222, 0xffcc00, 0x22ff66, 0x3399ff];
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    const angle = t * Math.PI * 8;
    const radius = (1.15 - t * 0.95);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 8, 8),
      new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] })
    );
    bulb.position.set(Math.cos(angle) * radius, 0.65 + t * 2.35, Math.sin(angle) * radius);
    treeGroup.add(bulb);
  }

  // Объёмная вифлеемская звезда на макушке
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.8 })
  );
  star.position.y = 3.25;
  treeGroup.add(star);
  scene.add(treeGroup);

  // Съёмные стеклянные ёлочные шары
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    spawnGrabbable(
      'ornament',
      new THREE.Vector3(x + Math.cos(ang) * 0.78, 1.0 + (i % 3) * 0.48, z + Math.sin(ang) * 0.78),
      0.25,
      false
    );
  }
}

function buildFireplace(x, y, z) {
  const fpGroup = new THREE.Group();
  fpGroup.position.set(x, y, z);

  // Кирпичный портал камина с дымоходом и каминной полкой
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.45, 0.78), MATS.brick);
  body.position.y = 0.725;
  body.castShadow = true;
  body.receiveShadow = true;

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.55), MATS.brick);
  chimney.position.set(0, 2.4, -0.1);

  const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 0.92), MATS.woodDark);
  mantle.position.set(0, 1.48, 0.04);

  // Тёмная топка, поленья и живой огонь
  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.75, 0.4), new THREE.MeshBasicMaterial({ color: 0x090403 }));
  firebox.position.set(0, 0.42, 0.22);

  for (let l = -1; l <= 1; l++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), MATS.woodDark);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, 0.16, 0.25 + l * 0.07);
    fpGroup.add(log);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.48, 8),
    new THREE.MeshBasicMaterial({ color: 0xff5500 })
  );
  flame.position.set(0, 0.36, 0.25);

  fpGroup.add(body, chimney, mantle, firebox, flame);
  scene.add(fpGroup);
}

function buildDiningTable(x, y, z) {
  // Столешница с 4 точёными ножками
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 1.05), MATS.woodDark);
  top.position.set(x, 0.78, z);
  top.castShadow = true;
  top.receiveShadow = true;
  scene.add(top);

  const legOffsets = [[-0.82, -0.42], [0.82, -0.42], [-0.82, 0.42], [0.82, 0.42]];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.76, 8), MATS.woodDark);
    leg.position.set(x + lx, 0.38, z + lz);
    scene.add(leg);
  }

  // Предметы на столе и рядом: мандарины, ледяной куб с ключом, стул, лом, кусачки
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.45, 0.88, z + 0.12), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.28, 0.88, z - 0.14), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.12, 0.88, z + 0.18), 0.2, false);
  spawnGrabbable('iceKey', new THREE.Vector3(x + 0.48, 0.92, z), 1.4, false);
  spawnGrabbable('chair', new THREE.Vector3(x - 1.15, 0.45, z), 4.5, true);
  spawnGrabbable('crowbar', new THREE.Vector3(4.9, 0.45, 3.8), 3.2, true);
  spawnGrabbable('pliers', new THREE.Vector3(-4.5, 0.85, 2.8), 1.1, false);
}

function buildHidingCloset(x, y, z) {
  const closet = new THREE.Group();
  closet.position.set(x, y, z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 0.08), MATS.woodDark);
  back.position.set(0, 1.125, -0.38);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.82), MATS.woodDark);
  sideL.position.set(-0.54, 1.125, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.54;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.88), MATS.woodDark);
  roof.position.set(0, 2.25, 0);
  closet.add(back, sideL, sideR, roof);
  scene.add(closet);

  STATE.hidingSpots.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1.1, z), new THREE.Vector3(1.05, 2.15, 0.75))
  );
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
    new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff, emissiveIntensity: 1.6 })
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
  pane.userData = {
    broken: false,
    box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w + 0.35, h, d + 0.35))
  };
  scene.add(pane);
  STATE.breakables.push(pane);
}
// ================= ДЕТАЛИЗИРОВАННЫЕ 3D-МОДЕЛИ ПРЕДМЕТОВ =================
export function spawnGrabbable(kind, pos, mass = 1.0, heavy = false) {
  const group = new THREE.Group();

  if (kind === 'mandarin') {
    const fruit = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xff7700, roughness: 0.42 })
    );
    fruit.scale.set(1.05, 0.88, 1.05);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.018, 6), MATS.pine);
    stem.position.y = 0.045;
    group.add(fruit, stem);
  } else if (kind === 'ornament') {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0xd9162a, roughness: 0.12, metalness: 0.85 })
    );
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.022, 10), MATS.goldBell);
    cap.position.y = 0.072;
    group.add(ball, cap);
  } else if (kind === 'candlestick') {
    // Массивный золотой канделябр с 3 свечами
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.095, 0.04, 14), MATS.goldBell);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.28, 12), MATS.goldBell);
    stem.position.y = 0.15;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 10), MATS.goldBell);
    cross.rotation.z = Math.PI / 2;
    cross.position.y = 0.26;
    group.add(base, stem, cross);

    const candleMat = new THREE.MeshStandardMaterial({ color: 0xf5eedc, roughness: 0.5 });
    for (const cx of [-0.09, 0, 0.09]) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8), candleMat);
      candle.position.set(cx, cx === 0 ? 0.34 : 0.31, 0);
      group.add(candle);
    }
  } else if (kind === 'crowbar') {
    // Стальной лом с загнутым гвоздодёром
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.64, 10), MATS.rustIron);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, 0.035), MATS.rustIron);
    hook.position.set(0.025, 0.33, 0);
    hook.rotation.z = -0.65;
    group.add(shaft, hook);
  } else if (kind === 'pliers') {
    // Кусачки с красными ручками и стальными губками
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xb51919, roughness: 0.7 });
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.024), handleMat);
    h1.position.set(-0.018, -0.05, 0);
    h1.rotation.z = 0.12;
    const h2 = h1.clone();
    h2.position.x = 0.018;
    h2.rotation.z = -0.12;
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 8), MATS.rustIron);
    jaw.position.y = 0.06;
    group.add(h1, h2, jaw);
  } else if (kind === 'iceKey') {
    // Полупрозрачный ледяной куб со светящимся золотым ключом внутри
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0x88ddff,
      transparent: true,
      opacity: 0.65,
      roughness: 0.08
    });
    const iceBlock = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.19), iceMat);
    const keyCore = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.009, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 0.8 })
    );
    const keyBit = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.065, 0.012), MATS.goldBell);
    keyBit.position.y = -0.045;
    group.add(iceBlock, keyCore, keyBit);
    group.userData.iceBlock = iceBlock;
  } else if (kind === 'chair') {
    // Детализированный деревянный стул со спинкой и 4 ножками
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.46), MATS.woodDark);
    seat.position.y = 0.02;
    group.add(seat);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.44, 8), MATS.woodDark);
      leg.position.set(lx, -0.21, lz);
      group.add(leg);
    }
    const backPostL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.04), MATS.woodDark);
    backPostL.position.set(-0.19, 0.26, -0.2);
    const backPostR = backPostL.clone();
    backPostR.position.x = 0.19;
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.035), MATS.woodDark);
    backBar.position.set(0, 0.42, -0.2);
    group.add(backPostL, backPostR, backBar);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), MATS.redBow);
    group.add(box);
  }

  group.position.copy(pos);
  group.traverse((c) => {
    if (c.isMesh) c.castShadow = true;
  });
  group.userData = {
    ...group.userData,
    kind,
    mass,
    heavy,
    velocity: new THREE.Vector3(),
    grabbedBy: null,
    isMelted: false,
    thrownBySanta: false
  };
  scene.add(group);
  STATE.grabbables.push(group);
  return group;
}
// ================= МОДЕЛЬ ЗЛОГО ДЕДА МОРОЗА (ЭКШН-ХОРРОР) =================
export const santa = {
  root: new THREE.Group(),
  torso: new THREE.Group(),
  headGroup: new THREE.Group(),
  jaw: null,
  leftArm: new THREE.Group(),
  rightArm: new THREE.Group(),
  leftLeg: new THREE.Group(),
  rightLeg: new THREE.Group(),
  state: 'patrol',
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
  const furMat = new THREE.MeshStandardMaterial({ color: 0xebe7e0, roughness: 0.95 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb36452, roughness: 0.62 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x99ffaa });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xd9c79c, roughness: 0.32 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.68 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.38 });

  // Ноги в тяжёлых сапогах с меховой опушкой
  const makeLeg = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.85, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.52, 12), MATS.santaCoat);
    thigh.position.y = -0.24;
    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), furMat);
    bootCuff.position.y = -0.5;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.36, 12), bootMat);
    boot.position.y = -0.68;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.32), bootMat);
    foot.position.set(0, -0.81, 0.07);
    g.add(thigh, bootCuff, boot, foot);
    return g;
  };
  santa.leftLeg = makeLeg(-0.21);
  santa.rightLeg = makeLeg(0.21);
  santa.root.add(santa.leftLeg, santa.rightLeg);

  // Массивный торс в рваном тулупе с кожаным ремнём и золотой пряжкой
  santa.torso.position.set(0, 0.85, 0);
  const coatBody = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.41, 0.98, 16), MATS.santaCoat);
  coatBody.position.y = 0.48;
  coatBody.castShadow = true;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.075, 10, 18), furMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.94;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.13, 16), bootMat);
  belt.position.y = 0.36;

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.05), MATS.goldBell);
  buckle.position.set(0, 0.36, 0.34);

  const furStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.94, 0.09), furMat);
  furStrip.position.set(0, 0.48, 0.33);
  santa.torso.add(coatBody, collar, belt, buckle, furStrip);

  // Скульптурная голова с носом, бровями, очками и зубастой пастью
  santa.headGroup.position.set(0, 1.08, 0.05);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 20), skinMat);
  skull.scale.set(0.92, 1.14, 0.98);
  santa.headGroup.add(skull);

  // Крупный нос и нахмуренные белые брови
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), skinMat);
  nose.scale.set(0.9, 1.15, 1.25);
  nose.position.set(0, 0.005, 0.215);
  santa.headGroup.add(nose);

  for (const bx of [-0.07, 0.07]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.03), furMat);
    brow.position.set(bx, 0.078, 0.195);
    brow.rotation.z = bx < 0 ? -0.35 : 0.35;
    santa.headGroup.add(brow);
  }

  // Светящиеся глаза в тёмных глазницах + круглые очки со стеклом
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.9, roughness: 0.2 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.38, roughness: 0.05 });

  for (const ex of [-0.068, 0.068]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
    eye.position.set(ex, 0.042, 0.188);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.005, 8, 18), glassFrameMat);
    rim.position.set(ex, 0.04, 0.212);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), lensMat);
    lens.position.set(ex, 0.04, 0.211);
    santa.headGroup.add(eye, rim, lens);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.006, 0.006), glassFrameMat);
  bridge.position.set(0, 0.042, 0.214);
  santa.headGroup.add(bridge);

  // Пышные усы и верхние острые зубы
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.05), furMat);
  mustache.position.set(0, -0.028, 0.205);
  santa.headGroup.add(mustache);

  for (let t = -4; t <= 4; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.036, 5), toothMat);
    tooth.rotation.x = Math.PI;
    tooth.position.set(t * 0.018, -0.052, 0.195);
    santa.headGroup.add(tooth);
  }

  // Нижняя челюсть с зубами и длинной бородой
  santa.jaw = new THREE.Group();
  santa.jaw.position.set(0, -0.065, 0.05);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), skinMat);
  chin.position.set(0, -0.02, 0.1);
  santa.jaw.add(chin);

  for (let t = -4; t <= 4; t++) {
    const bTooth = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.034, 5), toothMat);
    bTooth.position.set(t * 0.017, 0.015, 0.145);
    santa.jaw.add(bTooth);
  }

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.48, 14), furMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.23, 0.11);
  santa.jaw.add(beard);
  santa.headGroup.add(santa.jaw);

  // Колпак с меховой опушкой и помпоном
  const hatBase = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.048, 10, 18), furMat);
  hatBase.rotation.x = Math.PI / 2;
  hatBase.position.y = 0.145;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.205, 0.5, 14), MATS.santaCoat);
  hatCone.position.set(-0.05, 0.35, -0.04);
  hatCone.rotation.z = 0.28;
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), furMat);
  pompom.position.set(-0.18, 0.56, -0.06);
  santa.headGroup.add(hatBase, hatCone, pompom);
  santa.torso.add(santa.headGroup);

  // Руки в белых перчатках
  const makeArm = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.88, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.66, 12), MATS.santaCoat);
    sleeve.position.y = -0.3;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.085, 12), furMat);
    cuff.position.y = -0.62;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), gloveMat);
    hand.scale.set(0.9, 1.15, 0.8);
    hand.position.y = -0.73;
    g.add(sleeve, cuff, hand);
    return g;
  };
  santa.leftArm = makeArm(-0.37);
  santa.rightArm = makeArm(0.37);
  santa.torso.add(santa.leftArm, santa.rightArm);

  santa.root.add(santa.torso);
  santa.root.position.set(2.8, 0, -2.5);
  scene.add(santa.root);
}
function santaGrabNearestObject() {
  if (santa.heldItem) return;
  let best = null;
  let bestDist = 3.2;
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null) continue;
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

  // 1. Улёт Деда Мороза за территорию к Настоящему Деду Морозу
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

  // 2. Конвульсивные подёргивания головой и анимация челюсти
  santa.twitchTimer -= dt;
  if (santa.twitchTimer <= 0) {
    santa.twitchTimer = 0.35 + Math.random() * 1.6;
    santa.twitchAngle.set(
      (Math.random() - 0.5) * 0.38,
      (Math.random() - 0.5) * 0.68,
      (Math.random() - 0.5) * 0.58
    );
  }
  santa.headGroup.rotation.x = THREE.MathUtils.lerp(santa.headGroup.rotation.x, santa.twitchAngle.x, dt * 15);
  santa.headGroup.rotation.y = THREE.MathUtils.lerp(santa.headGroup.rotation.y, santa.twitchAngle.y, dt * 15);
  santa.headGroup.rotation.z = THREE.MathUtils.lerp(santa.headGroup.rotation.z, santa.twitchAngle.z, dt * 15);

  const targetJaw = santa.speakMouthOpen > 0 ? Math.abs(Math.sin(santa.animTime * 18)) * 0.44 : 0.06;
  santa.jaw.rotation.x = THREE.MathUtils.lerp(santa.jaw.rotation.x, targetJaw, dt * 20);
  if (santa.speakMouthOpen > 0) santa.speakMouthOpen -= dt;

  // 3. Зрение, слух и скримеры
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

  // 4. Движение, замах и удары предметами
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
// ================= ДЕТАЛИЗИРОВАННЫЕ 3D-РУКИ ИГРОКА И ФИЗИКА =================
export const controllers = [];
export const handMeshes = [];
const heldByHand = [null, null];
const prevHandPos = [new THREE.Vector3(), new THREE.Vector3()];
const handVelocity = [new THREE.Vector3(), new THREE.Vector3()];

function createRealisticHand(isLeft) {
  const handGroup = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a88f, roughness: 0.62 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x203047, roughness: 0.85 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x111822, roughness: 0.9 });

  // Ладонь и рукав зимней куртки с вязаной манжетой
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.032, 0.095), skinMat);
  palm.position.set(0, 0, -0.02);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.041, 0.04, 12), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0, 0.045);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.18, 12), sleeveMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, 0, 0.15);
  handGroup.add(palm, cuff, sleeve);

  // 4 пальца + большой палец (сгибаются при хвате!)
  const fingers = new THREE.Group();
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.016, 0.056), skinMat);
    finger.position.set(-0.028 + f * 0.019, -0.005, -0.086);
    fingers.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.046), skinMat);
  thumb.position.set(isLeft ? 0.046 : -0.046, -0.01, -0.03);
  thumb.rotation.y = isLeft ? -0.5 : 0.5;
  fingers.add(thumb);

  handGroup.add(fingers);
  handGroup.userData = { fingers };
  return handGroup;
}

export function setupControllers() {
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    playerRig.add(ctrl);

    const hand = createRealisticHand(i === 0);
    ctrl.add(hand);
    handMeshes.push(hand);

    if (i === 0) {
      // 3D-фонарик с отражателем и стеклом в левой руке + умные часы на запястье
      const torchBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.018, 0.15, 14),
        new THREE.MeshStandardMaterial({ color: 0x181818, metalness: 0.85, roughness: 0.25 })
      );
      torchBody.rotation.x = Math.PI / 2;
      torchBody.position.set(0, -0.026, -0.04);

      const torchLens = new THREE.Mesh(
        new THREE.CircleGeometry(0.02, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff8dc })
      );
      torchLens.rotation.y = Math.PI;
      torchLens.position.set(0, -0.026, -0.116);
      ctrl.add(torchBody, torchLens);

      ctrl.add(flashLight);
      wristWatch.position.set(0, 0.035, 0.068);
      wristWatch.rotation.x = -0.55;
      ctrl.add(wristWatch);
    }

    ctrl.addEventListener('selectstart', () => {
      hand.userData.fingers.rotation.x = -0.88;
      tryGrabItem(i);
    });
    ctrl.addEventListener('selectend', () => {
      hand.userData.fingers.rotation.x = 0;
      releaseItem(i);
    });
    ctrl.addEventListener('squeezestart', () => {
      hand.userData.fingers.rotation.x = -0.88;
      tryGrabItem(i);
    });
    ctrl.addEventListener('squeezeend', () => {
      hand.userData.fingers.rotation.x = 0;
      releaseItem(i);
    });

    controllers.push(ctrl);
  }
}

function tryGrabItem(handIndex) {
  if (heldByHand[handIndex]) return;
  const handPos = new THREE.Vector3();
  controllers[handIndex].getWorldPosition(handPos);

  let closest = null;
  let minDist = 0.36;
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

      // Удар тяжёлым предметом по замку клетки
      if (STATE.inCage && !STATE.cageBroken) {
        const lockWorld = new THREE.Vector3(-2.75, 1.0, -3.0);
        if (item.position.distanceTo(lockWorld) < 0.48 && item.userData.heavy) {
          STATE.cageBroken = true;
          STATE.inCage = false;
          cageDoorGroup.rotation.y = -1.6;
          emitNoise(lockWorld, 0.95, 'hit');
        }
      }

      // Поедание мандарина
      if (item.userData.kind === 'mandarin' && item.position.distanceTo(headPos) < 0.25) {
        item.visible = false;
        heldByHand[i] = null;
        STATE.hunger = Math.min(100, STATE.hunger + 35);
        STATE.energy = Math.min(100, STATE.energy + 15);
        playProceduralSound('generic', 0.4);
      }

      // Растопка ледяного ключа у камина
      if (item.userData.kind === 'iceKey' && !item.userData.isMelted) {
        if (item.position.distanceTo(new THREE.Vector3(4.5, 0.4, -4.2)) < 0.88) {
          item.userData.isMelted = true;
          STATE.iceKeyMelted = true;
          if (item.userData.iceBlock) item.userData.iceBlock.visible = false;
          playProceduralSound('bell', 0.6);
        }
      }

      // Применение инструментов на воротах выхода
      if (item.position.distanceTo(new THREE.Vector3(0, 1.2, 10.8)) < 1.15) {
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

  // Перемещение стиком + бег взмахами рук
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

  // Проверка бубенцов на арке
  if (!STATE.isCrouching) {
    for (const bell of STATE.bells) {
      if (bell.position.distanceTo(headPos) < 0.65) {
        emitNoise(bell.position, 0.95, 'bell');
      }
    }
  }

  // Гравитация и столкновения свободных предметов
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null) continue;

    if (STATE.inCage && !STATE.cageBroken) {
      const lockWorld = new THREE.Vector3(-2.75, 1.0, -3.0);
      if (item.position.distanceTo(lockWorld) < 0.48 && (item.userData.heavy || item.userData.velocity.length() > 1.5)) {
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
  utter.pitch = 0.34;
  utter.rate = 0.85;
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
let heartbeatTimer = 0;

buildWorld();
buildEvilSanta();
setupControllers();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  // Живое мерцание камина и гирлянд
  fireplaceLight.intensity = 2.1 + Math.sin(performance.now() * 0.015) * 0.48;
  treeLight.intensity = 1.6 + Math.cos(performance.now() * 0.01) * 0.28;

  // Анимация падающего снега за окнами и во дворе
  if (snowParticles) {
    const posArr = snowParticles.geometry.attributes.position.array;
    for (let i = 1; i < posArr.length; i += 3) {
      posArr[i] -= dt * 1.25;
      if (posArr[i] < 0) posArr[i] = 8.5;
    }
    snowParticles.geometry.attributes.position.needsUpdate = true;
  }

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

    // Звук сердцебиения и вибрация контроллеров при сильном страхе
    if (STATE.fear > 55) {
      heartbeatTimer -= dt;
      if (heartbeatTimer <= 0) {
        heartbeatTimer = Math.max(0.32, 1.1 - (STATE.fear / 120));
        playProceduralSound('heartbeat', STATE.fear / 100);
        const session = renderer.xr.getSession();
        if (session) {
          for (const src of session.inputSources) {
            if (src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]) {
              src.gamepad.hapticActuators[0].pulse(0.65, 65);
            }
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
