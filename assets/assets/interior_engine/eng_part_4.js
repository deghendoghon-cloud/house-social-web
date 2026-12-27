import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { api, state, canvas, hud, errEl, PALETTE, selectable, gltfLoader, gltfCache, activeTvVideos, activeTvTextures, _texCache, LONG_PRESS_MS } from './eng_state.js';

api.buildWallImage = function(node) {
  const g = new THREE.Group();
  g.position.set(node.x || 0, node.y || 0, node.z || 0);
  if (node.rotY) g.rotation.y = node.rotY;
  const W = node.w || 60;
  const H = node.h || 50;
  const meta = node.meta || {};
  const frameKind = meta.frame || 'thin';
  const shape = meta.shape || 'rect_h';
  const frameColors = {
    none: null,
    thin: 0x37474f,
    wood: 0x5d4037,
    gold: 0xc9a227,
    passepartout: 0xeceff1,
    polaroid: 0xfafafa,
  };
  const fc = frameColors[frameKind];
  if (fc != null && frameKind !== 'none') {
    const scale = frameKind === 'polaroid' ? 1.18 : (frameKind === 'passepartout' ? 1.22 : 1.1);
    const depth = frameKind === 'wood' ? 7 : 5;
    const frame = api.boxMesh(W * scale, H * (frameKind === 'polaroid' ? scale + 0.08 : scale), depth, fc, {
      round: shape === 'round' ? Math.min(W, H) * 0.45 : 4,
      edges: false,
      roughness: frameKind === 'gold' ? 0.35 : 0.55,
      metalness: frameKind === 'gold' ? 0.45 : 0.05,
    });
    g.add(frame);
  }
  const plate = api.boxMesh(W, H, 3, api.hexColor(node.colorHex, 0xfafafa), {
    round: shape === 'round' ? Math.min(W, H) * 0.48 : 2,
    edges: false,
    roughness: 0.9,
  });
  plate.position.z = 2;
  g.add(plate);
  // نوار تزئینی اگر عکس نباشد
  if (!meta.photoContentId) {
    const accent = api.boxMesh(W * 0.7, H * 0.08, 1, 0x90a4ae, {
      edges: false,
      round: 1,
    });
    accent.position.set(0, H * 0.25, 3);
    g.add(accent);
  }
  g.userData.selectable = true;
  g.userData.nodeId = node.id;
  g.userData.sourceId = node.sourceId;
  g.userData.name = node.name || node.id;
  g.userData.kind = 'imageOnWall';
  g.userData.layoutW = (node.meta && node.meta.layoutW) || W;
  g.userData.layoutH = (node.meta && node.meta.layoutH) || H;
  selectable.set(node.id, g);
  return g;
}

api.buildNode = function(node, parent) {
  const kind = node.kind;
  let obj = null;
  const color = api.hexColor(node.colorHex);

  if (kind === 'floor') {
    const meta = node.meta || {};
    obj = api.floorMesh(node.w, Math.max(node.h, 3), node.d, node.colorHex, {
      seed: 1,
      pattern: meta.pattern,
      patternColor: meta.patternColor,
      intensity: meta.intensity,
      imageUrl: meta.imageUrl,
    });
    obj.position.set(node.x, node.y != null ? node.y : 1.5, node.z);
    if (node.sourceId) {
      obj.userData.selectable = true;
      obj.userData.nodeId = node.id;
      obj.userData.sourceId = node.sourceId;
      obj.userData.name = node.name || node.id;
      obj.userData.kind = 'roomFloor';
      obj.userData.layoutW = node.w;
      obj.userData.layoutH = node.d;
      obj.userData._w = node.w;
      obj.userData._d = node.d;
      obj.userData.meta = meta;
      selectable.set(node.id, obj);
    }
  } else if (kind === 'ceiling') {
    obj = api.boxMesh(node.w, Math.max(node.h, 2), node.d, api.hexColor(node.colorHex, 0xf7f4ef), {
      castShadow: false,
      edges: false,
      round: 1,
      roughness: 0.95,
    });
    obj.position.set(node.x, node.y || 0, node.z);
    obj.userData.kind = 'ceiling';
    obj.visible = !!(node.meta && node.meta.showCeiling);
  } else if (kind === 'wall') {
    obj = api.wallMesh(node.w, node.h, node.d, node.colorHex || '#B3E5FC', {
      round: 2,
      opacity: 0.38,
      transmission: 0.65,
    });
    obj.position.set(node.x, node.y, node.z);
    obj.userData.selectable = true;
    obj.userData.nodeId = node.id;
    obj.userData.sourceId = node.sourceId || null;
    obj.userData.name = node.name || node.id;
    obj.userData.kind = 'wall';
    obj.userData.side = (node.meta && node.meta.side) || null;
    obj.userData._w = node.w;
    obj.userData._d = node.d;
    obj.userData.layoutW = node.w;
    obj.userData.layoutH = node.d;
    selectable.set(node.id, obj);
  } else if (kind === 'door') {
    obj = api.buildDoor(node);
    obj.userData.selectable = true;
    obj.userData.nodeId = node.id;
    obj.userData.sourceId = node.sourceId || node.id;
    obj.userData.name = node.name || 'در';
    obj.userData.kind = 'door';
    obj.userData.colorHex = node.colorHex;
    obj.userData.meta = node.meta || {};
    selectable.set(node.id, obj);
  } else if (kind === 'window') {
    obj = api.buildWindow(node);
    obj.userData.selectable = true;
    obj.userData.nodeId = node.id;
    obj.userData.sourceId = node.sourceId || node.id;
    obj.userData.name = node.name || 'پنجره';
    obj.userData.kind = 'window';
    obj.userData.colorHex = node.colorHex;
    obj.userData.meta = node.meta || {};
    selectable.set(node.id, obj);
  } else if (kind === 'roomShell') {
    const meta = node.meta || {};
    // پیش‌فرض شفاف؛ matte فقط با تنظیم صریح کاربر
    const matte = meta.matte === true;
    obj = api.wallMesh(node.w, node.h, node.d, node.colorHex || '#B3E5FC', {
      round: 3,
      opacity: matte ? 0.94 : 0.4,
      transmission: matte ? 0.04 : 0.6,
      depthWrite: matte === true,
    });
    if (matte && obj && obj.material) {
      const m = obj.material;
      if (m.roughness != null) m.roughness = 0.55;
      if (m.clearcoat != null) m.clearcoat = 0.08;
      if (m.metalness != null) m.metalness = 0.02;
    }
    obj.position.set(node.x, node.y, node.z);
    obj.userData.selectable = true;
    obj.userData.nodeId = node.id;
    obj.userData.sourceId = node.sourceId;
    obj.userData.name = node.name || node.id;
    obj.userData.kind = 'roomShell';
    obj.userData.meta = meta;
    obj.userData._w = node.w;
    obj.userData._d = node.d;
    obj.userData.layoutW = node.w;
    obj.userData.layoutH = node.d;
    selectable.set(node.id, obj);
  } else if (kind === 'furniture' || kind === 'content') {
    obj = api.buildFurniture(node);
  } else if (kind === 'imageOnWall') {
    obj = api.buildWallImage(node);
  } else {
    obj = api.boxMesh(node.w || 20, node.h || 20, node.d || 20, color);
    obj.position.set(node.x || 0, node.y || 0, node.z || 0);
  }

  if (obj) {
    obj.userData.kind = obj.userData.kind || kind;
    parent.add(obj);
  }

  if (node.children && node.children.length) {
    for (const ch of node.children) api.buildNode(ch, parent);
  }
}

api.applyTopDownCamera = function(data) {
  const cam = data.camera || {};
  // planMode فقط برای tooltip نام اتاق در سالن؛ مدار از مقادیر camera می‌آید
  const planMode = !!(cam.planMode || data.planMode);
  state.planMode = planMode;
  api.hideRoomTip();
  state.hoverRoomId = null;

  let tx = cam.targetX;
  let ty = cam.targetY != null ? cam.targetY : 10;
  let tz = cam.targetZ;
  if (tx == null || tz == null) {
    tx = (data.width || 400) / 2;
    tz = (data.depth || 400) / 2;
  }
  const target = new THREE.Vector3(tx, ty, tz);
  state.controls.target.copy(target);

  const W = data.width || 400;
  const D = data.depth || 400;
  const span = Math.max(W, D);
  const aspect = (state.camera && state.camera.aspect) ? state.camera.aspect : (canvas.clientWidth / Math.max(1, canvas.clientHeight));
  const fov = ((state.camera && state.camera.fov) ? state.camera.fov : 42) * Math.PI / 180;
  const halfFov = fov / 2;
  const fitPad = 1.22;
  const distForDepth = (D * 0.5 * fitPad) / Math.tan(halfFov);
  const distForWidth = (W * 0.5 * fitPad) / (Math.tan(halfFov) * Math.max(0.35, aspect));
  const fitDist = Math.max(distForDepth, distForWidth, span * 0.55);
  const dist = cam.distance != null ? Math.max(cam.distance, fitDist * 0.85) : fitDist;
  state.controls.minDistance = cam.minDistance != null ? cam.minDistance : Math.min(span * 0.35, fitDist * 0.45);
  state.controls.maxDistance = cam.maxDistance != null ? cam.maxDistance : Math.max(span * 3.5, fitDist * 2.2);

  // polar از preset (سالن کمی بسته‌تر از اتاق؛ افقی همیشه ۳۶۰°)
  state.controls.minPolarAngle = cam.minPolar != null ? cam.minPolar : 0.12;
  state.controls.maxPolarAngle = cam.maxPolar != null ? cam.maxPolar : 1.05;
  const azMin = cam.minAzimuth;
  const azMax = cam.maxAzimuth;
  // ±π یا بازهٔ کامل → گردش ۳۶۰ درجه افقی
  if (azMin != null && azMax != null && Math.abs(azMax - azMin) < 6.2) {
    state.controls.minAzimuthAngle = azMin;
    state.controls.maxAzimuthAngle = azMax;
  } else {
    state.controls.minAzimuthAngle = -Infinity;
    state.controls.maxAzimuthAngle = Infinity;
  }
  state.controls.rotateSpeed = 0.45;
  state.controls.panSpeed = 0.5;
  state.controls.zoomSpeed = 0.9;
  state.controls.enablePan = true;
  state.controls.screenSpacePanning = true;
  state.controls.enableDamping = true;
  state.controls.dampingFactor = 0.1;

  // شروع از بالا با کمی آزیموت تا orbit قفل نشود
  const polar0 = Math.min(0.35, state.controls.maxPolarAngle);
  const elev = Math.cos(polar0);
  const ring = Math.sin(polar0);
  state.camera.position.set(
    target.x + dist * ring * 0.15,
    target.y + dist * elev,
    target.z + dist * ring
  );
  // اطمینان از فعال بودن orbit در حالت topDown
  state.controls.enabled = true;
  state.controls.enablePan = true;
  state.controls.enableZoom = true;
  state.controls.enableRotate = true;
  state.controls.update();
}

/** سقف را بدون rebuild صحنه روشن/خاموش می‌کند */
api.setCeilingVisible = function(vis) {
  if (!state.roomRoot) return;
  state.roomRoot.traverse((ch) => {
    if (ch.userData && ch.userData.kind === 'ceiling') ch.visible = !!vis;
  });
};

/**
 * —— First-person (نگاه انسان + walk) ——
 * OrbitControls در این حالت خاموش است؛ دوربین روی موقعیت بازیکن می‌ماند.
 */
api._fpEnsurePad = function() {
  let pad = document.getElementById('walk-pad');
  if (pad) return pad;
  pad = document.createElement('div');
  pad.id = 'walk-pad';
  pad.innerHTML = '<div id="walk-knob"></div>';
  Object.assign(pad.style, {
    position: 'absolute', left: '16px', bottom: '56px', width: '110px', height: '110px',
    borderRadius: '50%', background: 'rgba(0,0,0,0.35)', border: '2px solid rgba(255,255,255,0.25)',
    touchAction: 'none', zIndex: '15', display: 'none',
  });
  const knob = pad.firstChild;
  Object.assign(knob.style, {
    position: 'absolute', left: '50%', top: '50%', width: '44px', height: '44px',
    marginLeft: '-22px', marginTop: '-22px', borderRadius: '50%',
    background: 'rgba(255,255,255,0.45)', pointerEvents: 'none',
  });
  document.body.appendChild(pad);

  const setStick = (nx, ny) => {
    const fp = state.fp;
    fp.stickX = nx;
    fp.stickY = ny;
    const k = document.getElementById('walk-knob');
    if (k) {
      k.style.marginLeft = (nx * 32 - 22) + 'px';
      k.style.marginTop = (ny * 32 - 22) + 'px';
    }
  };
  const fromEv = (ev) => {
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const src = ev.changedTouches ? ev.changedTouches[0] : ev.touches ? ev.touches[0] : ev;
    let dx = (src.clientX - cx) / (r.width / 2);
    let dy = (src.clientY - cy) / (r.height / 2);
    const len = Math.hypot(dx, dy) || 1;
    if (len > 1) { dx /= len; dy /= len; }
    setStick(dx, dy);
  };
  const end = () => setStick(0, 0);
  pad.addEventListener('pointerdown', (ev) => { pad.setPointerCapture(ev.pointerId); fromEv(ev); ev.preventDefault(); ev.stopPropagation(); });
  pad.addEventListener('pointermove', (ev) => { if (pad.hasPointerCapture(ev.pointerId)) fromEv(ev); ev.preventDefault(); });
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  pad.addEventListener('pointerleave', end);
  return pad;
};

api._fpShowPad = function(show) {
  const pad = api._fpEnsurePad();
  pad.style.display = show ? 'block' : 'none';
  if (!show && state.fp) {
    state.fp.stickX = 0;
    state.fp.stickY = 0;
  }
};

api._fpCollectSolids = function() {
  const boxes = [];
  const pad = 4;
  for (const obj of selectable.values()) {
    const m = obj.userData || {};
    if (m.kind !== 'furniture' && m.kind !== 'room' && m.kind !== 'roomShell' && m.kind !== 'wall') continue;
    let minX, maxX, minZ, maxZ;
    const lw = m._w != null ? m._w : m.layoutW;
    const ld = m._d != null ? m._d : m.layoutH;
    if (lw != null && ld != null && isFinite(lw) && isFinite(ld) && lw > 0 && ld > 0) {
      minX = obj.position.x - lw / 2;
      maxX = obj.position.x + lw / 2;
      minZ = obj.position.z - ld / 2;
      maxZ = obj.position.z + ld / 2;
    } else {
      try {
        const box = new THREE.Box3().setFromObject(obj);
        if (box.isEmpty()) continue;
        minX = box.min.x; maxX = box.max.x;
        minZ = box.min.z; maxZ = box.max.z;
      } catch (_) { continue; }
    }
    boxes.push({ minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad });
  }
  return boxes;
};

api._fpCollides = function(x, z, radius) {
  const data = state.lastSceneData || {};
  const W = data.width || 400;
  const D = data.depth || 400;
  const margin = radius + 6;
  // محدودهٔ داخلی فضا (دیوار بیرونی)
  if (x < margin || z < margin || x > W - margin || z > D - margin) return true;
  const boxes = api._fpCollectSolids();
  for (const b of boxes) {
    // دایره در برابر AABB
    const cx = Math.max(b.minX, Math.min(x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
};

api._fpTryMove = function(nx, nz) {
  const r = state.fp.radius;
  // جداسازی محور برای سر خوردن کنار دیوار
  if (!api._fpCollides(nx, state.fp.z, r)) state.fp.x = nx;
  if (!api._fpCollides(state.fp.x, nz, r)) state.fp.z = nz;
};

api._fpFindSpawn = function(data) {
  const W = (data && data.width) || 400;
  const D = (data && data.depth) || 400;
  const nodes = (data && data.nodes) || [];
  const doors = nodes.filter((n) => n && n.kind === 'door');
  const cx = W / 2, cz = D / 2;
  if (doors.length) {
    // نزدیک‌ترین در به لبهٔ جنوبی یا اولین در
    const door = doors[0];
    const dx = door.x != null ? door.x : cx;
    const dz = door.z != null ? door.z : 20;
    // کمی داخل‌تر به سمت مرکز
    const inwardX = cx - dx;
    const inwardZ = cz - dz;
    const len = Math.hypot(inwardX, inwardZ) || 1;
    const distIn = 55;
    let x = dx + (inwardX / len) * distIn;
    let z = dz + (inwardZ / len) * distIn;
    x = Math.max(40, Math.min(W - 40, x));
    z = Math.max(40, Math.min(D - 40, z));
    // yaw به سمت مرکز
    const yaw = Math.atan2(-(cx - x), -(cz - z));
    return { x, z, yaw };
  }
  return { x: cx, z: Math.min(80, D * 0.2), yaw: 0 };
};

api._fpUpdateCamera = function() {
  if (!state.camera || !state.fp.enabled) return;
  const eyeY = state.eyeHeight != null ? state.eyeHeight : 175;
  state.camera.position.set(state.fp.x, eyeY, state.fp.z);
  // YXZ: pitch حول X، yaw حول Y — مثل بازی‌های FPS
  state.camera.rotation.order = 'YXZ';
  state.camera.rotation.y = state.fp.yaw;
  state.camera.rotation.x = state.fp.pitch;
  state.camera.rotation.z = 0;
};

api.fpTick = function(now) {
  if (!state.fp.enabled || state.editMode) return;
  const fp = state.fp;
  if (!fp.lastT) fp.lastT = now;
  const dt = Math.min(0.05, (now - fp.lastT) / 1000);
  fp.lastT = now;

  let mx = 0, mz = 0; // نسبت به نگاه: جلو/عقب/چپ/راست
  if (fp.keys['KeyW'] || fp.keys['ArrowUp']) mz -= 1;
  if (fp.keys['KeyS'] || fp.keys['ArrowDown']) mz += 1;
  if (fp.keys['KeyA'] || fp.keys['ArrowLeft']) mx -= 1;
  if (fp.keys['KeyD'] || fp.keys['ArrowRight']) mx += 1;
  // جوی‌استیک: Y منفی = جلو
  mx += fp.stickX;
  mz += fp.stickY;

  if (mx !== 0 || mz !== 0) {
    const len = Math.hypot(mx, mz) || 1;
    mx /= len; mz /= len;
    const speed = fp.speed * (fp.keys['ShiftLeft'] || fp.keys['ShiftRight'] ? 1.65 : 1);
    const sin = Math.sin(fp.yaw);
    const cos = Math.cos(fp.yaw);
    // Three.js: جلو در yaw = (-sin, 0, -cos)
    const fx = -sin, fz = -cos;
    const rx = cos, rz = -sin;
    // mz منفی = جلو (W / جوی‌استیک بالا)
    const moveX = (fx * (-mz) + rx * mx) * speed * dt;
    const moveZ = (fz * (-mz) + rz * mx) * speed * dt;
    api._fpTryMove(fp.x + moveX, fp.z + moveZ);
  }
  api._fpUpdateCamera();
};

api.fpLookDelta = function(dx, dy) {
  if (!state.fp.enabled || state.editMode) return;
  const fp = state.fp;
  fp.yaw -= dx * fp.lookSens;
  fp.pitch -= dy * fp.lookSens;
  const maxP = fp.maxPitch;
  if (fp.pitch > maxP) fp.pitch = maxP;
  if (fp.pitch < -maxP) fp.pitch = -maxP;
  api._fpUpdateCamera();
};

/**
 * فعال‌سازی first-person در فضای فعلی
 */
api.applyEyeCamera = function(data) {
  if (!state.camera || !state.controls) return;
  const d = data || state.lastSceneData || {};
  const W = d.width || 400;
  const D = d.depth || 400;

  // Orbit خاموش — دوربین دیگر حول مرکز نمی‌چرخد
  state.controls.enabled = false;
  state.controls.enablePan = false;
  state.controls.enableZoom = false;
  state.controls.enableRotate = false;

  state.camera.fov = 70;
  state.camera.near = 1;
  state.camera.far = 8000;
  state.camera.updateProjectionMatrix();

  const spawn = api._fpFindSpawn(d);
  // اگر قبلاً در همین صحنه بودیم، موقعیت را حفظ کن
  const sameRoom = state.fp.enabled && state.lastSceneData &&
    (state.lastSceneData.roomId || state.lastSceneData.hallId) === (d.roomId || d.hallId);
  if (!sameRoom || !state.fp.enabled) {
    state.fp.x = spawn.x;
    state.fp.z = spawn.z;
    state.fp.yaw = spawn.yaw;
    state.fp.pitch = 0;
  }
  // اگر spawn داخل مانع بود، به مرکز برو
  if (api._fpCollides(state.fp.x, state.fp.z, state.fp.radius)) {
    state.fp.x = W / 2;
    state.fp.z = D / 2;
    if (api._fpCollides(state.fp.x, state.fp.z, state.fp.radius)) {
      state.fp.x = Math.max(50, Math.min(W - 50, state.fp.x));
      state.fp.z = Math.max(50, Math.min(D - 50, state.fp.z));
    }
  }

  state.fp.enabled = true;
  state.fp.lastT = 0;
  state.fp.looking = false;
  state.fp.stickX = 0;
  state.fp.stickY = 0;
  api._fpShowPad(true);
  api.setCeilingVisible(true);
  api._fpUpdateCamera();

  // نزدیک‌تر کردن fog برای حس فضا
  if (state.scene && state.scene.fog) {
    state.scene.fog.near = Math.max(W, D) * 0.8;
    state.scene.fog.far = Math.max(W, D) * 3.5;
  }
};

api.disableEyeCamera = function(data) {
  state.fp.enabled = false;
  state.fp.looking = false;
  state.fp.keys = Object.create(null);
  state.fp.stickX = 0;
  state.fp.stickY = 0;
  api._fpShowPad(false);
  if (state.controls) {
    state.controls.enabled = true;
    state.controls.enablePan = true;
    state.controls.enableZoom = true;
    state.controls.enableRotate = true;
  }
  if (state.camera) {
    state.camera.fov = 42;
    state.camera.near = 2;
    state.camera.rotation.order = 'XYZ';
    state.camera.rotation.set(0, 0, 0);
    state.camera.updateProjectionMatrix();
  }
};

api.applyCameraMode = function(data) {
  const d = data || state.lastSceneData;
  if (!d) return;
  if (state.cameraMode === 'eye') {
    api.applyEyeCamera(d);
  } else {
    api.disableEyeCamera(d);
    api.applyTopDownCamera(d);
    api.setCeilingVisible(!!(d.camera && d.camera.showCeiling));
  }
};

api.buildScene = function(data) {
  if (!state.scene || !state.camera || !state.controls) return;
  api.disposeTvMedia();

  // planMode فقط برای tooltip نام اتاق در سالن
  const cam0 = data.camera || {};
  state.planMode = !!(cam0.planMode || data.planMode);
  state.labels = data.labels || { enabled: true, color: '#FFFFFF', fontSize: 24 };
  api.hideRoomTip();
  state.hoverRoomId = null;

  // ابعاد واقعی اتاق برای snap در/پنجره
  window.__interiorRoomW = data.width || 400;
  window.__interiorRoomD = data.depth || 300;

  // اثر انگشت شامل موقعیت در/پنجره تا بعد از جابجایی حتماً بازسازی شود
  const openFp = (data.nodes || [])
    .filter((n) => n && (n.kind === 'door' || n.kind === 'window'))
    .map((n) => [n.id, n.x, n.z, n.w, n.d].join(':'))
    .join('|');
  const key = JSON.stringify({
    id: data.roomId || data.hallId || data.name,
    n: (data.nodes || []).length,
    w: data.width,
    d: data.depth,
    v: data.version || 0,
    o: openFp,
  });
  if (key === state.lastSceneKey && state.roomRoot) {
    state.lastSceneData = data;
    api.applyCameraMode(data);
    api.postToFlutter({ type: 'state.ready', roomId: data.roomId || data.hallId, cameraMode: state.cameraMode });
    return;
  }
  state.lastSceneKey = key;

  api.clearRoom();
  state.roomRoot = new THREE.Group();
  state.roomRoot.name = 'root_' + (data.roomId || data.hallId || 'x');

  for (const n of data.nodes || []) {
    if (n.kind === 'ceiling') {
      n.meta = n.meta || {};
      n.meta.showCeiling = !!(data.camera && data.camera.showCeiling);
    }
    api.buildNode(n, state.roomRoot);
  }

  state.scene.add(state.roomRoot);

  // نور: نیم‌کره + محیطی + خورشید با سایه نرم + پرکننده سرد
  const W = data.width || 400, H = data.height || 280, D = data.depth || 400;
  const hemi = new THREE.HemisphereLight(0xfff6ea, 0x6b6358, 0.62);
  state.roomRoot.add(hemi);
  const amb = new THREE.AmbientLight(0xfff8f0, 0.28);
  state.roomRoot.add(amb);
  const dir = new THREE.DirectionalLight(0xfff1d6, 0.95);
  dir.position.set(W * 0.35, H * 2.2, D * 0.28);
  dir.castShadow = true;
  dir.shadow.mapSize.set(1536, 1536);
  dir.shadow.bias = -0.00012;
  dir.shadow.camera.near = 10;
  dir.shadow.camera.far = Math.max(W, D) * 4;
  dir.shadow.camera.left = -Math.max(W, D);
  dir.shadow.camera.right = Math.max(W, D);
  dir.shadow.camera.top = Math.max(W, D);
  dir.shadow.camera.bottom = -Math.max(W, D);
  state.roomRoot.add(dir);
  const fill = new THREE.DirectionalLight(0xb8d0f0, 0.28);
  fill.position.set(-W * 0.5, H * 0.9, -D * 0.4);
  state.roomRoot.add(fill);
  const rim = new THREE.DirectionalLight(0xffe0c0, 0.12);
  rim.position.set(0, H * 0.4, -D * 0.8);
  state.roomRoot.add(rim);

  state.lastSceneData = data;
  api.applyCameraMode(data);

  const modeHint = state.cameraMode === 'eye'
    ? 'نگاه انسان · بکشید=نگاه · WASD/جوی‌استیک=حرکت'
    : 'از بالا · بکشید برای چرخش · نگه‌داشتن دیوار ۵ثانیه = رنگ';
  const baseHud = (data.name || 'فضا') + ' · ' + modeHint;
  state.defaultHud = baseHud;
  state.hoverRoomId = null;
  api.setHud(baseHud);
  state.ready = true;
  api.postToFlutter({ type: 'state.ready', roomId: data.roomId || data.hallId, cameraMode: state.cameraMode });
}



api.projectSystemKey = function(systemKey) {
  if (!systemKey || !state.camera) return null;
  let found = null;
  for (const obj of selectable.values()) {
    const meta = (obj.userData && obj.userData.meta) || {};
    const sk = (obj.userData && obj.userData.systemKey) || meta.systemKey || null;
    if (sk === systemKey) { found = obj; break; }
  }
  if (!found) return null;
  const v = new THREE.Vector3();
  found.getWorldPosition(v);
  v.y += 40;
  v.project(state.camera);
  const w = state.renderer && state.renderer.domElement ? state.renderer.domElement.clientWidth : window.innerWidth;
  const h = state.renderer && state.renderer.domElement ? state.renderer.domElement.clientHeight : window.innerHeight;
  return { systemKey, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z > -1 && v.z < 1 };
};
