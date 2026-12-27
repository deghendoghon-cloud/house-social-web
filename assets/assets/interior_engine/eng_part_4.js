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
 * دوربین ارتفاع چشم (قدم ۱): هنوز OrbitControls، ولی ارتفاع ≈ چشم انسان
 * و زاویه نزدیک افقی شبیه Minecraft. walk در قدم‌های بعد اضافه می‌شود.
 */
api.applyEyeCamera = function(data) {
  if (!state.camera || !state.controls) return;
  const cam = (data && data.camera) || {};
  const W = (data && data.width) || 400;
  const D = (data && data.depth) || 400;
  const eyeY = state.eyeHeight != null ? state.eyeHeight : 175;

  let tx = cam.targetX;
  let tz = cam.targetZ;
  if (tx == null || tz == null) {
    tx = W / 2;
    tz = D / 2;
  }
  // نگاه افقی به مرکز فضا در ارتفاع چشم
  const target = new THREE.Vector3(tx, eyeY, tz);
  state.controls.target.copy(target);

  // FOV نزدیک Minecraft
  state.camera.fov = 70;
  state.camera.updateProjectionMatrix();

  const span = Math.max(W, D);
  const aspect = state.camera.aspect || 1;
  const halfFov = (70 * Math.PI / 180) / 2;
  // فاصله نزدیک‌تر تا حس «داخل فضا»
  const fitDist = Math.max(
    (D * 0.42) / Math.tan(halfFov),
    (W * 0.42) / (Math.tan(halfFov) * Math.max(0.35, aspect)),
    span * 0.35
  );
  const dist = Math.min(Math.max(fitDist, 80), span * 1.1);

  state.controls.minDistance = Math.min(60, dist * 0.35);
  state.controls.maxDistance = Math.max(span * 1.8, dist * 1.6);
  // polar از محور Y: π/2 ≈ افقی — کمی بالا/پایین مثل نگاه انسان
  state.controls.minPolarAngle = 0.95;
  state.controls.maxPolarAngle = 1.65;
  state.controls.minAzimuthAngle = -Infinity;
  state.controls.maxAzimuthAngle = Infinity;
  state.controls.rotateSpeed = 0.55;
  state.controls.panSpeed = 0.45;
  state.controls.zoomSpeed = 0.85;
  state.controls.enablePan = true;
  state.controls.screenSpacePanning = true;
  state.controls.enableDamping = true;
  state.controls.dampingFactor = 0.12;

  // شروع از ارتفاع چشم، کمی عقب‌تر از مرکز (نگاه به مرکز)
  const polar0 = Math.PI / 2; // افقی
  const az0 = 0.35; // کمی زاویه تا orbit قفل نشود
  state.camera.position.set(
    target.x + dist * Math.sin(polar0) * Math.sin(az0),
    eyeY,
    target.z + dist * Math.sin(polar0) * Math.cos(az0)
  );
  state.controls.update();
  api.setCeilingVisible(true);
};

api.applyCameraMode = function(data) {
  const d = data || state.lastSceneData;
  if (!d) return;
  if (state.cameraMode === 'eye') {
    api.applyEyeCamera(d);
  } else {
    // بازگردانی FOV پیش‌فرض top-down
    if (state.camera) {
      state.camera.fov = 42;
      state.camera.updateProjectionMatrix();
    }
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

  const modeHint = state.cameraMode === 'eye' ? 'نگاه انسان' : 'از بالا';
  const baseHud = (data.name || 'فضا') + ' · ' + modeHint + ' · بکشید برای چرخش · نگه‌داشتن دیوار ۵ثانیه = رنگ';
  state.defaultHud = baseHud;
  state.hoverRoomId = null;
  api.setHud(baseHud);
  state.ready = true;
  api.postToFlutter({ type: 'state.ready', roomId: data.roomId || data.hallId, cameraMode: state.cameraMode });
}

