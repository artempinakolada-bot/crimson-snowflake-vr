import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

// ================= ГЛОБАЛЬНОЕ СОСТОЯНИЕ ИГРЫ =================
export const STATE = {
  started: false,
  mode: 'intro_cutscene', // 'intro_cutscene' | 'gameplay' | 'carried_to_cage' | 'ending_pack' | 'ending_monster' | 'escaped'
  introTimer: 0,
  inCage: true,
  cageBroken: false,
  captureCount: 0, // На 6-й раз у Деда Мороза сдают нервы!
  energy: 100,
  hunger: 100,
  fear: 15,
  isRunning: false,
  isCrouching: false,
  playerHP: 100,
  // Прогресс побега с территории
  gateWireCut: false,
  gatePlanksRemoved: false,
  iceKeyMelted: false,
  gateUnlocked: false,
  // Списки мира и коллизий
  wallsColliders: [],
  doors: [],
  grabbables: [],
  breakables: [],
  bells: [],
  hidingSpots: [],
  // Слух маньяка
  lastNoisePos: null,
  lastNoiseLevel: 0,
  lastNoiseTime: 0,
  // Долгий уход Деда Мороза за детьми (до 20 минут = 1200 сек)
  santaAway: false,
  santaAwayTimer: 0
};

// ================= СЦЕНА И РЕНДЕР (META QUEST 3S) =================
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060912);
scene.fog = new THREE.FogExp2(0x080c16, 0.032); // Умеренный туман, чтобы комнаты хорошо просматривались

export const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 85);
export const playerRig = new THREE.Group();
playerRig.position.set(0, 1.4, 9.2); // Старт камеры для предыстории от 3-го лица
playerRig.add(camera);
scene.add(playerRig);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const vrButton = VRButton.createButton(renderer);
document.getElementById('vr-btn-container').appendChild(vrButton);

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

// ================= АУДИО-ДВИЖОК (МЕТЕЛЬ, СЕРДЦЕ, ХРУСТ, ШАГИ, СКРИМЕРЫ) =================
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
    output[i] *= 2.4;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 300;

  windGainNode = audioCtx.createGain();
  windGainNode.gain.value = 0.04;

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
  } else if (type === 'crunch') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(55, now + 0.22);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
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

// ================= ПРОЦЕДУРНЫЕ PBR-ТЕКСТУРЫ ВЫСОКОЙ ЧЁТКОСТИ =================
function createTexture(kind, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (kind === 'wood') {
    ctx.fillStyle = '#4a2c18';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(20,10,4,0.3)' : 'rgba(110,68,38,0.25)';
      ctx.fillRect(0, (i * 3) % 512, 512, 2);
    }
    for (let p = 0; p < 512; p += 64) {
      ctx.fillStyle = 'rgba(12,6,2,0.55)';
      ctx.fillRect(p, 0, 3, 512);
    }
  } else if (kind === 'wallpaper') {
    ctx.fillStyle = '#52483a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(30,24,18,0.32)';
    for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 4, 512);
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (kind === 'brick') {
    ctx.fillStyle = '#5c2218';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#2b2220';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(0, y, 512, 4);
      const off = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = off; x < 512; x += 64) ctx.fillRect(x, y, 4, 32);
    }
  } else if (kind === 'coat') {
    ctx.fillStyle = '#750c0c';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(165,18,18,0.28)' : 'rgba(18,0,0,0.38)';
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
    ctx.fillStyle = '#d4e0f0';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(130,150,180,0.35)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (kind === 'rust') {
    ctx.fillStyle = '#2b2523';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 750; i++) {
      ctx.fillStyle = 'rgba(120,48,18,0.38)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 8, 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  return tex;
}

const woodTex = createTexture('wood', 8, 8);
const rustTex = createTexture('rust', 2, 2);
const coatTex = createTexture('coat', 2, 2);
const brickTex = createTexture('brick', 2, 2);

export const MATS = {
  woodFloor: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.015, roughness: 0.52 }),
  woodDark: new THREE.MeshStandardMaterial({ map: createTexture('wood', 2, 2), color: 0x6b4634, roughness: 0.62 }),
  wallpaper: new THREE.MeshStandardMaterial({ map: createTexture('wallpaper', 6, 2), roughness: 0.82 }),
  brick: new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickTex, bumpScale: 0.025, roughness: 0.78 }),
  santaCoat: new THREE.MeshStandardMaterial({ map: coatTex, bumpMap: coatTex, bumpScale: 0.02, roughness: 0.76 }),
    monsterSkin: new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.45, metalness: 0.2 }),
  snow: new THREE.MeshStandardMaterial({ map: createTexture('snow', 14, 14), roughness: 0.9 }),
  rustIron: new THREE.MeshStandardMaterial({ map: rustTex, bumpMap: rustTex, bumpScale: 0.018, roughness: 0.45, metalness: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.3, roughness: 0.08 }),
  goldBell: new THREE.MeshStandardMaterial({ color: 0xffcc44, roughness: 0.22, metalness: 0.88 }),
  redBow: new THREE.MeshStandardMaterial({ color: 0xb30e1c, roughness: 0.55 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x11401b, roughness: 0.85 })
};

// ================= ПОЛНОЦЕННОЕ ОСВЕЩЕНИЕ ДОМА + ЛЮСТРЫ + ФОНАРИК =================
const hemiLight = new THREE.HemisphereLight(0x4a608a, 0x2b1b12, 0.78);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x88aae6, 0.75);
moonLight.position.set(14, 24, 12);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
scene.add(moonLight);

export const fireplaceLight = new THREE.PointLight(0xff6622, 2.8, 12);
fireplaceLight.position.set(4.5, 0.9, -4.4);
scene.add(fireplaceLight);

export const treeLight = new THREE.PointLight(0xffd277, 2.2, 11);
treeLight.position.set(-1.5, 1.8, -4.0);
scene.add(treeLight);

// Полноценный тёплый свет от потолочных люстр в комнатах
export const chandelierLight1 = new THREE.PointLight(0xffe8c2, 2.8, 15);
chandelierLight1.position.set(0.5, 2.95, -2.2);
scene.add(chandelierLight1);

export const chandelierLight2 = new THREE.PointLight(0xffe8c2, 2.4, 13);
chandelierLight2.position.set(0, 2.95, 2.8);
scene.add(chandelierLight2);

export const flashLight = new THREE.SpotLight(0xfff6e0, 4.5, 22, Math.PI / 5.2, 0.42, 1.1);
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

// ================= ПОСТРОЙКА ДОМА, ЛЮСТР, ДВЕРЕЙ И ТВЁРДЫХ КОЛЛИЗИЙ =================
export const cageDoorGroup = new THREE.Group();
export const gateGroup = { wireMesh: null, planksMesh: null, lockMesh: null, leftDoor: null, rightDoor: null };
export let snowParticles = null;
export const elvesGroup = [];

export function addSolidWall(x, y, z, w, h, d, mat = MATS.wallpaper, collide = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);
  if (collide) {
    STATE.wallsColliders.push(
      new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d))
    );
  }
  return mesh;
}

function buildChandelier(x, y, z) {
  const ch = new THREE.Group();
  ch.position.set(x, y, z);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 8), MATS.goldBell);
  rod.position.y = -0.22;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 8, 18), MATS.goldBell);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.45;
  ch.add(rod, ring);

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3cc });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bulbMat);
    bulb.position.set(Math.cos(a) * 0.32, -0.41, Math.sin(a) * 0.32);
    ch.add(bulb);
  }
  scene.add(ch);
}

// Интерактивная деревянная дверь с золотой ручкой и твёрдым коллайдером в закрытом состоянии
function buildInteractiveDoor(hingeX, z, width = 1.15) {
  const doorPivot = new THREE.Group();
  doorPivot.position.set(hingeX, 0, z);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, 2.25, 0.08), MATS.woodDark);
  leaf.position.set(width / 2, 1.125, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;

  const handleFront = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), MATS.goldBell);
  handleFront.position.set(width - 0.14, 1.05, 0.06);
  const handleBack = handleFront.clone();
  handleBack.position.z = -0.06;

  doorPivot.add(leaf, handleFront, handleBack);
  scene.add(doorPivot);

  const collider = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(hingeX + width / 2, 1.125, z),
    new THREE.Vector3(width, 2.25, 0.16)
  );
  STATE.wallsColliders.push(collider);

  const doorObj = {
    pivot: doorPivot,
    isOpen: false,
    targetAngle: 0,
    collider,
    hingeX,
    z,
    width,
    handleWorld: new THREE.Vector3(hingeX + width - 0.14, 1.05, z)
  };
  STATE.doors.push(doorObj);
  return doorObj;
}

export function buildWorld() {
  // Пол с красным праздничным ковром
  addSolidWall(0, -0.05, 0, 12, 0.1, 10, MATS.woodFloor, false);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.015, 3.8), MATS.redBow);
  carpet.position.set(-0.5, 0.008, -2.2);
  carpet.receiveShadow = true;
  scene.add(carpet);

  // Потолок с балками и светящимися люстрами
  addSolidWall(0, 3.4, 0, 12, 0.15, 10, MATS.woodDark, false);
  buildChandelier(0.5, 3.35, -2.2);
  buildChandelier(0, 3.35, 2.8);

  // Заснеженный двор вокруг дома
  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), MATS.snow);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = -0.06;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  // Наружные стены с твёрдыми коллайдерами
  addSolidWall(0, 1.7, -5, 12, 3.4, 0.28);
  addSolidWall(-6, 1.7, 0, 0.28, 3.4, 10);

  // Восточная стена с разбиваемым окном
  addSolidWall(6, 1.7, -3.1, 0.28, 3.4, 3.8);
  addSolidWall(6, 1.7, 3.1, 0.28, 3.4, 3.8);
  addSolidWall(6, 0.45, 0, 0.28, 0.9, 2.4);
  addSolidWall(6, 2.85, 0, 0.28, 1.1, 2.4);
  createBreakableWindow(6, 1.6, 0, 0.06, 1.4, 2.3);

  // Южная стена с входной дверью (x = -0.58..+0.58, z = 5) и вторым окном
  addSolidWall(3.3, 1.7, 5, 5.4, 3.4, 0.28);
  addSolidWall(-1.4, 1.7, 5, 1.6, 3.4, 0.28);
  addSolidWall(-5.2, 1.7, 5, 1.6, 3.4, 0.28);
  addSolidWall(-3.3, 0.45, 5, 2.2, 0.9, 0.28);
  addSolidWall(-3.3, 2.85, 5, 2.2, 1.1, 0.28);
  addSolidWall(0, 2.85, 5, 1.3, 1.1, 0.28);
  createBreakableWindow(-3.3, 1.6, 5, 2.1, 1.4, 0.06);
  buildInteractiveDoor(-0.58, 5, 1.16); // Входная дверь на улицу

  // Внутренняя перегородка с аркой и бубенцами
  addSolidWall(-3.5, 1.7, 0.5, 5.0, 3.4, 0.22);
  addSolidWall(3.5, 1.7, 0.5, 5.0, 3.4, 0.22);
  addSolidWall(0, 2.85, 0.5, 2.0, 1.1, 0.22);
  buildFestiveArchWithBells(0, 0, 0.5);

  buildSnowfall();
  buildStartingCage(-4.2, 0, -3.8);
  buildChristmasTree(-1.5, 0, -4.0);
  buildFireplace(4.5, 0, -4.5);
  buildDiningTable(2.5, 0, -2.2);
  buildHidingCloset(-4.8, 0, 2.8);
  buildElvesCorner(4.6, 0, 3.2);
  buildYardAndExitGate();
}

function buildSnowfall() {
  const count = 900;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 30;
    pos[i * 3 + 1] = Math.random() * 9;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xeef5ff, size: 0.065, transparent: true, opacity: 0.85 });
  snowParticles = new THREE.Points(geo, mat);
  scene.add(snowParticles);
}

function buildStartingCage(cx, cy, cz) {
  const w = 1.6, h = 2.1, d = 1.6;
  // Твёрдые коллайдеры боковых и задней стенок клетки, чтобы ни ты, ни Дед Мороз не проходили сквозь прутья
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx, h / 2, cz - d / 2), new THREE.Vector3(w, h, 0.08)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx - w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx + w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d))
  );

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

  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14), MATS.redBow);
  top.position.set(cx, h + 0.04, cz);
  scene.add(top);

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
  addSolidWall(cx + 0.3, 0.38, cz + 1.25, 0.62, 0.76, 0.62, MATS.woodDark, true);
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

  // Твёрдый коллайдер ствола ёлки
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0.85, 2.4, 0.85))
  );

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 10), MATS.woodDark);
  trunk.position.y = 0.35;
  treeGroup.add(trunk);

  for (let tier = 0; tier < 5; tier++) {
    const rBottom = 1.25 - tier * 0.21;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rBottom, 0.95, 16), MATS.pine);
    cone.position.y = 0.75 + tier * 0.52;
    cone.rotation.y = tier * 0.45;
    cone.castShadow = true;
    treeGroup.add(cone);
  }

  const bulbColors = [0xff2222, 0xffcc00, 0x22ff66, 0x3399ff];
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    const angle = t * Math.PI * 8;
    const radius = 1.15 - t * 0.95;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 8, 8),
      new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] })
    );
    bulb.position.set(Math.cos(angle) * radius, 0.65 + t * 2.35, Math.sin(angle) * radius);
    treeGroup.add(bulb);
  }

  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.8 })
  );
  star.position.y = 3.25;
  treeGroup.add(star);
  scene.add(treeGroup);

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
  addSolidWall(x, 0.725, z, 1.85, 1.45, 0.78, MATS.brick, true);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.55), MATS.brick);
  chimney.position.set(x, 2.4, z - 0.1);
  const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 0.92), MATS.woodDark);
  mantle.position.set(x, 1.48, z + 0.04);
  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.75, 0.4), new THREE.MeshBasicMaterial({ color: 0x090403 }));
  firebox.position.set(x, 0.42, z + 0.22);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 8), new THREE.MeshBasicMaterial({ color: 0xff5500 }));
  flame.position.set(x, 0.36, z + 0.25);
  scene.add(chimney, mantle, firebox, flame);
}

// Уголок с маленькими рождественскими эльфами (для секретной концовки, где Дед Мороз их пожирает!)
function buildElvesCorner(x, y, z) {
  const elfCoat = new THREE.MeshStandardMaterial({ color: 0x197a2d, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.6 });
  for (let e = 0; e < 3; e++) {
    const elf = new THREE.Group();
    elf.position.set(x + (e - 1) * 0.48, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.42, 10), elfCoat);
    body.position.y = 0.21;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), skin);
    head.position.y = 0.5;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 10), elfCoat);
    cap.position.y = 0.66;
    elf.add(body, head, cap);
    scene.add(elf);
    elvesGroup.push(elf);
  }
}
function buildDiningTable(x, y, z) {
  // Твёрдый коллайдер стола, чтобы никто не проходил сквозь него
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 0.42, z), new THREE.Vector3(1.85, 0.84, 1.0))
  );

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 1.05), MATS.woodDark);
  top.position.set(x, 0.78, z);
  top.castShadow = true;
  scene.add(top);

  for (const [lx, lz] of [[-0.82, -0.42], [0.82, -0.42], [-0.82, 0.42], [0.82, 0.42]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.76, 8), MATS.woodDark);
    leg.position.set(x + lx, 0.38, z + lz);
    scene.add(leg);
  }

  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.45, 0.88, z + 0.12), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.28, 0.88, z - 0.14), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.12, 0.88, z + 0.18), 0.2, false);
  spawnGrabbable('iceKey', new THREE.Vector3(x + 0.48, 0.92, z), 1.4, false);
  spawnGrabbable('chair', new THREE.Vector3(x - 1.25, 0.45, z), 4.5, true);
  spawnGrabbable('crowbar', new THREE.Vector3(4.9, 0.45, 2.2), 3.2, true);
  spawnGrabbable('pliers', new THREE.Vector3(-4.5, 0.85, 2.2), 1.1, false);
  // Секретный череп-артефакт в углу, активирующий жуткую концовку мутации Деда Мороза
  spawnGrabbable('darkRelic', new THREE.Vector3(-5.2, 0.2, -1.2), 1.5, false);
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
  addSolidWall(-6.5, 1.5, 11, 9.0, 3.0, 0.3, MATS.woodDark, true);
  addSolidWall(6.5, 1.5, 11, 9.0, 3.0, 0.3, MATS.woodDark, true);
  addSolidWall(-11, 1.5, 3, 0.3, 3.0, 16, MATS.woodDark, true);
  addSolidWall(11, 1.5, 3, 0.3, 3.0, 16, MATS.woodDark, true);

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
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.64, 10), MATS.rustIron);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, 0.035), MATS.rustIron);
    hook.position.set(0.025, 0.33, 0);
    hook.rotation.z = -0.65;
    group.add(shaft, hook);
  } else if (kind === 'pliers') {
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
    const iceMat = new THREE.MeshPhysicalMaterial({ color: 0x88ddff, transparent: true, opacity: 0.65, roughness: 0.08 });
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
  } else if (kind === 'darkRelic') {
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.11, 1),
      new THREE.MeshStandardMaterial({ color: 0x110008, emissive: 0x880022, emissiveIntensity: 1.5 })
    );
    group.add(orb);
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
// ================= МОДЕЛЬ ЗЛОГО ДЕДА МОРОЗА С ЖИВЫМИ ГЛАЗАМИ И МОРГАНИЕМ =================
export const santa = {
  root: new THREE.Group(),
  torso: new THREE.Group(),
  headGroup: new THREE.Group(),
  jaw: null,
  eyeL: null,
  eyeR: null,
  eyelidL: null,
  eyelidR: null,
  browL: null,
  browR: null,
  coatMesh: null,
  leftArm: new THREE.Group(),
  rightArm: new THREE.Group(),
  leftLeg: new THREE.Group(),
  rightLeg: new THREE.Group(),
  state: 'patrol', // 'patrol' | 'stalk_corner' | 'chase' | 'windup_throw' | 'swing_hit' | 'fly_away' | 'monster_ending'
  heldItem: null,
  animTime: 0,
  blinkTimer: 2.5,
  eyeLookTimer: 1.2,
  eyeLookTarget: new THREE.Vector2(0, 0),
  twitchTimer: 0,
  twitchAngle: new THREE.Vector3(),
  speakMouthOpen: 0,
  // Маршрут караульного вокруг клетки и строго через центральную арку (x=0, z=0.5) и входную дверь (x=0, z=5)
  waypoints: [
    new THREE.Vector3(-2.4, 0, -2.5), // Около клетки
    new THREE.Vector3(2.8, 0, -2.5),  // У камина и стола
    new THREE.Vector3(0.0, 0, -1.0),  // Перед аркой
    new THREE.Vector3(0.0, 0, 2.5),   // Прихожая
    new THREE.Vector3(-2.8, 0, 2.8),  // У шкафа
    new THREE.Vector3(2.8, 0, 2.8),   // У лома
    new THREE.Vector3(0.0, 0, 2.5),   // Возврат к арке
    new THREE.Vector3(0.0, 0, -1.0)
  ],
  wpIndex: 0,
  flightCycleTimer: 85,
  scareCooldown: 12,
  attackCooldown: 0,
  monsterStage: 0,
  monsterTimer: 0
};

export function buildEvilSanta() {
  const furMat = new THREE.MeshStandardMaterial({ color: 0xebe7e0, roughness: 0.95 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb36452, roughness: 0.62 });
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xe8f5d8 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xd9c79c, roughness: 0.32 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.68 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.38 });

  // Ноги с сапогами и мехом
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
    g.userData = { thigh, boot };
    return g;
  };
  santa.leftLeg = makeLeg(-0.21);
  santa.rightLeg = makeLeg(0.21);
  santa.root.add(santa.leftLeg, santa.rightLeg);

  // Торс в рваном тулупе
  santa.torso.position.set(0, 0.85, 0);
  santa.coatMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.41, 0.98, 16), MATS.santaCoat);
  santa.coatMesh.position.y = 0.48;
  santa.coatMesh.castShadow = true;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.075, 10, 18), furMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.94;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.13, 16), bootMat);
  belt.position.y = 0.36;

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.05), MATS.goldBell);
  buckle.position.set(0, 0.36, 0.34);

  const furStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.94, 0.09), furMat);
  furStrip.position.set(0, 0.48, 0.33);
  santa.torso.add(santa.coatMesh, collar, belt, buckle, furStrip);

  // Скульптурная голова с подвижными глазами, моргающими веками и бровями
  santa.headGroup.position.set(0, 1.08, 0.05);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 20), skinMat);
  skull.scale.set(0.92, 1.14, 0.98);
  santa.headGroup.add(skull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), skinMat);
  nose.scale.set(0.9, 1.15, 1.25);
  nose.position.set(0, 0.005, 0.215);
  santa.headGroup.add(nose);

  // Брови
  santa.browL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.026, 0.032), furMat);
  santa.browL.position.set(-0.07, 0.08, 0.195);
  santa.browL.rotation.z = -0.35;
  santa.browR = santa.browL.clone();
  santa.browR.position.x = 0.07;
  santa.browR.rotation.z = 0.35;
  santa.headGroup.add(santa.browL, santa.browR);

  // Глаза с бегающими зрачками и моргающими веками + круглые очки
  const makeEye = (ex) => {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(ex, 0.042, 0.184);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 12), scleraMat);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), pupilMat);
    pupil.position.z = 0.022;
    eyePivot.add(eyeball, pupil);

    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.029, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      skinMat
    );
    eyelid.position.set(ex, 0.042, 0.184);
    eyelid.rotation.x = -Math.PI / 2;
    santa.headGroup.add(eyePivot, eyelid);
    return { eyePivot, eyelid };
  };

  const leftEyeObj = makeEye(-0.068);
  const rightEyeObj = makeEye(0.068);
  santa.eyeL = leftEyeObj.eyePivot;
  santa.eyelidL = leftEyeObj.eyelid;
  santa.eyeR = rightEyeObj.eyePivot;
  santa.eyelidR = rightEyeObj.eyelid;

  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.9, roughness: 0.2 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.35, roughness: 0.05 });
  for (const ex of [-0.068, 0.068]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.005, 8, 18), glassFrameMat);
    rim.position.set(ex, 0.04, 0.214);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), lensMat);
    lens.position.set(ex, 0.04, 0.213);
    santa.headGroup.add(rim, lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.006, 0.006), glassFrameMat);
  bridge.position.set(0, 0.042, 0.216);
  santa.headGroup.add(bridge);

  // Усы, верхние зубы, нижняя челюсть и борода
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.05), furMat);
  mustache.position.set(0, -0.028, 0.205);
  santa.headGroup.add(mustache);

  for (let t = -4; t <= 4; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.036, 5), toothMat);
    tooth.rotation.x = Math.PI;
    tooth.position.set(t * 0.018, -0.052, 0.195);
    santa.headGroup.add(tooth);
  }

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

  // Колпак с помпоном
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

  // Руки в белых перчатках + скрытые когти для мутации в конце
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

    const claws = new THREE.Group();
    claws.position.y = -0.78;
    claws.visible = false;
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.22, 6), MATS.monsterSkin);
      claw.rotation.x = Math.PI;
      claw.position.set(c * 0.032, -0.1, 0);
      claws.add(claw);
    }

    g.add(sleeve, cuff, hand, claws);
    g.userData = { sleeve, hand, claws };
    return g;
  };
  santa.leftArm = makeArm(-0.37);
  santa.rightArm = makeArm(0.37);
  santa.torso.add(santa.leftArm, santa.rightArm);

  santa.root.add(santa.torso);
  santa.root.position.set(0, 0, 7.8); // Старт на улице для предыстории от 3-го лица
  scene.add(santa.root);
}
// Проверка твёрдых стен для Деда Мороза (чтобы никогда не проходил сквозь стены)
function santaCanStepTo(nextPos) {
  const sBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(nextPos.x, 1.0, nextPos.z),
    new THREE.Vector3(0.55, 1.8, 0.55)
  );
  // Разбитые окна не пропускают Деда Мороза (он слишком крупный), только дверные проёмы!
  for (const wBox of STATE.wallsColliders) {
    if (wBox.intersectsBox(sBox)) return false;
  }
  return true;
}

// Умный маршрут через центральную арку (x=0, z=0.5), чтобы не упираться в перегородку
function getSafeNextWaypoint(currentPos, finalTarget) {
  const sameSideOfPartition = (currentPos.z < 0.5 && finalTarget.z < 0.5) ||
                                (currentPos.z >= 0.5 && finalTarget.z >= 0.5);
  if (!sameSideOfPartition) {
    return new THREE.Vector3(0, 0, currentPos.z < 0.5 ? 0.8 : 0.2);
  }
  return finalTarget;
}

function santaGrabNearestObject() {
  if (santa.heldItem) return;
  let best = null;
  let bestDist = 3.0;
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null || item.userData.kind === 'darkRelic') continue;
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

// Анимация взгляда в разные стороны и моргания век
function updateSantaEyesAndBlink(dt, playerPos, canSeePlayer) {
  santa.blinkTimer -= dt;
  if (santa.blinkTimer <= 0) {
    santa.blinkTimer = 2.2 + Math.random() * 3.0;
  }
  const isBlinking = santa.blinkTimer < 0.14;
  const lidAngle = isBlinking ? 0.1 : -Math.PI / 2;
  santa.eyelidL.rotation.x = THREE.MathUtils.lerp(santa.eyelidL.rotation.x, lidAngle, dt * 35);
  santa.eyelidR.rotation.x = THREE.MathUtils.lerp(santa.eyelidR.rotation.x, lidAngle, dt * 35);

  if (canSeePlayer) {
    // Пристально смотрит прямо на игрока
    santa.eyeL.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
    santa.eyeR.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
  } else {
    // Подозрительно бегает глазами по сторонам
    santa.eyeLookTimer -= dt;
    if (santa.eyeLookTimer <= 0) {
      santa.eyeLookTimer = 0.7 + Math.random() * 1.4;
      santa.eyeLookTarget.set((Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.25);
    }
    santa.eyeL.rotation.y = THREE.MathUtils.lerp(santa.eyeL.rotation.y, santa.eyeLookTarget.x, dt * 12);
    santa.eyeL.rotation.x = THREE.MathUtils.lerp(santa.eyeL.rotation.x, santa.eyeLookTarget.y, dt * 12);
    santa.eyeR.rotation.copy(santa.eyeL.rotation);
  }
}

export function updateEvilSanta(dt, playerPos, isPlayerHidden, speakFn) {
  santa.animTime += dt;
  updateSantaEyesAndBlink(dt, playerPos, santa.state === 'chase');

  // === ПРЕДЫСТОРИЯ ОТ 3-ГО ЛИЦА (ЗАНОСИТ ТЕБЯ В ДОМ И ЗАПИРАЕТ В КЛЕТКЕ) ===
  if (STATE.mode === 'intro_cutscene') {
    STATE.introTimer += dt;
    // Дед Мороз заносит тебя через входную дверь к клетке
    const t = Math.min(1, STATE.introTimer / 7.5);
    santa.root.position.lerpVectors(new THREE.Vector3(0, 0, 6.2), new THREE.Vector3(-3.3, 0, -2.5), t);
    santa.root.lookAt(-4.2, 0, -3.8);

    // Камера летит со стороны от 3-го лица
    playerRig.position.set(
      THREE.MathUtils.lerp(1.8, -1.6, t),
      1.65,
      THREE.MathUtils.lerp(7.5, -1.4, t)
    );
    camera.lookAt(santa.root.position.x, 1.35, santa.root.position.z);

    const stride = santa.animTime * 6.5;
    santa.leftLeg.rotation.x = Math.sin(stride) * 0.5;
    santa.rightLeg.rotation.x = -Math.sin(stride) * 0.5;
    santa.rightArm.rotation.x = -2.1; // Держит мешок с игроком на плече

    if (STATE.introTimer > 1.0 && STATE.introTimer < 1.3) {
      speakFn('Тише-тише, не брыкайся... скоро ты станешь самым дорогим подарком под ёлочкой!');
    }
    if (STATE.introTimer >= 7.8) {
      // Перемещаем игрока внутрь клетки и начинаем геймплей!
      playerRig.position.set(-4.2, 0, -3.8);
      STATE.mode = 'gameplay';
      STATE.inCage = true;
      STATE.cageBroken = false;
      cageDoorGroup.rotation.y = 0;
      santa.rightArm.rotation.x = 0;
      santa.root.position.set(-2.4, 0, -2.5);
      speakFn('Посиди в клеточке, я буду рядом караулить... О-хо-хо!');
    }
    return;
  }

  // === АНИМАЦИЯ УНОСА ИГРОКА НА ПЛЕЧЕ ОБРАТНО В КЛЕТКУ (1..5 ПОИМКИ) ===
  if (STATE.mode === 'carried_to_cage') {
    const cageFront = new THREE.Vector3(-3.3, 0, -2.4);
    const stepTarget = getSafeNextWaypoint(santa.root.position, cageFront);
    const dir = new THREE.Vector3().subVectors(stepTarget, santa.root.position).setY(0);

    // Игрок висит у Деда Мороза на правом плече и раскачивается в такт шагам!
    const shoulderPos = new THREE.Vector3(0.38, 1.48, -0.15);
    santa.root.localToWorld(shoulderPos);
    playerRig.position.set(shoulderPos.x, shoulderPos.y - 1.35 + Math.sin(santa.animTime * 9) * 0.06, shoulderPos.z);

    santa.rightArm.rotation.x = -2.3;
    santa.torso.rotation.x = 0.25;

    if (dir.length() > 0.35) {
      dir.normalize();
      santa.root.position.addScaledVector(dir, 2.3 * dt);
      santa.root.rotation.y = Math.atan2(dir.x, dir.z);
      const stride = santa.animTime * 8;
      santa.leftLeg.rotation.x = Math.sin(stride) * 0.55;
      santa.rightLeg.rotation.x = -Math.sin(stride) * 0.55;
    } else {
      // Бросает обратно в клетку и захлопывает дверцу
      playerRig.position.set(-4.2, 0, -3.8);
      STATE.inCage = true;
      STATE.cageBroken = false;
      cageDoorGroup.rotation.y = 0;
      santa.rightArm.rotation.x = 0;
      STATE.mode = 'gameplay';
      santa.state = 'patrol';
      playProceduralSound('hit', 0.9);
      speakFn('Попался! Осталось совсем немного терпения... в следующий раз я не буду таким добрым!');
    }
    return;
  }

  // === СЕКРЕТНАЯ ЖУТКАЯ КОНЦОВКА: ПОЕДАЕТ ЭЛЬФОВ, ЧЕРНЕЕТ, УДЛИНЯЕТСЯ И УХОДИТ В ЛЕС ===
  if (STATE.mode === 'ending_monster') {
    santa.monsterTimer += dt;
    // Подходит к эльфам (4.6, 0, 3.2), хватает и пожирает с хрустом
    if (santa.monsterStage === 0) {
      const elfTarget = new THREE.Vector3(4.2, 0, 2.8);
      const d = new THREE.Vector3().subVectors(elfTarget, santa.root.position).setY(0);
      if (d.length() > 0.4) {
        d.normalize();
        santa.root.position.addScaledVector(d, 2.2 * dt);
        santa.root.rotation.y = Math.atan2(d.x, d.z);
      } else {
        santa.monsterStage = 1;
        santa.monsterTimer = 0;
        speakFn('М-м-м... вкусные маленькие помощники... пора сбросить эту тесную шкуру!');
      }
    } else if (santa.monsterStage === 1) {
      // Пожирает эльфов, чернеет и вытягивается до чудовищных пропорций!
      santa.jaw.rotation.x = Math.abs(Math.sin(santa.animTime * 22)) * 0.65;
      if (Math.random() < dt * 3) playProceduralSound('crunch', 1.0);
      elvesGroup.forEach((elf, idx) => {
        if (santa.monsterTimer > idx * 1.1) elf.visible = false;
      });

      const grow = Math.min(1, santa.monsterTimer / 4.5);
      santa.coatMesh.material = MATS.monsterSkin;
      santa.root.scale.set(1 + grow * 0.25, 1 + grow * 0.85, 1 + grow * 0.25);
      // Руки и ноги становятся непропорционально длинными и когтистыми!
      santa.leftArm.scale.set(0.85, 1 + grow * 1.35, 0.85);
      santa.rightArm.scale.set(0.85, 1 + grow * 1.35, 0.85);
      santa.leftLeg.scale.set(0.85, 1 + grow * 0.9, 0.85);
      santa.rightLeg.scale.set(0.85, 1 + grow * 0.9, 0.85);
      santa.leftArm.userData.claws.visible = true;
      santa.rightArm.userData.claws.visible = true;

      if (santa.monsterTimer > 5.0) {
        santa.monsterStage = 2;
      }
    } else if (santa.monsterStage === 2) {
      // Огромный чёрный монстр выходит за территорию дома, перешагивая забор!
      const exitDir = new THREE.Vector3(0, 0, 1);
      santa.root.position.addScaledVector(exitDir, 3.2 * dt);
      santa.root.rotation.y = 0;
      const stride = santa.animTime * 5;
      santa.leftLeg.rotation.x = Math.sin(stride) * 0.65;
      santa.rightLeg.rotation.x = -Math.sin(stride) * 0.65;
      santa.leftArm.rotation.x = -Math.sin(stride) * 0.85;
      santa.rightArm.rotation.x = Math.sin(stride) * 0.85;
    }
    return;
  }

  if (STATE.mode !== 'gameplay') return;

  if (santa.attackCooldown > 0) santa.attackCooldown -= dt;
  if (santa.scareCooldown > 0) santa.scareCooldown -= dt;

  // === УХОД ЗА ДЕТЬМИ НА ДОЛГОЕ ВРЕМЯ (ДО 20 МИНУТ = 1200 СЕКУНД) ===
  if (!STATE.santaAway) {
    santa.flightCycleTimer -= dt;
    if (santa.flightCycleTimer <= 0 && santa.state === 'patrol') {
      santa.state = 'fly_away';
      STATE.santaAway = true;
      STATE.santaAwayTimer = 1200; // 20 минут на охоту за другими детьми!
      speakFn('Я улетаю за новыми непослушными детьми... вернусь нескоро, сиди тихо!');
      emitNoise(santa.root.position, 0.9, 'bell');
    }
  } else {
    STATE.santaAwayTimer -= dt;
    santa.root.position.y += dt * 4.5;
    // Если игрок устроит сильный грохот (разобьёт окно), Дед Мороз вернётся раньше!
    const loudAlert = STATE.lastNoiseLevel >= 0.95 && (performance.now() - STATE.lastNoiseTime < 1500);
    if (STATE.santaAwayTimer <= 0 || loudAlert) {
      STATE.santaAway = false;
      santa.flightCycleTimer = 140;
      santa.root.position.set(0, 0, 7.2);
      santa.state = 'patrol';
      emitNoise(santa.root.position, 1.0, 'thud');
      speakFn(loudAlert ? 'Я СЛЫШАЛ ЗВОН СТЕКЛА! Я ВЕРНУЛСЯ!' : 'О-хо-хо! Я привёз новых детей! Пора проверять дом!');
    }
    return;
  }

  // Конвульсивные подёргивания головой и анимация рта
  santa.twitchTimer -= dt;
  if (santa.twitchTimer <= 0) {
    santa.twitchTimer = 0.4 + Math.random() * 1.7;
    santa.twitchAngle.set(
      (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.65,
      (Math.random() - 0.5) * 0.55
    );
  }
  santa.headGroup.rotation.x = THREE.MathUtils.lerp(santa.headGroup.rotation.x, santa.twitchAngle.x, dt * 14);
  santa.headGroup.rotation.y = THREE.MathUtils.lerp(santa.headGroup.rotation.y, santa.twitchAngle.y, dt * 14);
  santa.headGroup.rotation.z = THREE.MathUtils.lerp(santa.headGroup.rotation.z, santa.twitchAngle.z, dt * 14);

  const targetJaw = santa.speakMouthOpen > 0 ? Math.abs(Math.sin(santa.animTime * 18)) * 0.44 : 0.05;
  santa.jaw.rotation.x = THREE.MathUtils.lerp(santa.jaw.rotation.x, targetJaw, dt * 20);
  if (santa.speakMouthOpen > 0) santa.speakMouthOpen -= dt;

  // Зрение, слух и поведение караульного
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

  let moveSpeed = 1.5;
  let rawTarget = santa.waypoints[santa.wpIndex];

  if (santa.state === 'chase') {
    rawTarget = playerPos.clone();
    moveSpeed = 2.3;
    santaGrabNearestObject();

    // Поимка игрока вблизи: до 5 раз несёт в клетку, на 6-й раз сдают нервы — делает подарок!
    if (distToPlayer <= 1.35) {
      STATE.captureCount += 1;
      santa.heldItem = null;
      if (STATE.captureCount >= 6) {
        STATE.mode = 'ending_pack';
        playProceduralSound('scream', 1.0);
        speakFn('ВСЁ! МОЁ ТЕРПЕНИЕ ЛОПНУЛО! ШЕСТОЙ РАЗ! СЕЙЧАС Я ЗАПАКУЮ ТЕБЯ В ПОДАРОЧНУЮ КОРОБКУ!');
      } else {
        STATE.mode = 'carried_to_cage';
        speakFn(`Попался в ${STATE.captureCount}-й раз! Обратно в клетку!`);
      }
      return;
    }

    if (santa.heldItem && distToPlayer > 3.2 && distToPlayer < 7.8 && santa.attackCooldown <= 0) {
      santa.state = 'windup_throw';
      santa.attackCooldown = 1.1;
      santa.speakMouthOpen = 0.9;
      speakFn('Лови подарочек!');
    }
  } else if (santa.state === 'stalk_corner' && STATE.lastNoisePos) {
    rawTarget = STATE.lastNoisePos.clone();
    moveSpeed = 1.85;
    if (santa.root.position.distanceTo(rawTarget) < 1.2) {
      santa.state = 'patrol';
    }
  } else if (santa.state === 'patrol') {
    if (santa.root.position.distanceTo(rawTarget) < 0.9) {
      santa.wpIndex = (santa.wpIndex + 1) % santa.waypoints.length;
    }
  }

  if (santa.state === 'windup_throw') {
    santa.rightArm.rotation.x = THREE.MathUtils.lerp(santa.rightArm.rotation.x, -2.6, dt * 10);
    if (santa.attackCooldown <= 0.25) {
      santaThrowHeldItem(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)));
      santa.state = 'chase';
      santa.attackCooldown = 2.2;
    }
  } else {
    const safeDest = getSafeNextWaypoint(santa.root.position, rawTarget);
    const dir = new THREE.Vector3().subVectors(safeDest, santa.root.position).setY(0);
    if (dir.lengthSq() > 0.01) {
      dir.normalize();
      const nextPos = santa.root.position.clone().addScaledVector(dir, moveSpeed * dt);
      if (santaCanStepTo(nextPos)) {
        santa.root.position.copy(nextPos);
      } else {
        const slideX = santa.root.position.clone().add(new THREE.Vector3(dir.x * moveSpeed * dt, 0, 0));
        const slideZ = santa.root.position.clone().add(new THREE.Vector3(0, 0, dir.z * moveSpeed * dt));
        if (santaCanStepTo(slideX)) santa.root.position.copy(slideX);
        else if (santaCanStepTo(slideZ)) santa.root.position.copy(slideZ);
      }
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
// ================= ДЕТАЛИЗИРОВАННЫЕ 3D-РУКИ, ДВЕРИ И ФИЗИКА ИГРОКА =================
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

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.032, 0.095), skinMat);
  palm.position.set(0, 0, -0.02);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.041, 0.04, 12), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0, 0.045);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.18, 12), sleeveMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, 0, 0.15);
  handGroup.add(palm, cuff, sleeve);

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
      tryInteractOrGrab(i);
    });
    ctrl.addEventListener('selectend', () => {
      hand.userData.fingers.rotation.x = 0;
      releaseItem(i);
    });
    ctrl.addEventListener('squeezestart', () => {
      hand.userData.fingers.rotation.x = -0.88;
      tryInteractOrGrab(i);
    });
    ctrl.addEventListener('squeezeend', () => {
      hand.userData.fingers.rotation.x = 0;
      releaseItem(i);
    });

    controllers.push(ctrl);
  }
}

function tryInteractOrGrab(handIndex) {
  if (heldByHand[handIndex]) return;
  const handPos = new THREE.Vector3();
  controllers[handIndex].getWorldPosition(handPos);

  // 1. Открывание/закрывание дверей за золотую ручку
  for (const door of STATE.doors) {
    if (door.handleWorld.distanceTo(handPos) < 0.45) {
      door.isOpen = !door.isOpen;
      door.targetAngle = door.isOpen ? -1.45 : 0;
      if (door.isOpen) {
        door.collider.makeEmpty();
      } else {
        door.collider.setFromCenterAndSize(
          new THREE.Vector3(door.hingeX + door.width / 2, 1.125, door.z),
          new THREE.Vector3(door.width, 2.25, 0.16)
        );
      }
      emitNoise(door.handleWorld, 0.4, 'generic');
      return;
    }
  }

  // 2. Захват ближайшего предмета
  let closest = null;
  let minDist = 0.38;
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

    // Если игрок подобрал тёмный артефакт — запускается жуткая концовка поедания эльфов!
    if (closest.userData.kind === 'darkRelic' && STATE.mode === 'gameplay') {
      STATE.mode = 'ending_monster';
      STATE.santaAway = false;
      santa.root.position.set(2.2, 0, 1.5);
      playProceduralSound('scream', 1.0);
    }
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
  // Плавный поворот открываемых дверей
  for (const door of STATE.doors) {
    door.pivot.rotation.y = THREE.MathUtils.lerp(door.pivot.rotation.y, door.targetAngle, dt * 7);
  }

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

  if (STATE.mode !== 'gameplay') return;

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
        if (item.position.distanceTo(lockWorld) < 0.5 && item.userData.heavy) {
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
        if (item.position.distanceTo(new THREE.Vector3(4.5, 0.4, -4.2)) < 0.9) {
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

  // Перемещение стиком со скользящими коллизиями (нельзя пройти сквозь стены и мебель!)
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

          const moveVec = new THREE.Vector3()
            .addScaledVector(camDir, -ay * speed * dt)
            .addScaledVector(camRight, ax * speed * dt);

          const tryX = playerRig.position.clone().add(new THREE.Vector3(moveVec.x, 0, 0));
          if (!checkPlayerBlocked(tryX)) playerRig.position.x = tryX.x;

          const tryZ = playerRig.position.clone().add(new THREE.Vector3(0, 0, moveVec.z));
          if (!checkPlayerBlocked(tryZ)) playerRig.position.z = tryZ.z;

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

  // Проверка бубенцов на арке (если не пригнулся — звонят на весь дом!)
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
      if (item.position.distanceTo(lockWorld) < 0.5 && (item.userData.heavy || item.userData.velocity.length() > 1.5)) {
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
    new THREE.Vector3(0.46, 1.8, 0.46)
  );
  for (const win of STATE.breakables) {
    if (win.userData.broken && win.userData.box.intersectsBox(pBox)) {
      return false;
    }
  }
  for (const wBox of STATE.wallsColliders) {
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

// Подарочная коробка вокруг игрока на 6-й раз, когда у Деда Мороза сдают нервы
const giftBoxEnding = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.8, 1.4),
  new THREE.MeshStandardMaterial({ color: 0x8f0814, side: THREE.BackSide })
);
giftBoxEnding.visible = false;
scene.add(giftBoxEnding);

// ================= ГЛАВНЫЙ ИГРОВОЙ ЦИКЛ =================
const clock = new THREE.Clock();
let ambientSpeechTimer = 15;
let heartbeatTimer = 0;

buildWorld();
buildEvilSanta();
setupControllers();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  fireplaceLight.intensity = 2.4 + Math.sin(performance.now() * 0.015) * 0.45;
  treeLight.intensity = 1.9 + Math.cos(performance.now() * 0.01) * 0.25;

  if (snowParticles) {
    const posArr = snowParticles.geometry.attributes.position.array;
    for (let i = 1; i < posArr.length; i += 3) {
      posArr[i] -= dt * 1.25;
      if (posArr[i] < 0) posArr[i] = 8.5;
    }
    snowParticles.geometry.attributes.position.needsUpdate = true;
  }

  if (STATE.started) {
    const pHead = new THREE.Vector3();
    camera.getWorldPosition(pHead);
    let isHidden = false;
    for (const spot of STATE.hidingSpots) {
      if (spot.containsPoint(pHead)) isHidden = true;
    }

    if (STATE.mode === 'gameplay') {
      if (!STATE.isRunning) {
        STATE.energy = Math.min(100, STATE.energy + dt * 6.5);
      }
      STATE.hunger = Math.max(0, STATE.hunger - dt * 0.85);
      if (STATE.hunger <= 5 && Math.random() < dt * 0.5) {
        emitNoise(playerRig.position, 0.65, 'generic');
      }

      const distSanta = santa.root.position.distanceTo(playerRig.position);
      if (!STATE.santaAway && distSanta < 6.0 && !isHidden) {
        STATE.fear = Math.min(100, STATE.fear + dt * 9.0);
      } else {
        STATE.fear = Math.max(10, STATE.fear - dt * 3.0);
      }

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
          STATE.mode = 'escaped';
          speakSanta('НЕТ! Вернись, мой новогодний подарочек!');
        }
      }
    } else if (STATE.mode === 'ending_pack') {
      giftBoxEnding.visible = true;
      giftBoxEnding.position.set(pHead.x, pHead.y, pHead.z);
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
