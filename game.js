import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

// ================= ГЛОБАЛЬНОЕ СОСТОЯНИЕ V3.0 =================
export const STATE = {
  started: false,
  mode: 'intro_cutscene', // 'intro_cutscene' | 'gameplay' | 'carried_to_cage' | 'ending_pack' | 'ending_monster' | 'escaped_help'
  introTimer: 0,
  inCage: true,
  cageBroken: false,
  captureCount: 0,
  energy: 100,
  hunger: 100,
  fear: 15,
  isRunning: false,
  isCrouching: false,
  playerHP: 100,
  // Многоступенчатый сложный побег
  hasBedroomKey: false,
  hasGarageKey: false,
  gateWireCut: false,
  gatePlanksRemoved: false,
  iceKeyMelted: false,
  gateUnlocked: false,
  // Мировые коллекции
  wallsColliders: [],
  doors: [],
  grabbables: [],
  breakables: [],
  bells: [],
  hidingSpots: [],
  npcs: [],
  cars: [],
  // Слух и патруль
  lastNoisePos: null,
  lastNoiseLevel: 0,
  lastNoiseTime: 0,
  santaAway: false,
  santaAwayTimer: 0
};

// ================= СЦЕНА И РЕНДЕР (META QUEST 3S) =================
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040710);
scene.fog = new THREE.FogExp2(0x060914, 0.022);

export const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 130);
export const playerRig = new THREE.Group();
playerRig.position.set(1.8, 1.5, 10.5);
playerRig.add(camera);
scene.add(playerRig);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const vrButton = VRButton.createButton(renderer);
document.getElementById('vr-btn-container').appendChild(vrButton);

function unlockAudioAndStart() {
  STATE.started = true;
  const warn = document.getElementById('warning-screen');
  if (warn) warn.style.display = 'none';
  if (audioCtx.state === 'suspended') audioCtx.resume();
  startWindAmbience();
}

renderer.xr.addEventListener('sessionstart', unlockAudioAndStart);
const acceptBtn = document.getElementById('accept-btn');
if (acceptBtn) acceptBtn.addEventListener('click', unlockAudioAndStart);

// ================= РЕАЛИСТИЧНЫЙ ЗВУК И ЖИВОЙ ФОРМАНТНЫЙ ГОЛОС (РАБОТАЕТ В QUEST 3S!) =================
export const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let pinkNoiseBuf = null;
let windGainNode = null;

function getPinkNoise() {
  if (pinkNoiseBuf) return pinkNoiseBuf;
  const len = audioCtx.sampleRate * 2;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    out[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
  }
  pinkNoiseBuf = buf;
  return buf;
}

function startWindAmbience() {
  if (windGainNode || audioCtx.state === 'suspended') return;
  const src = audioCtx.createBufferSource();
  src.buffer = getPinkNoise();
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 240;
  filter.Q.value = 1.6;
  windGainNode = audioCtx.createGain();
  windGainNode.gain.value = 0.055;
  src.connect(filter);
  filter.connect(windGainNode);
  windGainNode.connect(audioCtx.destination);
  src.start(0);
}

// Формантный синтезатор речи по слогам: каждый персонаж реально говорит своим голосом в Meta Quest!
export function playVocalSyllables(role, text) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const syllables = Math.min(18, Math.max(4, Math.floor(text.length / 3)));

  // Уникальные голосовые связки и форманты для каждого персонажа
  let basePitch = 95;
  let formant1 = 500;
  let formant2 = 1200;
  let stepTime = 0.13;
  let waveType = 'sawtooth';

  if (role === 'santa') {
    basePitch = 58;     // Глубокий хриплый демонический бас Деда Мороза
    formant1 = 360;
    formant2 = 880;
    stepTime = 0.16;
  } else if (role === 'elf') {
    basePitch = 340;    // Высокий испуганный голос эльфа
    formant1 = 920;
    formant2 = 2400;
    stepTime = 0.095;
    waveType = 'triangle';
  } else if (role === 'neighbor_woman') {
    basePitch = 225;    // Женский голос соседки
    formant1 = 780;
    formant2 = 1950;
    stepTime = 0.11;
  } else {
    basePitch = 122;    // Мужской голос соседа/водителя
    formant1 = 540;
    formant2 = 1450;
    stepTime = 0.11;
  }

  for (let s = 0; s < syllables; s++) {
    const t0 = now + s * stepTime;
    const dur = stepTime * 0.82;
    const pitchVar = basePitch * (0.88 + Math.sin(s * 1.7) * 0.18);

    const osc = audioCtx.createOscillator();
    osc.type = waveType;
    osc.frequency.setValueAtTime(pitchVar, t0);
    osc.frequency.linearRampToValueAtTime(pitchVar * 0.85, t0 + dur);

    const f1 = audioCtx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(formant1 + (s % 3) * 140, t0);
    f1.Q.value = 3.5;

    const f2 = audioCtx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(formant2 + ((s + 1) % 3) * 220, t0);
    f2.Q.value = 4.0;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(role === 'santa' ? 0.34 : 0.24, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }
}
export function playRealisticSFX(type, intensity = 0.6) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const buf = getPinkNoise();

  if (type === 'snow_step' || type === 'wood_step') {
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = type === 'snow_step' ? 'highpass' : 'lowpass';
    filter.frequency.value = type === 'snow_step' ? 1900 : 185;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(g);
    g.connect(audioCtx.destination);
    src.start(now, Math.random() * 1.1, 0.16);
  } else if (type === 'glass') {
    for (let k = 0; k < 6; k++) {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      const t0 = now + k * 0.04;
      osc.frequency.setValueAtTime(2100 + Math.random() * 2500, t0);
      osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.18);
      g.gain.setValueAtTime(0.24, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    }
  } else if (type === 'metal_clang' || type === 'bell') {
    const freqs = type === 'bell' ? new Array(1320, 1980, 2640) : new Array(380, 640, 1080);
    for (const f of freqs) {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.18 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.7);
    }
  } else if (type === 'breath_rasp') {
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 390;
    filter.Q.value = 2.8;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.36 * intensity, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(filter);
    filter.connect(g);
    g.connect(audioCtx.destination);
    src.start(now, 0.15, 0.9);
  } else if (type === 'heartbeat') {
    for (let beat = 0; beat < 2; beat++) {
      const t0 = now + beat * 0.16;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beat === 0 ? 56 : 46, t0);
      osc.frequency.exponentialRampToValueAtTime(22, t0 + 0.14);
      g.gain.setValueAtTime(0.4 * intensity, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    }
  } else {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    g.gain.setValueAtTime(0.36 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

export function emitNoise(pos, level, type = 'wood_step') {
  if (level > STATE.lastNoiseLevel || performance.now() - STATE.lastNoiseTime > 1100) {
    STATE.lastNoisePos = pos.clone();
    STATE.lastNoiseLevel = level;
    STATE.lastNoiseTime = performance.now();
  }
  playRealisticSFX(type, level);
}

const subtitleCanvas = document.createElement('canvas');
subtitleCanvas.width = 1024;
subtitleCanvas.height = 192;
const subCtx = subtitleCanvas.getContext('2d');
const subTex = new THREE.CanvasTexture(subtitleCanvas);
export const subtitleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: subTex, transparent: true }));
subtitleSprite.scale.set(2.5, 0.48, 1);
subtitleSprite.visible = false;
scene.add(subtitleSprite);
let subtitleHideTimer = 0;

export function updateSubtitles(dt) {
  if (subtitleHideTimer > 0) {
    subtitleHideTimer -= dt;
    if (subtitleHideTimer <= 0) subtitleSprite.visible = false;
  }
}

export function speakCharacter(role, text, worldAnchorPos = null) {
  playVocalSyllables(role, text);
  if (role === 'santa') playRealisticSFX('breath_rasp', 0.75);

  if (worldAnchorPos) {
    subtitleSprite.position.set(worldAnchorPos.x, worldAnchorPos.y + 2.3, worldAnchorPos.z);
    subtitleSprite.visible = true;
    subtitleHideTimer = Math.max(3.6, text.length * 0.08);

    subCtx.clearRect(0, 0, 1024, 192);
    subCtx.fillStyle = 'rgba(8, 5, 10, 0.85)';
    subCtx.fillRect(20, 20, 984, 152);
    subCtx.strokeStyle = role === 'santa' ? '#aa1111' : (role === 'elf' ? '#22aa44' : '#4499ff');
    subCtx.lineWidth = 4;
    subCtx.strokeRect(20, 20, 984, 152);

    const title = role === 'santa' ? 'ДЕД МОРОЗ:' : (role === 'elf' ? 'ЭЛЬФ:' : 'СОСЕД:');
    subCtx.fillStyle = role === 'santa' ? '#ff4444' : (role === 'elf' ? '#66ff88' : '#77ccff');
    subCtx.font = 'bold 28px sans-serif';
    subCtx.fillText(title, 44, 66);

    subCtx.fillStyle = '#f5f0f0';
    subCtx.font = '25px sans-serif';
    subCtx.fillText(text.slice(0, 58), 44, 112);
    if (text.length > 58) subCtx.fillText(text.slice(58, 116), 44, 148);
    subTex.needsUpdate = true;
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ru-RU';
    u.pitch = role === 'santa' ? 0.22 : (role === 'elf' ? 1.6 : 1.0);
    u.rate = role === 'santa' ? 0.8 : 1.05;
    window.speechSynthesis.speak(u);
  }
}
function createTexture(kind, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (kind === 'wood') {
    ctx.fillStyle = '#472a17';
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
    ctx.fillStyle = '#4a4034';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(26,20,14,0.32)';
    for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 4, 512);
  } else if (kind === 'brick') {
    ctx.fillStyle = '#572017';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#29201e';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(0, y, 512, 4);
      const off = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = off; x < 512; x += 64) ctx.fillRect(x, y, 4, 32);
    }
  } else if (kind === 'coat') {
    ctx.fillStyle = '#470606';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(95,8,8,0.28)' : 'rgba(10,0,0,0.48)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 5, 5);
    }
    ctx.fillStyle = '#040101';
    for (let p = 0; p < 24; p++) {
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
    ctx.fillStyle = '#26201e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 750; i++) {
      ctx.fillStyle = 'rgba(115,45,16,0.38)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 8, 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  return tex;
}

const woodTex = createTexture('wood', 10, 10);
const rustTex = createTexture('rust', 2, 2);
const coatTex = createTexture('coat', 2, 2);
const brickTex = createTexture('brick', 3, 3);

export const MATS = {
  woodFloor: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.015, roughness: 0.52 }),
  woodDark: new THREE.MeshStandardMaterial({ map: createTexture('wood', 2, 2), color: 0x6b4634, roughness: 0.62 }),
  wallpaper: new THREE.MeshStandardMaterial({ map: createTexture('wallpaper', 8, 2), roughness: 0.82 }),
  brick: new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickTex, bumpScale: 0.025, roughness: 0.78 }),
  santaCoat: new THREE.MeshStandardMaterial({ map: coatTex, bumpMap: coatTex, bumpScale: 0.025, roughness: 0.82 }),
  monsterSkin: new THREE.MeshStandardMaterial({ color: 0x070709, roughness: 0.4, metalness: 0.25 }),
  snow: new THREE.MeshStandardMaterial({ map: createTexture('snow', 22, 22), roughness: 0.9 }),
  rustIron: new THREE.MeshStandardMaterial({ map: rustTex, bumpMap: rustTex, bumpScale: 0.018, roughness: 0.45, metalness: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.3, roughness: 0.08 }),
  goldBell: new THREE.MeshStandardMaterial({ color: 0xffcc44, roughness: 0.22, metalness: 0.88 }),
  redBow: new THREE.MeshStandardMaterial({ color: 0x9e0b16, roughness: 0.55 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x11401b, roughness: 0.85 }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.9 })
};

const hemiLight = new THREE.HemisphereLight(0x526b9c, 0x2e1d14, 0.85);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x88aae6, 0.78);
moonLight.position.set(18, 30, 16);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
scene.add(moonLight);

export const fireplaceLight = new THREE.PointLight(0xff6622, 3.0, 15);
fireplaceLight.position.set(7.5, 1.0, -6.5);
scene.add(fireplaceLight);

export const treeLight = new THREE.PointLight(0xffd277, 2.5, 13);
treeLight.position.set(-2.5, 2.0, -5.8);
scene.add(treeLight);

export const chandelierLight1 = new THREE.PointLight(0xffe8c2, 3.0, 18);
chandelierLight1.position.set(-1.5, 3.3, -3.5);
scene.add(chandelierLight1);

export const chandelierLight2 = new THREE.PointLight(0xffe8c2, 2.6, 16);
chandelierLight2.position.set(0, 3.3, 3.8);
scene.add(chandelierLight2);

export const flashLight = new THREE.SpotLight(0xfff6e0, 4.8, 24, Math.PI / 5.2, 0.42, 1.1);
export const flashLightTarget = new THREE.Object3D();
scene.add(flashLightTarget);
flashLight.target = flashLightTarget;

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
export const cageDoorGroup = new THREE.Group();
export const gateGroup = { wireMesh: null, planksMesh: null, lockMesh: null, leftDoor: null, rightDoor: null };
export let snowParticles = null;
export const elvesGroup = new Array();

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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 8, 18), MATS.goldBell);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.45;
  ch.add(rod, ring);

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3cc });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), bulbMat);
    bulb.position.set(Math.cos(a) * 0.36, -0.41, Math.sin(a) * 0.36);
    ch.add(bulb);
  }
  scene.add(ch);
}

export function buildInteractiveDoor(hingeX, z, width = 1.45, isHorizontal = true, lockKey = null) {
  const doorPivot = new THREE.Group();
  doorPivot.position.set(hingeX, 0, z);

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(isHorizontal ? width : 0.09, 2.35, isHorizontal ? 0.09 : width),
    MATS.woodDark
  );
  leaf.position.set(isHorizontal ? width / 2 : 0, 1.175, isHorizontal ? 0 : width / 2);
  leaf.castShadow = true;

  const handle = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 10, 10),
    lockKey ? new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xaa0000 }) : MATS.goldBell
  );
  handle.position.set(isHorizontal ? width - 0.16 : 0.07, 1.05, isHorizontal ? 0.07 : width - 0.16);

  doorPivot.add(leaf, handle);
  scene.add(doorPivot);

  const collider = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(isHorizontal ? hingeX + width / 2 : hingeX, 1.175, isHorizontal ? z : z + width / 2),
    new THREE.Vector3(isHorizontal ? width : 0.18, 2.35, isHorizontal ? 0.18 : width)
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
    isHorizontal,
    lockKey,
    handleWorld: new THREE.Vector3(
      isHorizontal ? hingeX + width - 0.16 : hingeX,
      1.05,
      isHorizontal ? z : z + width - 0.16
    )
  };
  STATE.doors.push(doorObj);
  return doorObj;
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

export function buildWorld() {
  addSolidWall(0, -0.05, 0, 18, 0.1, 15, MATS.woodFloor, false);
  addSolidWall(0, 3.7, 0, 18, 0.16, 15, MATS.woodDark, false);

  const carpet = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.015, 4.5), MATS.redBow);
  carpet.position.set(-2.0, 0.008, -3.8);
  scene.add(carpet);

  buildChandelier(-1.5, 3.65, -3.8);
  buildChandelier(0, 3.65, 3.8);
  buildChandelier(6.4, 3.65, -3.8);

  addSolidWall(0, 1.85, -7.5, 18, 3.7, 0.3);
  addSolidWall(-9, 1.85, 0, 0.3, 3.7, 15);

  addSolidWall(9, 1.85, -4.35, 0.3, 3.7, 6.3);
  addSolidWall(9, 1.85, 4.35, 0.3, 3.7, 6.3);
  addSolidWall(9, 0.45, 0, 0.3, 0.9, 2.4);
  addSolidWall(9, 3.05, 0, 0.3, 1.3, 2.4);
  createBreakableWindow(9, 1.6, 0, 0.06, 1.4, 2.3);

  addSolidWall(4.85, 1.85, 7.5, 8.2, 3.7, 0.3);
  addSolidWall(-2.0, 1.85, 7.5, 2.5, 3.7, 0.3);
  addSolidWall(-7.2, 1.85, 7.5, 3.6, 3.7, 0.3);
  addSolidWall(-4.35, 0.45, 7.5, 2.2, 0.9, 0.3);
  addSolidWall(-4.35, 3.05, 7.5, 2.2, 1.3, 0.3);
  addSolidWall(0, 3.05, 7.5, 1.6, 1.3, 0.3);
  createBreakableWindow(-4.35, 1.6, 7.5, 2.1, 1.4, 0.06);
  buildInteractiveDoor(-0.75, 7.5, 1.5, true, null);

  addSolidWall(-5.05, 1.85, 0.5, 7.9, 3.7, 0.24);
  addSolidWall(5.05, 1.85, 0.5, 7.9, 3.7, 0.24);
  addSolidWall(0, 3.05, 0.5, 2.3, 1.3, 0.24);
  buildFestiveArchWithBells(0, 0, 0.5);

  addSolidWall(4.2, 1.85, 2.1, 0.24, 3.7, 3.2);
  addSolidWall(4.2, 1.85, 6.35, 0.24, 3.7, 2.3);
  addSolidWall(4.2, 3.05, 4.45, 0.24, 1.3, 1.5);
  buildInteractiveDoor(4.2, 3.7, 1.45, false, 'workshopKey');

  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), MATS.snow);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = -0.06;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  buildSnowfall();
  buildStartingCage(-6.8, 0, -5.5);
  buildChristmasTree(-2.5, 0, -5.8);
  buildFireplace(7.5, 0, -6.8);
  buildDiningTable(3.2, 0, -3.5);
  buildHidingCloset(-7.6, 0, 4.0);
  buildElvesWorkshop(6.8, 0, 4.5);
  buildClosedYardAndNeighborsStreet();
}
function buildSnowfall() {
  const count = 1200;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 65;
    pos[i * 3 + 1] = Math.random() * 12;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 65;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xeef5ff, size: 0.065, transparent: true, opacity: 0.85 });
  snowParticles = new THREE.Points(geo, mat);
  scene.add(snowParticles);
}

function buildStartingCage(cx, cy, cz) {
  const w = 1.7, h = 2.15, d = 1.7;
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx, h / 2, cz - d / 2), new THREE.Vector3(w, h, 0.08)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx - w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx + w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d))
  );

  for (const [sx, sz] of new Array(new Array(-1, -1), new Array(1, -1), new Array(-1, 1), new Array(1, 1))) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), MATS.rustIron);
    post.position.set(cx + sx * (w / 2), h / 2, cz + sz * (d / 2));
    scene.add(post);
  }
  for (let i = -3; i <= 3; i++) {
    const off = i * 0.23;
    const barBack = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    barBack.position.set(cx + off, h / 2, cz - d / 2);
    const barLeft = barBack.clone();
    barLeft.position.set(cx - w / 2, h / 2, cz + off);
    const barRight = barBack.clone();
    barRight.position.set(cx + w / 2, h / 2, cz + off);
    scene.add(barBack, barLeft, barRight);
  }

  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14), MATS.redBow);
  top.position.set(cx, h + 0.04, cz);
  scene.add(top);

  cageDoorGroup.position.set(cx - w / 2, 0, cz + d / 2);
  for (let i = 0; i <= 6; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    bar.position.set(i * 0.27, h / 2, 0);
    cageDoorGroup.add(bar);
  }
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.08), MATS.goldBell);
  lockBox.position.set(1.55, 1.0, 0.03);
  cageDoorGroup.add(lockBox);
  scene.add(cageDoorGroup);

  addSolidWall(cx + 0.35, 0.38, cz + 1.15, 0.65, 0.76, 0.62, MATS.woodDark, true);
  spawnGrabbable('candlestick', new THREE.Vector3(cx + 0.25, 0.86, cz + 1.05), 2.0, true);
}

function buildFestiveArchWithBells(x, y, z) {
  const archLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.4, 10), MATS.pine);
  archLeft.position.set(x - 1.05, 1.2, z);
  const archRight = archLeft.clone();
  archRight.position.x = x + 1.05;
  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.3, 10), MATS.pine);
  archTop.rotation.z = Math.PI / 2;
  archTop.position.set(x, 2.35, z);
  scene.add(archLeft, archRight, archTop);

  for (let b = -1; b <= 1; b++) {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(x + b * 0.65, 2.08, z);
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
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0.9, 2.4, 0.9))
  );

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.75, 10), MATS.woodDark);
  trunk.position.y = 0.375;
  treeGroup.add(trunk);

  for (let tier = 0; tier < 5; tier++) {
    const rBottom = 1.35 - tier * 0.22;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rBottom, 1.0, 16), MATS.pine);
    cone.position.y = 0.8 + tier * 0.54;
    cone.rotation.y = tier * 0.45;
    cone.castShadow = true;
    treeGroup.add(cone);
  }

  const bulbColors = new Array(0xff2222, 0xffcc00, 0x22ff66, 0x3399ff);
  for (let i = 0; i < 32; i++) {
    const t = i / 32;
    const angle = t * Math.PI * 8;
    const radius = 1.22 - t * 1.0;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] })
    );
    bulb.position.set(Math.cos(angle) * radius, 0.7 + t * 2.45, Math.sin(angle) * radius);
    treeGroup.add(bulb);
  }

  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2),
    new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.8 })
  );
  star.position.y = 3.35;
  treeGroup.add(star);
  scene.add(treeGroup);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    spawnGrabbable(
      'ornament',
      new THREE.Vector3(x + Math.cos(ang) * 0.82, 1.0 + (i % 3) * 0.48, z + Math.sin(ang) * 0.82),
      0.25,
      false
    );
  }
}

function buildFireplace(x, y, z) {
  addSolidWall(x, 0.75, z, 2.0, 1.5, 0.82, MATS.brick, true);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.58), MATS.brick);
  chimney.position.set(x, 2.5, z - 0.1);
  const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.96), MATS.woodDark);
  mantle.position.set(x, 1.53, z + 0.04);
  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 0.4), new THREE.MeshBasicMaterial({ color: 0x090403 }));
  firebox.position.set(x, 0.44, z + 0.24);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xff5500 }));
  flame.position.set(x, 0.38, z + 0.27);
  scene.add(chimney, mantle, firebox, flame);
}

function buildElvesWorkshop(x, y, z) {
  const elfCoat = new THREE.MeshStandardMaterial({ color: 0x197a2d, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.6 });
  const phrases = new Array(
    'Тише! Он за дверью! Ключ от ворот заморожен в льдине на столе!',
    'Когда он злится на шестой раз, он съедает нас и превращается в чудовище!',
    'Беги к воротам, срежь провод кусачками, сбей доски ломом и открой замок!'
  );

  for (let e = 0; e < 3; e++) {
    const elf = new THREE.Group();
    const ex = x + (e - 1) * 0.65;
    elf.position.set(ex, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.44, 10), elfCoat);
    body.position.y = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 12), skin);
    head.position.y = 0.52;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.25, 10), elfCoat);
    cap.position.y = 0.68;
    elf.add(body, head, cap);
    scene.add(elf);
    elvesGroup.push(elf);

    STATE.npcs.push({
      role: 'elf',
      pos: new THREE.Vector3(ex, 0, z),
      phrase: phrases[e],
      cooldown: 0,
      isRescuer: false
    });
  }
}

function buildDiningTable(x, y, z) {
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 0.42, z), new THREE.Vector3(2.0, 0.84, 1.1))
  );

  const top = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.09, 1.12), MATS.woodDark);
  top.position.set(x, 0.78, z);
  top.castShadow = true;
  scene.add(top);

  for (const [lx, lz] of new Array(new Array(-0.88, -0.45), new Array(0.88, -0.45), new Array(-0.88, 0.45), new Array(0.88, 0.45))) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.76, 8), MATS.woodDark);
    leg.position.set(x + lx, 0.38, z + lz);
    scene.add(leg);
  }

  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.5, 0.88, z + 0.14), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.3, 0.88, z - 0.16), 0.2, false);
  spawnGrabbable('mandarin', new THREE.Vector3(x - 0.1, 0.88, z + 0.2), 0.2, false);
  spawnGrabbable('iceKey', new THREE.Vector3(x + 0.52, 0.92, z), 1.4, false);
  spawnGrabbable('workshopKey', new THREE.Vector3(x + 0.15, 0.88, z - 0.25), 0.4, false);
  spawnGrabbable('chair', new THREE.Vector3(x - 1.35, 0.45, z), 4.5, true);
  spawnGrabbable('crowbar', new THREE.Vector3(7.6, 0.45, -2.5), 3.2, true);
  spawnGrabbable('pliers', new THREE.Vector3(-7.4, 0.85, 2.2), 1.1, false);
  spawnGrabbable('darkRelic', new THREE.Vector3(7.8, 0.2, 5.8), 1.5, false);
}

function buildHidingCloset(x, y, z) {
  const closet = new THREE.Group();
  closet.position.set(x, y, z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.3, 0.08), MATS.woodDark);
  back.position.set(0, 1.15, -0.4);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.85), MATS.woodDark);
  sideL.position.set(-0.56, 1.15, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.56;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 0.9), MATS.woodDark);
  roof.position.set(0, 2.3, 0);
  closet.add(back, sideL, sideR, roof);
  scene.add(closet);

  STATE.hidingSpots.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1.15, z), new THREE.Vector3(1.1, 2.2, 0.78))
  );
}

function buildClosedYardAndNeighborsStreet() {
  addSolidWall(0, 1.6, -11, 28.4, 3.2, 0.35, MATS.brick, true);
  addSolidWall(-14, 1.6, 1.5, 0.35, 3.2, 25.4, MATS.brick, true);
  addSolidWall(14, 1.6, 1.5, 0.35, 3.2, 25.4, MATS.brick, true);
  addSolidWall(-8.1, 1.6, 14, 12.2, 3.2, 0.35, MATS.brick, true);
  addSolidWall(8.1, 1.6, 14, 12.2, 3.2, 0.35, MATS.brick, true);

  gateGroup.leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.8, 0.2), MATS.rustIron);
  gateGroup.leftDoor.position.set(-0.98, 1.4, 14);
  scene.add(gateGroup.leftDoor);

  gateGroup.rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.8, 0.2), MATS.rustIron);
  gateGroup.rightDoor.position.set(0.98, 1.4, 14);
  scene.add(gateGroup.rightDoor);

  gateGroup.wireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff, emissiveIntensity: 1.6 })
  );
  gateGroup.wireMesh.rotation.z = Math.PI / 2;
  gateGroup.wireMesh.position.set(0, 1.55, 13.82);
  scene.add(gateGroup.wireMesh);

  gateGroup.planksMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.1), MATS.woodDark);
  gateGroup.planksMesh.position.set(0, 1.15, 13.78);
  scene.add(gateGroup.planksMesh);

  gateGroup.lockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 0.14), MATS.goldBell);
  gateGroup.lockMesh.position.set(0, 0.85, 13.76);
  scene.add(gateGroup.lockMesh);

  const road = new THREE.Mesh(new THREE.BoxGeometry(85, 0.05, 9.0), MATS.asphalt);
  road.position.set(0, -0.04, 19.5);
  scene.add(road);

  const neighborHouses = new Array(
    { x: -13, z: 29, color: 0x3b4d63 },
    { x: 0, z: 30, color: 0x5c4738 },
    { x: 13, z: 29, color: 0x3d5445 },
    { x: -23, z: 6, color: 0x4f3d4f },
    { x: 23, z: 6, color: 0x3c4c59 }
  );

  const warmWinMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x261a16, roughness: 0.8 });

  for (const h of neighborHouses) {
    const house = new THREE.Group();
    house.position.set(h.x, 0, h.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.2, 6.5), new THREE.MeshStandardMaterial({ color: h.color, roughness: 0.8 }));
    body.position.y = 2.1;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.4, 4), roofMat);
    roof.position.y = 5.4;
    roof.rotation.y = Math.PI / 4;
    house.add(body, roof);

    for (const wx of new Array(-1.8, 1.8)) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.1), warmWinMat);
      win.position.set(wx, 2.0, -3.26);
      const winBack = win.clone();
      winBack.position.z = 3.26;
      house.add(win, winBack);
    }
    scene.add(house);
  }

  buildStreetCar(-6.0, 0, 18.2, 0x1e3b6e);
  buildStreetCar(6.8, 0, 21.0, 0x7a1c1c);

  spawnNeighborNPC(-4.2, 0, 17.5, 'neighbor_man', 'Эй, парень! Ты откуда выбежал?! Садись в машину, я вызываю полицию!');
  spawnNeighborNPC(5.5, 0, 22.0, 'neighbor_woman', 'Боже мой, ты весь дрожишь! Иди скорее в наш дом, мы в безопасности!');
}

function buildStreetCar(x, y, z, colorHex) {
  const car = new THREE.Group();
  car.position.set(x, y, z);
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.6, roughness: 0.25 });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.75, 1.75), bodyMat);
  chassis.position.y = 0.62;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 1.55), bodyMat);
  cabin.position.set(-0.15, 1.28, 0);
  car.add(chassis, cabin);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  for (const [wx, wz] of new Array(new Array(-1.15, -0.88), new Array(1.15, -0.88), new Array(-1.15, 0.88), new Array(1.15, 0.88))) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), wheelMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, 0.34, wz);
    car.add(w);
  }

  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffdd });
  for (const fz of new Array(-0.55, 0.55)) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), headMat);
    lamp.position.set(1.9, 0.68, fz);
    car.add(lamp);
  }
  const carLight = new THREE.PointLight(0xfff2cc, 2.2, 12);
  carLight.position.set(2.4, 0.8, 0);
  car.add(carLight);

  scene.add(car);
  STATE.cars.push(car);
}

function spawnNeighborNPC(x, y, z, role, phrase) {
  const npc = new THREE.Group();
  npc.position.set(x, y, z);
  const coatMat = new THREE.MeshStandardMaterial({ color: role === 'neighbor_man' ? 0x243b55 : 0x6e2b4b, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0ac8b, roughness: 0.6 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.05, 12), coatMat);
  torso.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), skinMat);
  head.position.y = 1.65;
  npc.add(torso, head);
  scene.add(npc);

  STATE.npcs.push({
    role,
    pos: new THREE.Vector3(x, y, z),
    phrase,
    cooldown: 0,
    isRescuer: true
  });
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
    for (const cx of new Array(-0.09, 0, 0.09)) {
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
  } else if (kind === 'workshopKey') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.025, 0.007, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xaa0000, emissiveIntensity: 0.9 })
    );
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.055, 0.01), MATS.goldBell);
    bit.position.y = -0.04;
    group.add(ring, bit);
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
    for (const [lx, lz] of new Array(new Array(-0.19, -0.19), new Array(0.19, -0.19), new Array(-0.19, 0.19), new Array(0.19, 0.19))) {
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

  // Магнитный ореол-индикатор хвата (загорается, когда рука поднесена близко к предмету!)
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.08, 16),
    new THREE.MeshBasicMaterial({ color: 0x66ffaa, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  hoverRing.visible = false;
  group.add(hoverRing);

  group.position.copy(pos);
  group.traverse((c) => {
    if (c.isMesh) c.castShadow = true;
  });
  group.userData = {
    ...group.userData,
    kind,
    mass,
    heavy,
    hoverRing,
    velocity: new THREE.Vector3(),
    grabbedBy: null,
    isMelted: false,
    thrownBySanta: false
  };
  scene.add(group);
  STATE.grabbables.push(group);
  return group;
}
export const santa = {
  root: new THREE.Group(),
  torso: new THREE.Group(),
  headGroup: new THREE.Group(),
  jaw: null,
  eyeL: null,
  eyeR: null,
  eyelidL: null,
  eyelidR: null,
  coatMesh: null,
  leftArm: new THREE.Group(),
  rightArm: new THREE.Group(),
  leftLeg: new THREE.Group(),
  rightLeg: new THREE.Group(),
  state: 'patrol',
  heldItem: null,
  animTime: 0,
  blinkTimer: 2.5,
  eyeLookTimer: 1.2,
  eyeLookTarget: new THREE.Vector2(0, 0),
  speakMouthOpen: 0,
  stepSoundTimer: 0,
  waypoints: new Array(
    new THREE.Vector3(-4.6, 0, -4.5),
    new THREE.Vector3(-2.5, 0, -3.5),
    new THREE.Vector3(3.2, 0, -4.8),
    new THREE.Vector3(0.0, 0, -1.2),
    new THREE.Vector3(0.0, 0, 2.5),
    new THREE.Vector3(-4.5, 0, 3.8),
    new THREE.Vector3(0.0, 0, 2.5),
    new THREE.Vector3(0.0, 0, -1.2)
  ),
  wpIndex: 0,
  flightCycleTimer: 110,
  scareCooldown: 14,
  attackCooldown: 0,
  monsterStage: 0,
  monsterTimer: 0
};

export function buildEvilSanta() {
  const furMat = new THREE.MeshStandardMaterial({ color: 0xbcb6ad, roughness: 0.96 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8f5246, roughness: 0.68 });
  const socketMat = new THREE.MeshBasicMaterial({ color: 0x090404 });
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xd9e8c8 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x020202 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xc9b689, roughness: 0.35 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.75 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.42 });

  const makeLeg = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.54, 12), MATS.santaCoat);
    thigh.position.y = -0.25;
    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), furMat);
    bootCuff.position.y = -0.52;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.36, 12), bootMat);
    boot.position.y = -0.7;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.32), bootMat);
    foot.position.set(0, -0.83, 0.07);
    g.add(thigh, bootCuff, boot, foot);
    return g;
  };
  santa.leftLeg = makeLeg(-0.21);
  santa.rightLeg = makeLeg(0.21);
  santa.root.add(santa.leftLeg, santa.rightLeg);

  santa.torso.position.set(0, 0.88, 0);
  santa.coatMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.0, 16), MATS.santaCoat);
  santa.coatMesh.position.y = 0.48;
  santa.coatMesh.castShadow = true;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 10, 18), furMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.96;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.13, 16), bootMat);
  belt.position.y = 0.36;

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.05), MATS.goldBell);
  buckle.position.set(0, 0.36, 0.35);

  const furStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.09), furMat);
  furStrip.position.set(0, 0.48, 0.34);
  santa.torso.add(santa.coatMesh, collar, belt, buckle, furStrip);

  santa.headGroup.position.set(0, 1.1, 0.07);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 20), skinMat);
  skull.scale.set(0.9, 1.16, 0.98);
  santa.headGroup.add(skull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), skinMat);
  nose.scale.set(0.88, 1.18, 1.28);
  nose.position.set(0, 0.005, 0.215);
  santa.headGroup.add(nose);

  for (const bx of new Array(-0.07, 0.07)) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.035), furMat);
    brow.position.set(bx, 0.078, 0.195);
    brow.rotation.z = bx < 0 ? -0.42 : 0.42;
    santa.headGroup.add(brow);
  }

  const makeEye = (ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), socketMat);
    socket.position.set(ex, 0.042, 0.175);

    const eyePivot = new THREE.Group();
    eyePivot.position.set(ex, 0.042, 0.186);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), scleraMat);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), pupilMat);
    pupil.position.z = 0.022;
    eyePivot.add(eyeball, pupil);

    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      skinMat
    );
    eyelid.position.set(ex, 0.042, 0.186);
    eyelid.rotation.x = -Math.PI / 2;
    santa.headGroup.add(socket, eyePivot, eyelid);
    return { eyePivot, eyelid };
  };

  const leftEyeObj = makeEye(-0.068);
  const rightEyeObj = makeEye(0.068);
  santa.eyeL = leftEyeObj.eyePivot;
  santa.eyelidL = leftEyeObj.eyelid;
  santa.eyeR = rightEyeObj.eyePivot;
  santa.eyelidR = rightEyeObj.eyelid;

  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.9, roughness: 0.25 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.3, roughness: 0.05 });
  for (const ex of new Array(-0.068, 0.068)) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.005, 8, 18), glassFrameMat);
    rim.position.set(ex, 0.04, 0.214);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), lensMat);
    lens.position.set(ex, 0.04, 0.213);
    santa.headGroup.add(rim, lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.006, 0.006), glassFrameMat);
  bridge.position.set(0, 0.042, 0.216);
  santa.headGroup.add(bridge);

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

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.5, 14), furMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.24, 0.11);
  santa.jaw.add(beard);
  santa.headGroup.add(santa.jaw);

  const hatBase = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.048, 10, 18), furMat);
  hatBase.rotation.x = Math.PI / 2;
  hatBase.position.y = 0.145;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.205, 0.52, 14), MATS.santaCoat);
  hatCone.position.set(-0.05, 0.36, -0.04);
  hatCone.rotation.z = 0.28;
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), furMat);
  pompom.position.set(-0.18, 0.58, -0.06);
  santa.headGroup.add(hatBase, hatCone, pompom);
  santa.torso.add(santa.headGroup);

  const makeArm = (xOff) => {
    const g = new THREE.Group();
    g.position.set(xOff, 0.9, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.68, 12), MATS.santaCoat);
    sleeve.position.y = -0.31;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.085, 12), furMat);
    cuff.position.y = -0.64;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), gloveMat);
    hand.scale.set(0.9, 1.15, 0.8);
    hand.position.y = -0.75;

    const claws = new THREE.Group();
    claws.position.y = -0.8;
    claws.visible = false;
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.24, 6), MATS.monsterSkin);
      claw.rotation.x = Math.PI;
      claw.position.set(c * 0.032, -0.1, 0);
      claws.add(claw);
    }
    g.add(sleeve, cuff, hand, claws);
    g.userData = { claws };
    return g;
  };
  santa.leftArm = makeArm(-0.38);
  santa.rightArm = makeArm(0.38);
  santa.torso.add(santa.leftArm, santa.rightArm);

  santa.root.add(santa.torso);
  santa.root.position.set(0, 0, 9.5);
  scene.add(santa.root);
}
function santaCanStepTo(nextPos) {
  for (const door of STATE.doors) {
    if (!door.isOpen && !door.lockKey && door.handleWorld.distanceTo(nextPos) < 1.8) {
      door.isOpen = true;
      door.targetAngle = -1.45;
      door.collider.makeEmpty();
      playRealisticSFX('wood_step', 0.4);
    }
  }
  const sBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(nextPos.x, 1.0, nextPos.z),
    new THREE.Vector3(0.5, 1.8, 0.5)
  );
  for (const wBox of STATE.wallsColliders) {
    if (wBox.intersectsBox(sBox)) return false;
  }
  return true;
}

function getSafeNextWaypoint(currentPos, finalTarget) {
  const santaInWorkshop = currentPos.x > 4.2 && currentPos.z > 0.5;
  const targetInWorkshop = finalTarget.x > 4.2 && finalTarget.z > 0.5;
  if (santaInWorkshop !== targetInWorkshop) {
    return new THREE.Vector3(santaInWorkshop ? 3.5 : 5.0, 0, 4.4);
  }

  const sameSide = (currentPos.z < 0.5 && finalTarget.z < 0.5) || (currentPos.z >= 0.5 && finalTarget.z >= 0.5);
  if (!sameSide) {
    return new THREE.Vector3(0, 0, currentPos.z < 0.5 ? 1.0 : 0.0);
  }

  const sameYard = (currentPos.z < 7.5 && finalTarget.z < 7.5) || (currentPos.z >= 7.5 && finalTarget.z >= 7.5);
  if (!sameYard) {
    return new THREE.Vector3(0, 0, currentPos.z < 7.5 ? 8.1 : 6.9);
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
  emitNoise(santa.root.position, 0.7, 'wood_step');
}

function updateSantaEyesAndBlink(dt, playerPos, canSeePlayer) {
  santa.blinkTimer -= dt;
  if (santa.blinkTimer <= 0) santa.blinkTimer = 2.4 + Math.random() * 3.2;
  const isBlinking = santa.blinkTimer < 0.14;
  const lidAngle = isBlinking ? 0.1 : -Math.PI / 2;
  santa.eyelidL.rotation.x = THREE.MathUtils.lerp(santa.eyelidL.rotation.x, lidAngle, dt * 35);
  santa.eyelidR.rotation.x = THREE.MathUtils.lerp(santa.eyelidR.rotation.x, lidAngle, dt * 35);

  if (canSeePlayer) {
    santa.eyeL.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
    santa.eyeR.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
  } else {
    santa.eyeLookTimer -= dt;
    if (santa.eyeLookTimer <= 0) {
      santa.eyeLookTimer = 0.9 + Math.random() * 1.5;
      santa.eyeLookTarget.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.22);
    }
    santa.eyeL.rotation.y = THREE.MathUtils.lerp(santa.eyeL.rotation.y, santa.eyeLookTarget.x, dt * 10);
    santa.eyeL.rotation.x = THREE.MathUtils.lerp(santa.eyeL.rotation.x, santa.eyeLookTarget.y, dt * 10);
    santa.eyeR.rotation.copy(santa.eyeL.rotation);
  }
}

export function updateEvilSanta(dt, playerPos, isPlayerHidden, speakFn) {
  santa.animTime += dt;
  updateSantaEyesAndBlink(dt, playerPos, santa.state === 'chase');

  if (STATE.mode === 'intro_cutscene') {
    STATE.introTimer += dt;
    const t = Math.min(1, STATE.introTimer / 7.5);
    const endPos = new THREE.Vector3(-5.2, 0, -4.8);
    const curCutPos = getSafeNextWaypoint(santa.root.position, endPos);
    santa.root.position.lerp(curCutPos, dt * 1.1);
    santa.root.lookAt(-6.8, 0, -5.5);

    playerRig.position.set(
      THREE.MathUtils.lerp(1.5, -3.5, t),
      1.6,
      THREE.MathUtils.lerp(9.2, -3.5, t)
    );
    camera.lookAt(santa.root.position.x, 1.35, santa.root.position.z);

    const stride = santa.animTime * 5.2;
    santa.leftLeg.rotation.x = Math.sin(stride) * 0.42;
    santa.rightLeg.rotation.x = -Math.sin(stride) * 0.42;
    santa.rightArm.rotation.x = -2.1;

    if (STATE.introTimer > 0.8 && STATE.introTimer < 1.1) {
      speakFn('santa', 'Тише... не кричи. Скоро ты станешь самым лучшим подарком под моей ёлкой.', santa.root.position);
    }
    if (STATE.introTimer >= 7.8) {
      playerRig.position.set(-6.8, 0, -5.5);
      STATE.mode = 'gameplay';
      STATE.inCage = true;
      STATE.cageBroken = false;
      cageDoorGroup.rotation.y = 0;
      santa.rightArm.rotation.x = 0;
      santa.root.position.set(-4.6, 0, -4.5);
      speakFn('santa', 'Сиди в клетке. Я буду рядом... и я слышу каждый твой вздох.', santa.root.position);
    }
    return;
  }

  if (STATE.mode === 'carried_to_cage') {
    const cageFront = new THREE.Vector3(-5.2, 0, -4.7);
    const stepTarget = getSafeNextWaypoint(santa.root.position, cageFront);
    const dir = new THREE.Vector3().subVectors(stepTarget, santa.root.position).setY(0);

    const shoulderPos = new THREE.Vector3(0.4, 1.5, -0.15);
    santa.root.localToWorld(shoulderPos);
    playerRig.position.set(shoulderPos.x, shoulderPos.y - 1.35 + Math.sin(santa.animTime * 7) * 0.05, shoulderPos.z);

    santa.rightArm.rotation.x = -2.25;
    santa.torso.rotation.x = 0.28;

    if (dir.length() > 0.45) {
      dir.normalize();
      santa.root.position.addScaledVector(dir, 2.2 * dt);
      santa.root.rotation.y = Math.atan2(dir.x, dir.z);
      const stride = santa.animTime * 6.5;
      santa.leftLeg.rotation.x = Math.sin(stride) * 0.48;
      santa.rightLeg.rotation.x = -Math.sin(stride) * 0.48;
    } else {
      playerRig.position.set(-6.8, 0, -5.5);
      STATE.inCage = true;
      STATE.cageBroken = false;
      cageDoorGroup.rotation.y = 0;
      santa.rightArm.rotation.x = 0;
      STATE.mode = 'gameplay';
      santa.state = 'patrol';
      playRealisticSFX('metal_clang', 0.9);
      speakFn('santa', 'Попался... ещё одна попытка — и я заколочу тебя в коробку навсегда.', santa.root.position);
    }
    return;
  }
if (STATE.mode === 'ending_monster') {
    santa.monsterTimer += dt;
    if (santa.monsterStage === 0) {
      const elfTarget = new THREE.Vector3(6.5, 0, 4.2);
      const step = getSafeNextWaypoint(santa.root.position, elfTarget);
      const d = new THREE.Vector3().subVectors(step, santa.root.position).setY(0);
      if (d.length() > 0.45) {
        d.normalize();
        santa.root.position.addScaledVector(d, 2.3 * dt);
        santa.root.rotation.y = Math.atan2(d.x, d.z);
      } else {
        santa.monsterStage = 1;
        santa.monsterTimer = 0;
        speakFn('santa', 'Время ужина... маленькие помощники больше не нужны...', santa.root.position);
      }
    } else if (santa.monsterStage === 1) {
      santa.jaw.rotation.x = Math.abs(Math.sin(santa.animTime * 16)) * 0.65;
      if (Math.random() < dt * 2.5) playRealisticSFX('glass', 0.8);
      elvesGroup.forEach((elf, idx) => {
        if (santa.monsterTimer > idx * 1.2) elf.visible = false;
      });

      const grow = Math.min(1, santa.monsterTimer / 5.0);
      santa.coatMesh.material = MATS.monsterSkin;
      santa.root.scale.set(1 + grow * 0.25, 1 + grow * 0.85, 1 + grow * 0.25);
      santa.leftArm.scale.set(0.85, 1 + grow * 1.4, 0.85);
      santa.rightArm.scale.set(0.85, 1 + grow * 1.4, 0.85);
      santa.leftLeg.scale.set(0.85, 1 + grow * 0.9, 0.85);
      santa.rightLeg.scale.set(0.85, 1 + grow * 0.9, 0.85);
      santa.leftArm.userData.claws.visible = true;
      santa.rightArm.userData.claws.visible = true;

      if (santa.monsterTimer > 5.5) santa.monsterStage = 2;
    } else if (santa.monsterStage === 2) {
      const outStep = getSafeNextWaypoint(santa.root.position, new THREE.Vector3(0, 0, 22));
      const d = new THREE.Vector3().subVectors(outStep, santa.root.position).setY(0).normalize();
      santa.root.position.addScaledVector(d, 3.0 * dt);
      santa.root.rotation.y = Math.atan2(d.x, d.z);
      const stride = santa.animTime * 4.5;
      santa.leftLeg.rotation.x = Math.sin(stride) * 0.6;
      santa.rightLeg.rotation.x = -Math.sin(stride) * 0.6;
      santa.leftArm.rotation.x = -Math.sin(stride) * 0.8;
      santa.rightArm.rotation.x = Math.sin(stride) * 0.8;
    }
    return;
  }

  if (STATE.mode !== 'gameplay') return;

  if (santa.attackCooldown > 0) santa.attackCooldown -= dt;
  if (santa.scareCooldown > 0) santa.scareCooldown -= dt;

  if (!STATE.santaAway) {
    santa.flightCycleTimer -= dt;
    if (santa.flightCycleTimer <= 0 && santa.state === 'patrol') {
      santa.state = 'fly_away';
      STATE.santaAway = true;
      STATE.santaAwayTimer = 1200;
      speakFn('santa', 'Я улетаю ловить других детей... не пытайся сбежать, я всё равно найду тебя.', santa.root.position);
      emitNoise(santa.root.position, 0.9, 'bell');
    }
  } else {
    STATE.santaAwayTimer -= dt;
    santa.root.position.y += dt * 4.0;
    const loudAlert = STATE.lastNoiseLevel >= 0.95 && (performance.now() - STATE.lastNoiseTime < 1500);
    if (STATE.santaAwayTimer <= 0 || loudAlert) {
      STATE.santaAway = false;
      santa.flightCycleTimer = 180;
      santa.root.position.set(0, 0, 8.5);
      santa.state = 'patrol';
      emitNoise(santa.root.position, 1.0, 'wood_step');
      speakFn('santa', loudAlert ? 'Я слышал звон разбитого стекла... Я вернулся!' : 'Я привёз новых детей. Пора проверить, на месте ли ты.', santa.root.position);
    }
    return;
  }

  const desiredTilt = santa.state === 'chase' ? 0.28 : (santa.state === 'stalk_corner' ? -0.35 : 0.08);
  santa.headGroup.rotation.z = THREE.MathUtils.lerp(santa.headGroup.rotation.z, desiredTilt, dt * 3.5);
  santa.headGroup.rotation.x = THREE.MathUtils.lerp(santa.headGroup.rotation.x, 0.15, dt * 4);

  const targetJaw = santa.speakMouthOpen > 0 ? Math.abs(Math.sin(santa.animTime * 14)) * 0.42 : 0.04;
  santa.jaw.rotation.x = THREE.MathUtils.lerp(santa.jaw.rotation.x, targetJaw, dt * 16);
  if (santa.speakMouthOpen > 0) santa.speakMouthOpen -= dt;

  const distToPlayer = santa.root.position.distanceTo(playerPos);
  const toPlayer = new THREE.Vector3().subVectors(playerPos, santa.root.position);
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(santa.root.quaternion);
  const angleToPlayer = forward.angleTo(toPlayer.clone().setY(0).normalize());

  const canSeePlayer = !STATE.inCage && !isPlayerHidden && distToPlayer < 13.0 && angleToPlayer < 1.25;
  const heardRecentNoise = !STATE.inCage && STATE.lastNoisePos && (performance.now() - STATE.lastNoiseTime < 3500) &&
    santa.root.position.distanceTo(STATE.lastNoisePos) < (STATE.lastNoiseLevel * 16);

  if (canSeePlayer) {
    if (STATE.fear < 45 && santa.scareCooldown <= 0 && distToPlayer > 3.5) {
      santa.scareCooldown = 22;
      STATE.fear = Math.min(100, STATE.fear + 35);
      santa.speakMouthOpen = 1.4;
      playRealisticSFX('breath_rasp', 1.0);
      speakFn('santa', 'Я вижу тебя... беги, твой страх делает подарок бесценным.', santa.root.position);
    }
    if (santa.state !== 'windup_throw') santa.state = 'chase';
  } else if (heardRecentNoise && santa.state === 'patrol') {
    santa.state = 'stalk_corner';
  }

  let moveSpeed = 1.45;
  let rawTarget = santa.waypoints[santa.wpIndex];

  if (santa.state === 'chase') {
    rawTarget = playerPos.clone();
    moveSpeed = 2.25;
    santaGrabNearestObject();

    if (distToPlayer <= 1.38) {
      STATE.captureCount += 1;
      santa.heldItem = null;
      if (STATE.captureCount >= 6) {
        STATE.mode = 'ending_pack';
        playRealisticSFX('breath_rasp', 1.0);
        speakFn('santa', 'Шестой раз... моё терпение кончилось. Сейчас я упакую тебя навсегда.', santa.root.position);
      } else {
        STATE.mode = 'carried_to_cage';
        speakFn('santa', `Поймал... ${STATE.captureCount}-й раз. Возвращайся в клетку.`, santa.root.position);
      }
      return;
    }

    if (santa.heldItem && distToPlayer > 3.5 && distToPlayer < 8.0 && santa.attackCooldown <= 0) {
      santa.state = 'windup_throw';
      santa.attackCooldown = 1.1;
      santa.speakMouthOpen = 0.9;
      speakFn('santa', 'Не убежишь...', santa.root.position);
    }
  } else if (santa.state === 'stalk_corner' && STATE.lastNoisePos) {
    rawTarget = STATE.lastNoisePos.clone();
    moveSpeed = 1.8;
    if (santa.root.position.distanceTo(rawTarget) < 1.3) santa.state = 'patrol';
  } else if (santa.state === 'patrol') {
    if (santa.root.position.distanceTo(rawTarget) < 1.0) {
      santa.wpIndex = (santa.wpIndex + 1) % santa.waypoints.length;
    }
  }

  if (santa.state === 'windup_throw') {
    santa.rightArm.rotation.x = THREE.MathUtils.lerp(santa.rightArm.rotation.x, -2.5, dt * 9);
    if (santa.attackCooldown <= 0.25) {
      santaThrowHeldItem(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)));
      santa.state = 'chase';
      santa.attackCooldown = 2.4;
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
      santa.root.rotation.y = THREE.MathUtils.lerp(santa.root.rotation.y, targetRot, dt * 5);

      santa.stepSoundTimer -= dt * moveSpeed;
      if (santa.stepSoundTimer <= 0) {
        santa.stepSoundTimer = 0.85;
        playRealisticSFX(santa.root.position.z > 7.5 ? 'snow_step' : 'wood_step', 0.45);
      }
    }

    const stride = santa.animTime * (moveSpeed * 3.2);
    santa.leftLeg.rotation.x = Math.sin(stride) * 0.48;
    santa.rightLeg.rotation.x = -Math.sin(stride) * 0.48;
    santa.leftArm.rotation.x = -Math.sin(stride) * 0.35;
    if (!santa.heldItem) {
      santa.rightArm.rotation.x = Math.sin(stride) * 0.35;
    } else {
      santa.rightArm.rotation.x = -1.7 + Math.sin(stride) * 0.12;
    }
    const hunch = santa.state === 'chase' ? 0.38 : 0.18;
    santa.torso.rotation.x = THREE.MathUtils.lerp(santa.torso.rotation.x, hunch, dt * 5);
    santa.torso.rotation.z = Math.cos(stride) * 0.05;
  }

  if (santa.heldItem) {
    const handWorldPos = new THREE.Vector3(0, -0.75, 0.12);
    santa.rightArm.localToWorld(handWorldPos);
    santa.heldItem.position.copy(handWorldPos);
  }
}
// ================= 3D-РУКИ ИГРОКА, МАГНИТНЫЙ ХВАТ И ДВЕРИ =================
export const controllers = new Array();
export const handMeshes = new Array();
const heldByHand = new Array(null, null);
const prevHandPos = new Array(new THREE.Vector3(), new THREE.Vector3());
const handVelocity = new Array(new THREE.Vector3(), new THREE.Vector3());
let playerStepTimer = 0;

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
  if (heldByHand.at(handIndex)) return;
  const handPos = new THREE.Vector3();
  controllers.at(handIndex).getWorldPosition(handPos);

  // 1. Открытие/закрытие дверей (если дверь закрыта на ключ — проверяем наличие ключа!)
  for (const door of STATE.doors) {
    if (door.handleWorld.distanceTo(handPos) < 0.72) {
      if (door.lockKey === 'workshopKey' && !STATE.hasBedroomKey) {
        playRealisticSFX('metal_clang', 0.6);
        return;
      }
      door.isOpen = !door.isOpen;
      door.targetAngle = door.isOpen ? -1.45 : 0;
      if (door.isOpen) {
        door.collider.makeEmpty();
      } else {
        door.collider.setFromCenterAndSize(
          new THREE.Vector3(
            door.isHorizontal ? door.hingeX + door.width / 2 : door.hingeX,
            1.175,
            door.isHorizontal ? door.z : door.z + door.width / 2
          ),
          new THREE.Vector3(door.isHorizontal ? door.width : 0.18, 2.35, door.isHorizontal ? 0.18 : door.width)
        );
      }
      emitNoise(door.handleWorld, 0.4, 'wood_step');
      return;
    }
  }

  // 2. Магнитный захват любого предмета в радиусе 0.78 метра
  let closest = null;
  let minDist = 0.78;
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
    if (closest.userData.hoverRing) closest.userData.hoverRing.visible = false;

    if (closest.userData.kind === 'workshopKey') {
      STATE.hasBedroomKey = true;
      playRealisticSFX('bell', 0.5);
    }

    if (closest.userData.kind === 'darkRelic' && STATE.mode === 'gameplay') {
      STATE.mode = 'ending_monster';
      STATE.santaAway = false;
      santa.root.position.set(2.5, 0, 2.5);
      playRealisticSFX('breath_rasp', 1.0);
    }
  }
}

function releaseItem(handIndex) {
  const item = heldByHand.at(handIndex);
  if (!item) return;
  heldByHand[handIndex] = null;
  item.userData.grabbedBy = null;
  const massFactor = Math.max(0.35, 1.4 / item.userData.mass);
  item.userData.velocity.copy(handVelocity.at(handIndex)).multiplyScalar(massFactor);
}
export function updateHandsAndPhysics(dt) {
  for (const door of STATE.doors) {
    door.pivot.rotation.y = THREE.MathUtils.lerp(door.pivot.rotation.y, door.targetAngle, dt * 7);
  }

  const headPos = new THREE.Vector3();
  camera.getWorldPosition(headPos);
  STATE.isCrouching = headPos.y < 1.15;

  if (controllers.at(0)) {
    const lPos = new THREE.Vector3();
    const lDir = new THREE.Vector3(0, 0, -1);
    controllers.at(0).getWorldPosition(lPos);
    lDir.applyQuaternion(controllers.at(0).getWorldQuaternion(new THREE.Quaternion()));
    flashLightTarget.position.copy(lPos).addScaledVector(lDir, 5);
  }

  if (STATE.mode !== 'gameplay') return;

  // Подсветка зелёным кольцом предметов, до которых можно дотянуться рукой
  const hPos0 = new THREE.Vector3();
  const hPos1 = new THREE.Vector3();
  if (controllers.at(0)) controllers.at(0).getWorldPosition(hPos0);
  if (controllers.at(1)) controllers.at(1).getWorldPosition(hPos1);

  for (const item of STATE.grabbables) {
    if (!item.userData.hoverRing) continue;
    const nearHand = item.visible && item.userData.grabbedBy === null &&
      (item.position.distanceTo(hPos0) < 0.78 || item.position.distanceTo(hPos1) < 0.78);
    item.userData.hoverRing.visible = nearHand;
    if (nearHand) item.userData.hoverRing.lookAt(headPos);
  }

  const session = renderer.xr.getSession();
  let armSwingEnergy = 0;

  for (let i = 0; i < 2; i++) {
    const ctrl = controllers.at(i);
    if (!ctrl) continue;
    const curPos = new THREE.Vector3();
    ctrl.getWorldPosition(curPos);
    if (dt > 0) {
      handVelocity.at(i).subVectors(curPos, prevHandPos.at(i)).divideScalar(dt);
      armSwingEnergy += handVelocity.at(i).length();
    }
    prevHandPos.at(i).copy(curPos);

    const item = heldByHand.at(i);
    if (item) {
      const twoHands = heldByHand.at(0) === item && heldByHand.at(1) === item;
      const lag = twoHands ? 22 : Math.max(6, 22 / item.userData.mass);
      item.position.lerp(curPos, Math.min(1, dt * lag));
      item.quaternion.slerp(ctrl.getWorldQuaternion(new THREE.Quaternion()), Math.min(1, dt * lag));

      if (STATE.inCage && !STATE.cageBroken) {
        const lockWorld = new THREE.Vector3(-5.25, 1.0, -4.65);
        if (item.position.distanceTo(lockWorld) < 0.65 && item.userData.heavy) {
          STATE.cageBroken = true;
          STATE.inCage = false;
          cageDoorGroup.rotation.y = -1.6;
          emitNoise(lockWorld, 0.95, 'metal_clang');
        }
      }

      if (item.userData.kind === 'mandarin' && item.position.distanceTo(headPos) < 0.28) {
        item.visible = false;
        heldByHand[i] = null;
        STATE.hunger = Math.min(100, STATE.hunger + 35);
        STATE.energy = Math.min(100, STATE.energy + 15);
        playRealisticSFX('wood_step', 0.35);
      }

      if (item.userData.kind === 'iceKey' && !item.userData.isMelted) {
        if (item.position.distanceTo(new THREE.Vector3(7.5, 0.4, -6.5)) < 1.05) {
          item.userData.isMelted = true;
          STATE.iceKeyMelted = true;
          if (item.userData.iceBlock) item.userData.iceBlock.visible = false;
          playRealisticSFX('bell', 0.6);
        }
      }

      if (item.position.distanceTo(new THREE.Vector3(0, 1.2, 13.8)) < 1.3) {
        if (item.userData.kind === 'pliers' && !STATE.gateWireCut) {
          STATE.gateWireCut = true;
          gateGroup.wireMesh.visible = false;
          emitNoise(item.position, 0.5, 'metal_clang');
        }
        if (item.userData.kind === 'crowbar' && !STATE.gatePlanksRemoved) {
          STATE.gatePlanksRemoved = true;
          gateGroup.planksMesh.visible = false;
          emitNoise(item.position, 0.85, 'wood_step');
        }
        if (item.userData.kind === 'iceKey' && item.userData.isMelted && !STATE.gateUnlocked) {
          STATE.gateUnlocked = true;
          gateGroup.lockMesh.visible = false;
          emitNoise(item.position, 0.4, 'metal_clang');
        }
      }
    }
  }

  if (session && session.inputSources) {
    let moveX = 0;
    let moveY = 0;
    let thumbstickPressed = false;

    for (const src of session.inputSources) {
      if (!src.gamepad) continue;
      const axes = src.gamepad.axes;
      if (axes.length >= 4 && (Math.abs(axes.at(2)) > 0.15 || Math.abs(axes.at(3)) > 0.15)) {
        moveX = axes.at(2);
        moveY = axes.at(3);
      } else if (axes.length >= 2 && (Math.abs(axes.at(0)) > 0.15 || Math.abs(axes.at(1)) > 0.15)) {
        moveX = axes.at(0);
        moveY = axes.at(1);
      }
      if (src.gamepad.buttons && src.gamepad.buttons.at(3) && src.gamepad.buttons.at(3).pressed) {
        thumbstickPressed = true;
      }
    }

    if (Math.abs(moveX) > 0.15 || Math.abs(moveY) > 0.15) {
      const wantsSprint = (armSwingEnergy > 1.0 || thumbstickPressed) && STATE.energy > 5;
      STATE.isRunning = wantsSprint;
      const speed = wantsSprint ? 4.3 : (STATE.isCrouching ? 1.15 : 2.15);

      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      camDir.y = 0;
      camDir.normalize();
      const camRight = new THREE.Vector3().crossVectors(camDir, new THREE.Vector3(0, 1, 0));

      const moveVec = new THREE.Vector3()
        .addScaledVector(camDir, -moveY * speed * dt)
        .addScaledVector(camRight, moveX * speed * dt);

      const tryX = playerRig.position.clone().add(new THREE.Vector3(moveVec.x, 0, 0));
      if (!checkPlayerBlocked(tryX)) playerRig.position.x = tryX.x;

      const tryZ = playerRig.position.clone().add(new THREE.Vector3(0, 0, moveVec.z));
      if (!checkPlayerBlocked(tryZ)) playerRig.position.z = tryZ.z;

      playerStepTimer -= dt * speed;
      if (playerStepTimer <= 0) {
        playerStepTimer = 0.85;
        const onSnow = playerRig.position.z > 7.5 || Math.abs(playerRig.position.x) > 9.0;
        const stepType = onSnow ? 'snow_step' : 'wood_step';
        if (wantsSprint) {
          STATE.energy = Math.max(0, STATE.energy - dt * 12);
          emitNoise(playerRig.position, 0.75, stepType);
        } else if (!STATE.isCrouching) {
          emitNoise(playerRig.position, 0.22, stepType);
        }
      }
    } else {
      STATE.isRunning = false;
    }
  }

  if (!STATE.isCrouching) {
    for (const bell of STATE.bells) {
      if (bell.position.distanceTo(headPos) < 0.65) {
        emitNoise(bell.position, 0.95, 'bell');
      }
    }
  }

  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null) continue;

    if (STATE.inCage && !STATE.cageBroken) {
      const lockWorld = new THREE.Vector3(-5.25, 1.0, -4.65);
      if (item.position.distanceTo(lockWorld) < 0.65 && (item.userData.heavy || item.userData.velocity.length() > 1.5)) {
        STATE.cageBroken = true;
        STATE.inCage = false;
        cageDoorGroup.rotation.y = -1.6;
        emitNoise(lockWorld, 0.95, 'metal_clang');
      }
    }

    if (item.position.y > 0.08 || item.userData.velocity.lengthSq() > 0.01) {
      item.userData.velocity.y -= 9.8 * dt;
      item.position.addScaledVector(item.userData.velocity, dt);

      if (item.userData.thrownBySanta && item.position.distanceTo(headPos) < 0.48) {
        STATE.playerHP -= 25;
        STATE.fear = Math.min(100, STATE.fear + 25);
        item.userData.thrownBySanta = false;
        playRealisticSFX('wood_step', 0.9);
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
          emitNoise(item.position, Math.min(0.9, item.userData.mass * 0.35), 'wood_step');
        }
        item.userData.velocity.set(0, 0, 0);
        item.userData.thrownBySanta = false;
      }
    }
  }
}

function checkPlayerBlocked(pos) {
  if (STATE.inCage && !STATE.cageBroken) {
    if (pos.x < -7.5 || pos.x > -6.1 || pos.z < -6.2 || pos.z > -4.8) return true;
  }
  const pBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(pos.x, 1.0, pos.z),
    new THREE.Vector3(0.46, 1.8, 0.46)
  );
  for (const win of STATE.breakables) {
    if (win.userData.broken && win.userData.box.intersectsBox(pBox)) return false;
  }
  for (const wBox of STATE.wallsColliders) {
    if (wBox.intersectsBox(pBox)) return true;
  }
  return false;
}
// ================= ГЛАВНЫЙ ЦИКЛ И ДИАЛОГИ =================
const ambientSantaPhrases = new Array(
  'Где же ты прячешься... ёлке не хватает главного украшения...',
  'Слышу, как стучит твоё маленькое сердце...',
  'Не пытайся открыть ворота, за ними тебе никто не поможет...',
  'Настоящий Дед Мороз заплатит мне дорого за такой редкий подарок...',
  'Бойся сильнее... страх делает тебя идеальным.'
);

const giftBoxEnding = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.8, 1.4),
  new THREE.MeshStandardMaterial({ color: 0x8f0814, side: THREE.BackSide })
);
giftBoxEnding.visible = false;
scene.add(giftBoxEnding);

const clock = new THREE.Clock();
let ambientSpeechTimer = 16;
let heartbeatTimer = 0;

buildWorld();
buildEvilSanta();
setupControllers();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  fireplaceLight.intensity = 2.6 + Math.sin(performance.now() * 0.015) * 0.45;
  treeLight.intensity = 2.1 + Math.cos(performance.now() * 0.01) * 0.25;

  if (snowParticles) {
    const posArr = snowParticles.geometry.attributes.position.array;
    for (let i = 1; i < posArr.length; i += 3) {
      posArr[i] -= dt * 1.25;
      if (posArr[i] < 0) posArr[i] = 10.5;
    }
    snowParticles.geometry.attributes.position.needsUpdate = true;
  }

  updateSubtitles(dt);

  if (STATE.started) {
    const pHead = new THREE.Vector3();
    camera.getWorldPosition(pHead);
    let isHidden = false;
    for (const spot of STATE.hidingSpots) {
      if (spot.containsPoint(pHead)) isHidden = true;
    }

    if (STATE.mode === 'gameplay') {
      if (!STATE.isRunning) STATE.energy = Math.min(100, STATE.energy + dt * 7.0);
      STATE.hunger = Math.max(0, STATE.hunger - dt * 0.8);
      if (STATE.hunger <= 5 && Math.random() < dt * 0.5) {
        emitNoise(playerRig.position, 0.65, 'wood_step');
      }

      const distSanta = santa.root.position.distanceTo(playerRig.position);
      if (!STATE.santaAway && distSanta < 6.5 && !isHidden) {
        STATE.fear = Math.min(100, STATE.fear + dt * 9.0);
      } else {
        STATE.fear = Math.max(10, STATE.fear - dt * 3.0);
      }

      if (STATE.fear > 55) {
        heartbeatTimer -= dt;
        if (heartbeatTimer <= 0) {
          heartbeatTimer = Math.max(0.35, 1.15 - (STATE.fear / 120));
          playRealisticSFX('heartbeat', STATE.fear / 100);
          const session = renderer.xr.getSession();
          if (session) {
            for (const src of session.inputSources) {
              if (src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators.at(0)) {
                src.gamepad.hapticActuators.at(0).pulse(0.65, 65);
              }
            }
          }
        }
      }

      for (const npc of STATE.npcs) {
        if (npc.cooldown > 0) npc.cooldown -= dt;
        const dNpc = npc.pos.distanceTo(playerRig.position);
        if (dNpc < 2.8 && npc.cooldown <= 0) {
          npc.cooldown = 12;
          speakCharacter(npc.role, npc.phrase, npc.pos);
          if (npc.isRescuer) {
            STATE.mode = 'escaped_help';
          }
        }
      }

      if (!STATE.santaAway) {
        ambientSpeechTimer -= dt;
        if (ambientSpeechTimer <= 0) {
          ambientSpeechTimer = 20 + Math.random() * 12;
          const phrase = ambientSantaPhrases.at(Math.floor(Math.random() * ambientSantaPhrases.length));
          speakCharacter('santa', phrase, santa.root.position);
        }
      }

      if (STATE.gateWireCut && STATE.gatePlanksRemoved && STATE.gateUnlocked) {
        gateGroup.leftDoor.rotation.y = THREE.MathUtils.lerp(gateGroup.leftDoor.rotation.y, 1.4, dt * 3);
        gateGroup.rightDoor.rotation.y = THREE.MathUtils.lerp(gateGroup.rightDoor.rotation.y, -1.4, dt * 3);
      }
    } else if (STATE.mode === 'ending_pack') {
      giftBoxEnding.visible = true;
      giftBoxEnding.position.set(pHead.x, pHead.y, pHead.z);
    }

    updateHandsAndPhysics(dt);
    updateEvilSanta(dt, playerRig.position, isHidden, speakCharacter);
    updateWristWatch();
  }

  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});



