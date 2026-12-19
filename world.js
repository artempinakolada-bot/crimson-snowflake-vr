import * as THREE from 'three';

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

export function spawnGrabbable(scene, STATE, kind, pos, mass = 1.0, heavy = false) {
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

export function buildEntireWorld(scene, STATE, refs) {
  const addWall = (x, y, z, w, h, d, mat = MATS.wallpaper, collide = true) => {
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
  };

  const addChandelier = (x, y, z) => {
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
  };

  const addDoor = (hingeX, z, width = 1.5, isHorizontal = true, lockKey = null) => {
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

    STATE.doors.push({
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
    });
  };

  const addWindow = (x, y, z, w, h, d) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MATS.glass);
    pane.position.set(x, y, z);
    pane.userData = {
      broken: false,
      box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w + 0.35, h, d + 0.35))
    };
    scene.add(pane);
    STATE.breakables.push(pane);
  };

  addWall(0, -0.05, 0, 18, 0.1, 15, MATS.woodFloor, false);
  addWall(0, 3.7, 0, 18, 0.16, 15, MATS.woodDark, false);

  const carpet = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.015, 4.5), MATS.redBow);
  carpet.position.set(-2.0, 0.008, -3.8);
  scene.add(carpet);

  addChandelier(-1.5, 3.65, -3.8);
  addChandelier(0, 3.65, 3.8);
  addChandelier(6.4, 3.65, -3.8);

  addWall(0, 1.85, -7.5, 18, 3.7, 0.3);
  addWall(-9, 1.85, 0, 0.3, 3.7, 15);

  addWall(9, 1.85, -4.35, 0.3, 3.7, 6.3);
  addWall(9, 1.85, 4.35, 0.3, 3.7, 6.3);
  addWall(9, 0.45, 0, 0.3, 0.9, 2.4);
  addWall(9, 3.05, 0, 0.3, 1.3, 2.4);
  addWindow(9, 1.6, 0, 0.06, 1.4, 2.3);

  addWall(4.85, 1.85, 7.5, 8.2, 3.7, 0.3);
  addWall(-2.0, 1.85, 7.5, 2.5, 3.7, 0.3);
  addWall(-7.2, 1.85, 7.5, 3.6, 3.7, 0.3);
  addWall(-4.35, 0.45, 7.5, 2.2, 0.9, 0.3);
  addWall(-4.35, 3.05, 7.5, 2.2, 1.3, 0.3);
  addWall(0, 3.05, 7.5, 1.6, 1.3, 0.3);
  addWindow(-4.35, 1.6, 7.5, 2.1, 1.4, 0.06);
  addDoor(-0.75, 7.5, 1.5, true, null);

  addWall(-5.05, 1.85, 0.5, 7.9, 3.7, 0.24);
  addWall(5.05, 1.85, 0.5, 7.9, 3.7, 0.24);
  addWall(0, 3.05, 0.5, 2.3, 1.3, 0.24);

  const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.4, 10), MATS.pine);
  archL.position.set(-1.05, 1.2, 0.5);
  const archR = archL.clone();
  archR.position.x = 1.05;
  const archT = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.3, 10), MATS.pine);
  archT.rotation.z = Math.PI / 2;
  archT.position.set(0, 2.35, 0.5);
  scene.add(archL, archR, archT);

  for (let b = -1; b <= 1; b++) {
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 12), MATS.goldBell);
    bell.position.set(b * 0.65, 2.08, 0.5);
    scene.add(bell);
    STATE.bells.push(bell);
  }

  addWall(4.2, 1.85, 2.1, 0.24, 3.7, 3.2);
  addWall(4.2, 1.85, 6.35, 0.24, 3.7, 2.3);
  addWall(4.2, 3.05, 4.45, 0.24, 1.3, 1.5);
  addDoor(4.2, 3.7, 1.5, false, 'workshopKey');

  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), MATS.snow);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = -0.06;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  const count = 1200;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 65;
    pos[i * 3 + 1] = Math.random() * 12;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 65;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  refs.snowParticles = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xeef5ff, size: 0.065, transparent: true, opacity: 0.85 }));
  scene.add(refs.snowParticles);

  const cx = -6.8, cz = -5.5, w = 1.7, h = 2.15, d = 1.7;
  STATE.wallsColliders.push(
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx, h / 2, cz - d / 2), new THREE.Vector3(w, h, 0.08)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx - w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d)),
    new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx + w / 2, h / 2, cz), new THREE.Vector3(0.08, h, d))
  );
  for (let i = -3; i <= 3; i++) {
    const off = i * 0.23;
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    b1.position.set(cx + off, h / 2, cz - d / 2);
    const b2 = b1.clone();
    b2.position.set(cx - w / 2, h / 2, cz + off);
    const b3 = b1.clone();
    b3.position.set(cx + w / 2, h / 2, cz + off);
    scene.add(b1, b2, b3);
  }
  const cageTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14), MATS.redBow);
  cageTop.position.set(cx, h + 0.04, cz);
  scene.add(cageTop);

  refs.cageDoorGroup.position.set(cx - w / 2, 0, cz + d / 2);
  for (let i = 0; i <= 6; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 8), MATS.rustIron);
    bar.position.set(i * 0.27, h / 2, 0);
    refs.cageDoorGroup.add(bar);
  }
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.08), MATS.goldBell);
  lockBox.position.set(1.55, 1.0, 0.03);
  refs.cageDoorGroup.add(lockBox);
  scene.add(refs.cageDoorGroup);

  addWall(cx + 0.35, 0.38, cz + 1.15, 0.65, 0.76, 0.62, MATS.woodDark, true);
  spawnGrabbable(scene, STATE, 'candlestick', new THREE.Vector3(cx + 0.25, 0.86, cz + 1.05), 2.0, true);

  addWall(-2.5, 1.2, -5.8, 0.9, 2.4, 0.9, MATS.woodDark, true);
  for (let tier = 0; tier < 5; tier++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.35 - tier * 0.22, 1.0, 16), MATS.pine);
    cone.position.set(-2.5, 0.8 + tier * 0.54, -5.8);
    scene.add(cone);
  }

  addWall(7.5, 0.75, -6.8, 2.0, 1.5, 0.82, MATS.brick, true);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xff5500 }));
  flame.position.set(7.5, 0.38, -6.5);
  scene.add(flame);

  addWall(3.2, 0.42, -3.5, 2.0, 0.84, 1.1, MATS.woodDark, true);
  spawnGrabbable(scene, STATE, 'mandarin', new THREE.Vector3(2.7, 0.88, -3.35), 0.2, false);
  spawnGrabbable(scene, STATE, 'iceKey', new THREE.Vector3(3.72, 0.92, -3.5), 1.4, false);
  spawnGrabbable(scene, STATE, 'workshopKey', new THREE.Vector3(3.35, 0.88, -3.75), 0.4, false);
  spawnGrabbable(scene, STATE, 'chair', new THREE.Vector3(1.85, 0.45, -3.5), 4.5, true);
  spawnGrabbable(scene, STATE, 'crowbar', new THREE.Vector3(7.6, 0.45, -2.5), 3.2, true);
  spawnGrabbable(scene, STATE, 'pliers', new THREE.Vector3(-7.4, 0.85, 2.2), 1.1, false);
  spawnGrabbable(scene, STATE, 'darkRelic', new THREE.Vector3(7.8, 0.2, 5.8), 1.5, false);

  STATE.hidingSpots.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(-7.6, 1.15, 4.0), new THREE.Vector3(1.1, 2.2, 0.78)));

  const elfCoat = new THREE.MeshStandardMaterial({ color: 0x197a2d, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.6 });
  const phrases = new Array(
    'Тише! Он за дверью! Ключ от ворот заморожен в льдине на столе!',
    'Когда он злится на шестой раз, он съедает нас и превращается в чудовище!',
    'Беги к воротам, срежь провод кусачками, сбей доски ломом и открой замок!'
  );
  for (let e = 0; e < 3; e++) {
    const elf = new THREE.Group();
    const ex = 6.8 + (e - 1) * 0.65;
    elf.position.set(ex, 0, 4.5);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.44, 10), elfCoat);
    body.position.y = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 12), skin);
    head.position.y = 0.52;
    elf.add(body, head);
    scene.add(elf);
    refs.elvesGroup.push(elf);
    STATE.npcs.push({ role: 'elf', pos: new THREE.Vector3(ex, 0, 4.5), phrase: phrases[e], cooldown: 0, isRescuer: false });
  }

  addWall(0, 1.6, -11, 28.4, 3.2, 0.35, MATS.brick, true);
  addWall(-14, 1.6, 1.5, 0.35, 3.2, 25.4, MATS.brick, true);
  addWall(14, 1.6, 1.5, 0.35, 3.2, 25.4, MATS.brick, true);
  addWall(-8.1, 1.6, 14, 12.2, 3.2, 0.35, MATS.brick, true);
  addWall(8.1, 1.6, 14, 12.2, 3.2, 0.35, MATS.brick, true);

  refs.gateGroup.leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.8, 0.2), MATS.rustIron);
  refs.gateGroup.leftDoor.position.set(-0.98, 1.4, 14);
  refs.gateGroup.rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.8, 0.2), MATS.rustIron);
  refs.gateGroup.rightDoor.position.set(0.98, 1.4, 14);
  refs.gateGroup.wireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff })
  );
  refs.gateGroup.wireMesh.rotation.z = Math.PI / 2;
  refs.gateGroup.wireMesh.position.set(0, 1.55, 13.82);

  refs.gateGroup.planksMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.1), MATS.woodDark);
  refs.gateGroup.planksMesh.position.set(0, 1.15, 13.78);

  refs.gateGroup.lockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 0.14), MATS.goldBell);
  refs.gateGroup.lockMesh.position.set(0, 0.85, 13.76);

  scene.add(
    refs.gateGroup.leftDoor,
    refs.gateGroup.rightDoor,
    refs.gateGroup.wireMesh,
    refs.gateGroup.planksMesh,
    refs.gateGroup.lockMesh
  );

  const road = new THREE.Mesh(new THREE.BoxGeometry(85, 0.05, 9.0), MATS.asphalt);
  road.position.set(0, -0.04, 19.5);
  scene.add(road);

  const warmWinMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
  for (const h of new Array({ x: -13, z: 29, c: 0x3b4d63 }, { x: 0, z: 30, c: 0x5c4738 }, { x: 13, z: 29, c: 0x3d5445 })) {
    const house = new THREE.Group();
    house.position.set(h.x, 0, h.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.2, 6.5), new THREE.MeshStandardMaterial({ color: h.c }));
    body.position.y = 2.1;
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.1), warmWinMat);
    win.position.set(0, 2.0, -3.26);
    house.add(body, win);
    scene.add(house);
  }

  for (const c of new Array({ x: -6.0, z: 18.2, col: 0x1e3b6e }, { x: 6.8, z: 21.0, col: 0x7a1c1c })) {
    const car = new THREE.Group();
    car.position.set(c.x, 0, c.z);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.75, 1.75), new THREE.MeshStandardMaterial({ color: c.col, metalness: 0.6 }));
    chassis.position.y = 0.62;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 1.55), new THREE.MeshStandardMaterial({ color: c.col, metalness: 0.6 }));
    cabin.position.set(-0.15, 1.28, 0);
    const carLight = new THREE.PointLight(0xfff2cc, 2.2, 12);
    carLight.position.set(2.4, 0.8, 0);
    car.add(chassis, cabin, carLight);
    scene.add(car);
  }

  for (const n of new Array(
    { x: -4.2, z: 17.5, role: 'neighbor_man', text: 'Эй, парень! Садись в машину, я вызываю полицию!' },
    { x: 5.5, z: 22.0, role: 'neighbor_woman', text: 'Иди скорее в наш дом, мы в безопасности!' }
  )) {
    const npc = new THREE.Group();
    npc.position.set(n.x, 0, n.z);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.05, 12), new THREE.MeshStandardMaterial({ color: 0x243b55 }));
    torso.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), skin);
    head.position.y = 1.65;
    npc.add(torso, head);
    scene.add(npc);
    STATE.npcs.push({ role: n.role, pos: new THREE.Vector3(n.x, 0, n.z), phrase: n.text, cooldown: 0, isRescuer: true });
  }
}
