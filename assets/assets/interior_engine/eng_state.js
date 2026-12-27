import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { RoundedBoxGeometry };

export const canvas = document.getElementById('c');
export const hud = document.getElementById('hud');
export const roomTip = document.getElementById('room-tip');
export const errEl = document.getElementById('err');

export const api = {};
export const state = {
  pinchResize: null,
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  roomRoot: null,
  selectedId: null,
  ready: false,
  lastSceneKey: '',
  editMode: false,
  dragTarget: null,
  dragOffset: new THREE.Vector3(),
  dragPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
  dragOrigin: null,
  dragWasInvalid: false,
  pointerDownPos: null,
  longPressTimer: null,
  longPressTarget: null,
  /** شناسه اتاق زیر نشانگر در نمای سالن (hover نام/جزئیات) */
  hoverRoomId: null,
  /** متن پیش‌فرض HUD بعد از ترک hover اتاق */
  defaultHud: '',
  /** نمای پلان سالن: مدار محدود + دیوار مات */
  planMode: false,
  /** topDown | eye — دو حالت دوربین (قدم ۱: orbit در هر دو؛ walk در قدم‌های بعد) */
  cameraMode: 'topDown',
  /** آخرین داده صحنه برای تعویض دوربین بدون rebuild */
  lastSceneData: null,
  /** ارتفاع چشم انسان (کمی پایین‌تر از بالای در = 210) */
  eyeHeight: 175,
  /** حالت first-person (نگاه انسان + walk) */
  fp: {
    enabled: false,
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    keys: Object.create(null),
    looking: false,
    lookPointerId: null,
    lastLookX: 0,
    lastLookY: 0,
    movedLook: false,
    /** ورودی جوی‌استیک مجازی: -1..1 */
    stickX: 0,
    stickY: 0,
    speed: 220,
    radius: 28,
    lookSens: 0.0045,
    maxPitch: 1.15,
    lastT: 0,
  },
};

export const selectable = new Map();
export const gltfLoader = new GLTFLoader();
export const gltfCache = new Map();
export const activeTvVideos = [];
export const activeTvTextures = [];
export const _texCache = new Map();
export const LONG_PRESS_MS = 5000;

export const PALETTE = {
  floor: 0xc4a574,
  floorEdge: 0x8d7355,
  wall: 0xe8e0d5,
  wallEdge: 0xb8a990,
  door: 0x6d4c41,
  roomWall: 0xd5c8b8,
  bg: 0x1e2228,
};

export { THREE };
