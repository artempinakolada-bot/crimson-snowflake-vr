import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { findPathAStar } from './pathfinding.js';
import { MATS, buildEntireWorld } from './world.js';

export const STATE = {
  started: false,
  mode: 'intro_cutscene',
  introTimer: 0,
  inCage: true,
  cageBroken: false,
  captureCount: 0,
  energy: 100,
  hunger: 100,
  fear: 15,
  isRunning: false,
  isCrouching: false,
  hasWorkshopKey: false,
  gateWireCut: false,
  gatePlanksRemoved: false,
  iceKeyMelted: false,
  gateUnlocked: false,
  wallsColliders: new Array(),
  doors: new Array(),
  grabbables: new Array(),
  breakables: new Array(),
  bells: new Array(),
  hidingSpots: new Array(),
  npcs: new Array(),
  lastNoisePos: null,
  lastNoiseLevel: 0,
  lastNoiseTime: 0,
  santaAway: false,
  santaAwayTimer: 0
};

const refs = {
  cageDoorGroup: new THREE.Group(),
  gateGroup: { wireMesh: null, planksMesh: null, lockMesh: null, leftDoor: null, rightDoor: null },
  snowParticles: null,
  elvesGroup: new Array()
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040710);
scene.fog = new THREE.FogExp2(0x060914, 0.022);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 130);
const playerRig = new THREE.Group();
playerRig.position.set(1.8, 1.5, 10.5);
playerRig.add(camera);
scene.add(playerRig);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

document.getElementById('vr-btn-container').appendChild(VRButton.createButton(renderer));

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let pinkBuf = null;
function getNoise() {
  if (pinkBuf) return pinkBuf;
  const len = audioCtx.sampleRate * 2;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
  }
  pinkBuf = buf;
  return buf;
}

function playSFX(type, intensity = 0.6) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  if (type === 'snow_step' || type === 'wood_step') {
    const src = audioCtx.createBufferSource();
    src.buffer = getNoise();
    const f = audioCtx.createBiquadFilter();
    f.type = type === 'snow_step' ? 'highpass' : 'lowpass';
    f.frequency.value = type === 'snow_step' ? 1900 : 185;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(f);
    f.connect(g);
    g.connect(audioCtx.destination);
    src.start(now, Math.random() * 1.1, 0.16);
  } else if (type === 'breath_rasp') {
    const src = audioCtx.createBufferSource();
    src.buffer = getNoise();
    const f = audioCtx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 390;
    f.Q.value = 2.8;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.38 * intensity, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(f);
    f.connect(g);
    g.connect(audioCtx.destination);
    src.start(now, 0.15, 0.9);
  } else {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type === 'bell' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(type === 'bell' ? 1400 : 115, now);
    osc.frequency.exponentialRampToValueAtTime(type === 'bell' ? 920 : 34, now + 0.24);
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}

function emitNoise(pos, level, type = 'wood_step') {
  if (level > STATE.lastNoiseLevel || performance.now() - STATE.lastNoiseTime > 1100) {
    STATE.lastNoisePos = pos.clone();
    STATE.lastNoiseLevel = level;
    STATE.lastNoiseTime = performance.now();
  }
  playSFX(type, level);
}

const subCanvas = document.createElement('canvas');
subCanvas.width = 1024;
subCanvas.height = 192;
const subCtx = subCanvas.getContext('2d');
const subTex = new THREE.CanvasTexture(subCanvas);
const subSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: subTex, transparent: true }));
subSprite.scale.set(2.5, 0.48, 1);
subSprite.visible = false;
scene.add(subSprite);
let subTimer = 0;

function speak(role, text, anchorPos) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (role === 'santa') playSFX('breath_rasp', 0.85);

  const now = audioCtx.currentTime;
  const sylls = Math.min(16, Math.max(4, Math.floor(text.length / 3)));
  const pitch = role === 'santa' ? 56 : (role === 'elf' ? 340 : 135);
  for (let s = 0; s < sylls; s++) {
    const t0 = now + s * 0.14;
    const osc = audioCtx.createOscillator();
    osc.type = role === 'elf' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(pitch * (0.9 + Math.sin(s) * 0.15), t0);
    const f = audioCtx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(role === 'santa' ? 380 : 950, t0);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.26, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
    osc.connect(f);
    f.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.12);
  }

  if (anchorPos) {
    subSprite.position.set(anchorPos.x, anchorPos.y + 2.3, anchorPos.z);
    subSprite.visible = true;
    subTimer = 4.0;
    subCtx.clearRect(0, 0, 1024, 192);
    subCtx.fillStyle = 'rgba(8, 5, 10, 0.86)';
    subCtx.fillRect(20, 20, 984, 152);
    subCtx.strokeStyle = role === 'santa' ? '#aa1111' : (role === 'elf' ? '#22aa44' : '#4499ff');
    subCtx.lineWidth = 4;
    subCtx.strokeRect(20, 20, 984, 152);
    subCtx.fillStyle = role === 'santa' ? '#ff4444' : (role === 'elf' ? '#66ff88' : '#77ccff');
    subCtx.font = 'bold 28px sans-serif';
    subCtx.fillText(role === 'santa' ? 'ДЕД МОРОЗ:' : (role === 'elf' ? 'ЭЛЬФ:' : 'СОСЕД:'), 44, 66);
    subCtx.fillStyle = '#f5f0f0';
    subCtx.font = '25px sans-serif';
    subCtx.fillText(text.slice(0, 58), 44, 114);
    subTex.needsUpdate = true;
  }
}

function startApp() {
  STATE.started = true;
  document.getElementById('warning-screen').style.display = 'none';
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
renderer.xr.addEventListener('sessionstart', startApp);
document.getElementById('accept-btn').addEventListener('click', startApp);

scene.add(new THREE.HemisphereLight(0x526b9c, 0x2e1d14, 0.9));
const moon = new THREE.DirectionalLight(0x88aae6, 0.8);
moon.position.set(18, 30, 16);
scene.add(moon);
const pLight1 = new THREE.PointLight(0xffe8c2, 3.0, 18);
pLight1.position.set(-1.5, 3.3, -3.8);
const pLight2 = new THREE.PointLight(0xffe8c2, 2.6, 16);
pLight2.position.set(0, 3.3, 3.8);
scene.add(pLight1, pLight2);
// ================= МОДЕЛЬ ДЕДА МОРОЗА (ЛИЦОМ ВПЕРЁД + A* НАВИГАЦИЯ) =================
const santa = {
  root: new THREE.Group(),
  bodyPivot: new THREE.Group(),
  head: new THREE.Group(),
  eyeL: null,
  eyeR: null,
  coat: null,
  armL: new THREE.Group(),
  armR: new THREE.Group(),
  legL: new THREE.Group(),
  legR: new THREE.Group(),
  state: 'patrol',
  path: new Array(),
  pathTimer: 0,
  animTime: 0,
  stepTimer: 0,
  waypoints: new Array(
    new THREE.Vector3(-4.6, 0, -4.5),
    new THREE.Vector3(2.8, 0, -4.5),
    new THREE.Vector3(0.0, 0, 2.8),
    new THREE.Vector3(-5.0, 0, 4.0)
  ),
  wpIndex: 0,
  awayTimer: 110,
  monsterTimer: 0
};

function buildSantaModel() {
  const fur = new THREE.MeshStandardMaterial({ color: 0xbcb6ad, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8f5246, roughness: 0.68 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.4 });
  const sclera = new THREE.MeshBasicMaterial({ color: 0xe6f2d8 });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x020202 });

  const makeLeg = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.9, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.9, 12), boot);
    m.position.y = -0.45;
    g.add(m);
    return g;
  };
  santa.legL = makeLeg(-0.2);
  santa.legR = makeLeg(0.2);

  santa.coat = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.42, 1.05, 16), MATS.santaCoat);
  santa.coat.position.y = 1.4;

  // Голова смотрит строго по оси +Z (вперёд по направлению lookAt)
  santa.head.position.set(0, 2.08, 0.08);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 18), skin);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skin);
  nose.position.set(0, 0, 0.22);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 14), fur);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.24, 0.14);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.5, 14), MATS.santaCoat);
  hat.position.set(0, 0.34, -0.02);
  hat.rotation.x = -0.25;

  const makeEye = (ex) => {
    const p = new THREE.Group();
    p.position.set(ex, 0.05, 0.19);
    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), sclera);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), pupil);
    pu.position.z = 0.023;
    p.add(eb, pu);
    return p;
  };
  santa.eyeL = makeEye(-0.07);
  santa.eyeR = makeEye(0.07);
  santa.head.add(skull, nose, beard, hat, santa.eyeL, santa.eyeR);

  const makeArm = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 1.82, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 12), MATS.santaCoat);
    m.position.y = -0.34;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 6), MATS.monsterSkin);
    claw.rotation.x = Math.PI;
    claw.position.y = -0.78;
    g.add(m, claw);
    return g;
  };
  santa.armL = makeArm(-0.38);
  santa.armR = makeArm(0.38);

  santa.bodyPivot.add(santa.legL, santa.legR, santa.coat, santa.head, santa.armL, santa.armR);
  santa.root.add(santa.bodyPivot);
  santa.root.position.set(0, 0, 9.2);
  scene.add(santa.root);
}

function updateSantaAI(dt, playerPos, isHidden) {
  santa.animTime += dt;

  // 1. Предыстория от 3-го лица (несёт игрока в клетку)
  if (STATE.mode === 'intro_cutscene') {
    STATE.introTimer += dt;
    const t = Math.min(1, STATE.introTimer / 7.0);
    santa.root.position.lerpVectors(new THREE.Vector3(0, 0, 8.8), new THREE.Vector3(-4.8, 0, -4.6), t);
    santa.root.lookAt(-6.8, 0, -5.5);
    playerRig.position.set(THREE.MathUtils.lerp(1.8, -3.5, t), 1.6, THREE.MathUtils.lerp(10.0, -3.5, t));
    camera.lookAt(santa.root.position.x, 1.4, santa.root.position.z);

    const s = santa.animTime * 5.5;
    santa.legL.rotation.x = Math.sin(s) * 0.45;
    santa.legR.rotation.x = -Math.sin(s) * 0.45;
    santa.armR.rotation.x = -2.0;

    if (STATE.introTimer > 0.8 && STATE.introTimer < 1.1) {
      speak('santa', 'Тише... скоро ты станешь самым дорогим подарком под моей ёлкой.', santa.root.position);
    }
    if (STATE.introTimer >= 7.2) {
      playerRig.position.set(-6.8, 0, -5.5);
      STATE.mode = 'gameplay';
      STATE.inCage = true;
      STATE.cageBroken = false;
      refs.cageDoorGroup.rotation.y = 0;
      santa.armR.rotation.x = 0;
      santa.root.position.set(-4.6, 0, -4.5);
      speak('santa', 'Сиди в клетке. Я слышу каждый твой вздох.', santa.root.position);
    }
    return;
  }

  // 2. Унос пойманного игрока обратно в клетку (1..5 раз)
  if (STATE.mode === 'carried_to_cage') {
    const shoulder = new THREE.Vector3(0.4, 1.5, -0.1);
    santa.root.localToWorld(shoulder);
    playerRig.position.set(shoulder.x, shoulder.y - 1.3, shoulder.z);
    santa.armR.rotation.x = -2.2;

    const targetCage = new THREE.Vector3(-4.9, 0, -4.6);
    santa.pathTimer -= dt;
    if (santa.pathTimer <= 0) {
      santa.pathTimer = 0.5;
      santa.path = findPathAStar(santa.root.position, targetCage, STATE.wallsColliders);
    }
    if (santa.path.length > 0 && santa.root.position.distanceTo(targetCage) > 0.65) {
      const nextPt = santa.path.at(0);
      const stepDir = new THREE.Vector3().subVectors(nextPt, santa.root.position).setY(0);
      if (stepDir.length() < 0.4) {
        santa.path.shift();
      } else {
        stepDir.normalize();
        santa.root.position.addScaledVector(stepDir, 2.3 * dt);
        santa.root.lookAt(santa.root.position.x + stepDir.x, 0, santa.root.position.z + stepDir.z);
      }
      const s = santa.animTime * 6.5;
      santa.legL.rotation.x = Math.sin(s) * 0.5;
      santa.legR.rotation.x = -Math.sin(s) * 0.5;
    } else {
      playerRig.position.set(-6.8, 0, -5.5);
      STATE.inCage = true;
      STATE.cageBroken = false;
      refs.cageDoorGroup.rotation.y = 0;
      santa.armR.rotation.x = 0;
      STATE.mode = 'gameplay';
      santa.state = 'patrol';
      speak('santa', 'Попался... на шестой раз я заколочу тебя в коробку.', santa.root.position);
    }
    return;
  }

  // 3. Секретная концовка: пожирание эльфов, почернение, удлинение и уход в лес
  if (STATE.mode === 'ending_monster') {
    santa.monsterTimer += dt;
    santa.coat.material = MATS.monsterSkin;
    const grow = Math.min(1, santa.monsterTimer / 4.5);
    santa.root.scale.set(1 + grow * 0.25, 1 + grow * 0.85, 1 + grow * 0.25);
    santa.armL.scale.set(0.85, 1 + grow * 1.4, 0.85);
    santa.armR.scale.set(0.85, 1 + grow * 1.4, 0.85);
    refs.elvesGroup.forEach((elf, i) => {
      if (santa.monsterTimer > i * 1.1) elf.visible = false;
    });
    if (santa.monsterTimer > 5.0) {
      santa.root.position.z += dt * 3.0;
      santa.root.lookAt(santa.root.position.x, 0, santa.root.position.z + 2);
    }
    return;
  }

  if (STATE.mode !== 'gameplay') return;

  // Уход за новыми детьми на 20 минут (1200 сек)
  if (!STATE.santaAway) {
    santa.awayTimer -= dt;
    if (santa.awayTimer <= 0 && santa.state === 'patrol') {
      STATE.santaAway = true;
      STATE.santaAwayTimer = 1200;
      speak('santa', 'Я улетаю за другими детьми... не пытайся сбежать.', santa.root.position);
    }
  } else {
    STATE.santaAwayTimer -= dt;
    santa.root.position.y += dt * 4.0;
    const loud = STATE.lastNoiseLevel >= 0.95 && (performance.now() - STATE.lastNoiseTime < 1500);
    if (STATE.santaAwayTimer <= 0 || loud) {
      STATE.santaAway = false;
      santa.awayTimer = 180;
      santa.root.position.set(0, 0, 8.5);
      speak('santa', loud ? 'Я слышал звон стекла! Я вернулся!' : 'Я привёз новых детей. Пора проверить дом.', santa.root.position);
    }
    return;
  }

  // Автооткрытие незапертых дверей на пути Деда Мороза
  for (const door of STATE.doors) {
    if (!door.isOpen && !door.lockKey && door.handleWorld.distanceTo(santa.root.position) < 1.9) {
      door.isOpen = true;
      door.targetAngle = -1.45;
      door.collider.makeEmpty();
      playSFX('wood_step', 0.5);
    }
  }

  const dist = santa.root.position.distanceTo(playerPos);
  const canSee = !STATE.inCage && !isHidden && dist < 13.0;
  const heard = !STATE.inCage && STATE.lastNoisePos && (performance.now() - STATE.lastNoiseTime < 3500) &&
    santa.root.position.distanceTo(STATE.lastNoisePos) < (STATE.lastNoiseLevel * 16);

  if (canSee) {
    santa.state = 'chase';
    santa.eyeL.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
    santa.eyeR.lookAt(playerPos.x, playerPos.y + 1.4, playerPos.z);
  } else if (heard && santa.state === 'patrol') {
    santa.state = 'investigate';
  }

  let speed = 1.5;
  let goal = santa.waypoints.at(santa.wpIndex);

  if (santa.state === 'chase') {
    goal = playerPos.clone();
    speed = 2.35;
    if (dist <= 1.38) {
      STATE.captureCount += 1;
      if (STATE.captureCount >= 6) {
        STATE.mode = 'ending_pack';
        speak('santa', 'Шестой раз! Моё терпение кончилось — я запакую тебя навсегда!', santa.root.position);
      } else {
        STATE.mode = 'carried_to_cage';
        speak('santa', `Попался в ${STATE.captureCount}-й раз! Обратно в клетку!`, santa.root.position);
      }
      return;
    }
  } else if (santa.state === 'investigate' && STATE.lastNoisePos) {
    goal = STATE.lastNoisePos.clone();
    speed = 1.85;
    if (dist < 1.3 || santa.root.position.distanceTo(goal) < 1.1) santa.state = 'patrol';
  } else {
    if (santa.root.position.distanceTo(goal) < 1.1) {
      santa.wpIndex = (santa.wpIndex + 1) % santa.waypoints.length;
    }
  }

  // Построение пути A* в обход всех стен и мебели!
  santa.pathTimer -= dt;
  if (santa.pathTimer <= 0 || santa.path.length === 0) {
    santa.pathTimer = 0.45;
    santa.path = findPathAStar(santa.root.position, goal, STATE.wallsColliders);
  }

  if (santa.path.length > 0) {
    const nextPt = santa.path.at(0);
    const moveVec = new THREE.Vector3().subVectors(nextPt, santa.root.position).setY(0);
    if (moveVec.length() < 0.35) {
      santa.path.shift();
    } else {
      moveVec.normalize();
      santa.root.position.addScaledVector(moveVec, speed * dt);
      // Всегда поворачивается строго лицом по направлению движения!
      santa.root.lookAt(santa.root.position.x + moveVec.x, 0, santa.root.position.z + moveVec.z);

      santa.stepTimer -= dt * speed;
      if (santa.stepTimer <= 0) {
        santa.stepTimer = 0.85;
        playSFX(santa.root.position.z > 7.5 ? 'snow_step' : 'wood_step', 0.45);
      }
    }
  }

  const stride = santa.animTime * (speed * 3.4);
  santa.legL.rotation.x = Math.sin(stride) * 0.48;
  santa.legR.rotation.x = -Math.sin(stride) * 0.48;
  santa.armL.rotation.x = -Math.sin(stride) * 0.35;
  santa.armR.rotation.x = Math.sin(stride) * 0.35;
  santa.head.rotation.z = santa.state === 'chase' ? 0.25 : 0.06;
}
const controllers = new Array();
const heldByHand = new Array(null, null);
const prevHandPos = new Array(new THREE.Vector3(), new THREE.Vector3());
const handVel = new Array(new THREE.Vector3(), new THREE.Vector3());
let pStepTimer = 0;

function setupHands() {
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a88f, roughness: 0.62 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x203047, roughness: 0.85 });
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    playerRig.add(ctrl);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.095), skin);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 12), sleeve);
    arm.rotation.x = Math.PI / 2;
    arm.position.z = 0.14;
    ctrl.add(palm, arm);

    if (i === 0) {
      const spot = new THREE.SpotLight(0xfff6e0, 4.5, 24, Math.PI / 5.2, 0.42, 1.1);
      const tgt = new THREE.Object3D();
      tgt.position.set(0, 0, -5);
      ctrl.add(spot, tgt);
      spot.target = tgt;
    }

    ctrl.addEventListener('selectstart', () => grabOrUse(i));
    ctrl.addEventListener('squeezestart', () => grabOrUse(i));
    ctrl.addEventListener('selectend', () => dropItem(i));
    ctrl.addEventListener('squeezeend', () => dropItem(i));
    controllers.push(ctrl);
  }
}

function grabOrUse(idx) {
  if (heldByHand.at(idx)) return;
  const hPos = new THREE.Vector3();
  controllers.at(idx).getWorldPosition(hPos);

  for (const door of STATE.doors) {
    if (door.handleWorld.distanceTo(hPos) < 0.75) {
      if (door.lockKey === 'workshopKey' && !STATE.hasWorkshopKey) {
        playSFX('wood_step', 0.6);
        return;
      }
      door.isOpen = !door.isOpen;
      door.targetAngle = door.isOpen ? -1.45 : 0;
      if (door.isOpen) door.collider.makeEmpty();
      else {
        door.collider.setFromCenterAndSize(
          new THREE.Vector3(door.isHorizontal ? door.hingeX + door.width / 2 : door.hingeX, 1.175, door.isHorizontal ? door.z : door.z + door.width / 2),
          new THREE.Vector3(door.isHorizontal ? door.width : 0.18, 2.35, door.isHorizontal ? 0.18 : door.width)
        );
      }
      emitNoise(door.handleWorld, 0.4, 'wood_step');
      return;
    }
  }

  let best = null;
  let bestD = 0.82;
  for (const item of STATE.grabbables) {
    if (!item.visible || item.userData.grabbedBy !== null) continue;
    const d = item.position.distanceTo(hPos);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  if (best) {
    heldByHand[idx] = best;
    best.userData.grabbedBy = idx;
    best.userData.velocity.set(0, 0, 0);
    if (best.userData.kind === 'workshopKey') {
      STATE.hasWorkshopKey = true;
      playSFX('bell', 0.5);
    }
    if (best.userData.kind === 'darkRelic' && STATE.mode === 'gameplay') {
      STATE.mode = 'ending_monster';
      STATE.santaAway = false;
      santa.root.position.set(6.5, 0, 3.0);
      speak('santa', 'Время ужина... маленькие помощники больше не нужны...', santa.root.position);
    }
  }
}

function dropItem(idx) {
  const item = heldByHand.at(idx);
  if (!item) return;
  heldByHand[idx] = null;
  item.userData.grabbedBy = null;
  item.userData.velocity.copy(handVel.at(idx)).multiplyScalar(1.2 / item.userData.mass);
}

function checkBlocked(pos) {
  if (STATE.inCage && !STATE.cageBroken) {
    if (pos.x < -7.5 || pos.x > -6.1 || pos.z < -6.2 || pos.z > -4.8) return true;
  }
  const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(pos.x, 1.0, pos.z), new THREE.Vector3(0.46, 1.8, 0.46));
  for (const win of STATE.breakables) {
    if (win.userData.broken && win.userData.box.intersectsBox(box)) return false;
  }
  for (const w of STATE.wallsColliders) {
    if (!w.isEmpty() && w.intersectsBox(box)) return true;
  }
  return false;
}

const giftBoxEnding = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.8, 1.4),
  new THREE.MeshStandardMaterial({ color: 0x8f0814, side: THREE.BackSide })
);
giftBoxEnding.visible = false;
scene.add(giftBoxEnding);

buildEntireWorld(scene, STATE, refs);
buildSantaModel();
setupHands();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  if (subTimer > 0) {
    subTimer -= dt;
    if (subTimer <= 0) subSprite.visible = false;
  }

  for (const door of STATE.doors) {
    door.pivot.rotation.y = THREE.MathUtils.lerp(door.pivot.rotation.y, door.targetAngle, dt * 7);
  }

  if (refs.snowParticles) {
    const arr = refs.snowParticles.geometry.attributes.position.array;
    for (let i = 1; i < arr.length; i += 3) {
      arr[i] -= dt * 1.25;
      if (arr[i] < 0) arr[i] = 10.5;
    }
    refs.snowParticles.geometry.attributes.position.needsUpdate = true;
  }

  if (STATE.started) {
    const headPos = new THREE.Vector3();
    camera.getWorldPosition(headPos);
    STATE.isCrouching = headPos.y < 1.15;

    let isHidden = false;
    for (const spot of STATE.hidingSpots) {
      if (spot.containsPoint(headPos)) isHidden = true;
    }

    if (STATE.mode === 'gameplay') {
      const h0 = new THREE.Vector3();
      const h1 = new THREE.Vector3();
      if (controllers.at(0)) controllers.at(0).getWorldPosition(h0);
      if (controllers.at(1)) controllers.at(1).getWorldPosition(h1);

      for (const item of STATE.grabbables) {
        if (!item.userData.hoverRing) continue;
        const near = item.visible && item.userData.grabbedBy === null &&
          (item.position.distanceTo(h0) < 0.82 || item.position.distanceTo(h1) < 0.82);
        item.userData.hoverRing.visible = near;
        if (near) item.userData.hoverRing.lookAt(headPos);
      }

      let swing = 0;
      for (let i = 0; i < 2; i++) {
        const ctrl = controllers.at(i);
        if (!ctrl) continue;
        const p = new THREE.Vector3();
        ctrl.getWorldPosition(p);
        if (dt > 0) {
          handVel.at(i).subVectors(p, prevHandPos.at(i)).divideScalar(dt);
          swing += handVel.at(i).length();
        }
        prevHandPos.at(i).copy(p);

        const it = heldByHand.at(i);
        if (it) {
          it.position.lerp(p, Math.min(1, dt * 18));
          if (STATE.inCage && !STATE.cageBroken && it.userData.heavy && it.position.distanceTo(new THREE.Vector3(-5.25, 1.0, -4.65)) < 0.7) {
            STATE.cageBroken = true;
            STATE.inCage = false;
            refs.cageDoorGroup.rotation.y = -1.6;
            emitNoise(it.position, 0.95, 'wood_step');
          }
          if (it.userData.kind === 'iceKey' && !it.userData.isMelted && it.position.distanceTo(new THREE.Vector3(7.5, 0.4, -6.5)) < 1.1) {
            it.userData.isMelted = true;
            STATE.iceKeyMelted = true;
            if (it.userData.iceBlock) it.userData.iceBlock.visible = false;
            playSFX('bell', 0.6);
          }
          if (it.position.distanceTo(new THREE.Vector3(0, 1.2, 13.8)) < 1.35) {
            if (it.userData.kind === 'pliers' && !STATE.gateWireCut) {
              STATE.gateWireCut = true;
              refs.gateGroup.wireMesh.visible = false;
            }
            if (it.userData.kind === 'crowbar' && !STATE.gatePlanksRemoved) {
              STATE.gatePlanksRemoved = true;
              refs.gateGroup.planksMesh.visible = false;
            }
            if (it.userData.kind === 'iceKey' && it.userData.isMelted && !STATE.gateUnlocked) {
              STATE.gateUnlocked = true;
              refs.gateGroup.lockMesh.visible = false;
            }
          }
        }
      }

      const session = renderer.xr.getSession();
      if (session && session.inputSources) {
        let mx = 0, my = 0, btn = false;
        for (const src of session.inputSources) {
          if (!src.gamepad) continue;
          const ax = src.gamepad.axes;
          if (ax.length >= 4 && (Math.abs(ax.at(2)) > 0.15 || Math.abs(ax.at(3)) > 0.15)) {
            mx = ax.at(2);
            my = ax.at(3);
          } else if (ax.length >= 2 && (Math.abs(ax.at(0)) > 0.15 || Math.abs(ax.at(1)) > 0.15)) {
            mx = ax.at(0);
            my = ax.at(1);
          }
          if (src.gamepad.buttons && src.gamepad.buttons.at(3) && src.gamepad.buttons.at(3).pressed) btn = true;
        }
        if (Math.abs(mx) > 0.15 || Math.abs(my) > 0.15) {
          const sprint = (swing > 0.95 || btn) && STATE.energy > 5;
          const spd = sprint ? 4.4 : (STATE.isCrouching ? 1.2 : 2.2);
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          dir.y = 0;
          dir.normalize();
          const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
          const mv = new THREE.Vector3().addScaledVector(dir, -my * spd * dt).addScaledVector(right, mx * spd * dt);
          const tx = playerRig.position.clone().add(new THREE.Vector3(mv.x, 0, 0));
          if (!checkBlocked(tx)) playerRig.position.x = tx.x;
          const tz = playerRig.position.clone().add(new THREE.Vector3(0, 0, mv.z));
          if (!checkBlocked(tz)) playerRig.position.z = tz.z;

          pStepTimer -= dt * spd;
          if (pStepTimer <= 0) {
            pStepTimer = 0.85;
            emitNoise(playerRig.position, sprint ? 0.75 : 0.22, playerRig.position.z > 7.5 ? 'snow_step' : 'wood_step');
          }
        }
      }

      for (const npc of STATE.npcs) {
        if (npc.cooldown > 0) npc.cooldown -= dt;
        if (npc.pos.distanceTo(playerRig.position) < 2.8 && npc.cooldown <= 0) {
          npc.cooldown = 10;
          speak(npc.role, npc.phrase, npc.pos);
          if (npc.isRescuer) STATE.mode = 'escaped_help';
        }
      }

      if (STATE.gateWireCut && STATE.gatePlanksRemoved && STATE.gateUnlocked) {
        refs.gateGroup.leftDoor.rotation.y = THREE.MathUtils.lerp(refs.gateGroup.leftDoor.rotation.y, 1.4, dt * 3);
refs.gateGroup.rightDoor.rotation.y = THREE.MathUtils.lerp(refs.gateGroup.rightDoor.rotation.y, -1.4, dt * 3);
}
} else if (STATE.mode === 'ending_pack') {
giftBoxEnding.visible = true;
giftBoxEnding.position.set(headPos.x, headPos.y, headPos.z);
}
updateSantaAI(dt, playerRig.position, isHidden);
}
renderer.render(scene, camera);
});
