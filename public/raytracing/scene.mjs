export const OBJECT_TYPES = ['sphere', 'cube', 'rectangle'];
const SURFACE_PRESETS = new Map([
  ['floor', () => ({
    preset: 'floor', position: [0, -0.025, 0], width: 6, depth: 6,
    color: '#72788f', texture: 'checker', reflectivity: 0.19,
  })],
  ['wall', () => ({
    preset: 'wall', position: [0, 1.4, -3], width: 6, depth: 2.8,
    rotation: [90, 0, 0], color: '#c4bbad', reflectivity: 0.05,
  })],
]);
export const LIGHT_TYPES = ['point', 'directional'];
export const TEXTURES = ['solid', 'checker', 'stripe', 'marble'];
export const MAX_OBJECTS = 16;
export const MAX_LIGHTS = 4;
export const PREVIEW_HEIGHTS = [240, 360, 540, 720, 900, 1080];

export const DEFAULT_CAMERA = { target: [0, 0.76, 0], yaw: 16, pitch: 16, distance: 6.8, fov: 40 };
export const DEFAULT_SETTINGS = {
  adaptive: true,
  targetFps: 30,
  previewHeight: 720,
  renderWidth: 1280,
  renderHeight: 720,
};

export function createObject(kind, id, index = 0) {
  const surface = SURFACE_PRESETS.get(kind)?.();
  const type = surface ? 'rectangle' : kind;
  const shape = {
    sphere: { radius: 0.55 },
    cube: { edge: 1.05, rotation: [0, 20, 0] },
    rectangle: { width: 1.5, depth: 1, rotation: [0, 0, 0] },
  }[type];
  const colors = ['#9b8cff', '#ffb080', '#77dbcc'];
  return {
    id,
    type,
    name: '',
    position: [(index % 5 - 2) * 0.65, type === 'rectangle' ? 0.03 : 0.55, Math.floor(index / 5) * 0.65],
    color: colors[index % colors.length],
    texture: 'solid',
    transparency: 0,
    reflectivity: 0.2,
    ...shape,
    ...surface,
  };
}

export function createLight(type, id, index = 0) {
  const light = { id, type, name: '', color: '#ffffff', intensity: 1.3 };
  return type === 'point'
    ? { ...light, position: [-2 + index, 3.8, 2.4] }
    : { ...light, yaw: 135, pitch: 40 };
}

export function startingScene() {
  return {
    camera: structuredClone(DEFAULT_CAMERA),
    objects: [
      { ...createObject('floor', 1), name: 'Padló', position: [0, -0.035, 0], width: 36, depth: 36 },
      { ...createObject('sphere', 2), name: 'Ibolya gömb', position: [-0.88, 0.9, 0], color: '#a18cff', radius: 0.9, reflectivity: 0.34 },
      { ...createObject('cube', 3), name: 'Márványkocka', position: [0.9, 0.61, -0.28], color: '#ffd0a8', edge: 1.22, rotation: [0, 24, 0], texture: 'marble', reflectivity: 0.19 },
      { ...createObject('sphere', 4), name: 'Türkiz gömb', position: [0.28, 0.43, 1.18], color: '#62e3da', radius: 0.43, transparency: 0.48, reflectivity: 0.28 },
    ],
    lights: [
      { ...createLight('point', 5), name: 'Meleg főfény', position: [-2.7, 4.2, 3.3], color: '#ffe0c5', intensity: 3.1 },
      { ...createLight('directional', 6), name: 'Hideg derítés', yaw: 137, pitch: 47, color: '#b5caff', intensity: 0.74 },
    ],
  };
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const wrapAngle = value => ((value + 180) % 360 + 360) % 360 - 180;
const radians = degrees => degrees * Math.PI / 180;
const add = (a, b) => a.map((n, i) => n + b[i]);
const subtract = (a, b) => a.map((n, i) => n - b[i]);
const scale = (v, s) => v.map(n => n * s);
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = v => scale(v, 1 / Math.hypot(...v));

export function direction(yaw, pitch) {
  const a = radians(yaw);
  const b = radians(pitch);
  return [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
}

export function cameraBasis(camera) {
  const back = direction(camera.yaw, camera.pitch);
  const forward = scale(back, -1);
  const right = normalize(cross(forward, [0, 1, 0]));
  return {
    origin: add(camera.target, scale(back, camera.distance)),
    forward,
    right,
    up: cross(right, forward),
    spread: Math.tan(radians(camera.fov) / 2),
  };
}

export function rotationBasis(rotation) {
  const [x, y, z] = rotation.map(radians);
  const [sx, sy, sz] = [Math.sin(x), Math.sin(y), Math.sin(z)];
  const [cx, cy, cz] = [Math.cos(x), Math.cos(y), Math.cos(z)];
  return [
    [cz * cy, sz * cy, -sy],
    [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx],
    [cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx],
  ];
}

export function halfSize(object) {
  if (object.type === 'sphere') return [object.radius, object.radius, object.radius];
  if (object.type === 'cube') return Array(3).fill(object.edge / 2);
  return [object.width / 2, 0.03, object.depth / 2];
}

export function colorChannels(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export function colorHue(hex) {
  const [r, g, b] = colorChannels(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const range = max - min;
  if (range === 0) return 0;
  const sector = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return Math.round((sector * 60 + 360) % 360) % 360;
}

export function changeHue(hex, hue) {
  const rgb = colorChannels(hex);
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const light = clamp((max + min) / 2, 0.12, 0.88);
  const balance = 1 - Math.abs(2 * light - 1);
  const saturation = balance > 0 && max - min > 0.02 ? (max - min) / balance : 0.68;
  const chroma = saturation * balance;
  const sector = hue / 60;
  const second = chroma * (1 - Math.abs(sector % 2 - 1));
  const channels = [[chroma, second, 0], [second, chroma, 0], [0, chroma, second],
    [0, second, chroma], [second, 0, chroma], [chroma, 0, second]][Math.floor(sector)];
  const offset = light - chroma / 2;
  return '#' + channels.map(n => Math.round(clamp(n + offset, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}

function sphereDistance(origin, ray, radius) {
  const b = dot(origin, ray);
  const discriminant = b * b - dot(origin, origin) + radius * radius;
  if (discriminant < 0) return Infinity;
  const root = Math.sqrt(discriminant);
  const first = -b - root;
  const last = -b + root;
  return first > 0.001 ? first : last > 0.001 ? last : Infinity;
}

function boxDistance(origin, ray, half) {
  let first = -Infinity;
  let last = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ray[i]) < 0.000001) {
      if (Math.abs(origin[i]) > half[i]) return Infinity;
      continue;
    }
    const a = (-half[i] - origin[i]) / ray[i];
    const b = (half[i] - origin[i]) / ray[i];
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
    if (last < first) return Infinity;
  }
  return first > 0.001 ? first : last > 0.001 ? last : Infinity;
}

export function pickObject(scene, x, y, aspect) {
  const camera = cameraBasis(scene.camera);
  const ray = normalize(add(camera.forward,
    add(scale(camera.right, x * aspect * camera.spread), scale(camera.up, y * camera.spread))));
  let distance = Infinity;
  let id = null;
  for (const object of scene.objects) {
    const origin = subtract(camera.origin, object.position);
    let hit;
    if (object.type === 'sphere') {
      hit = sphereDistance(origin, ray, object.radius);
    } else {
      const axes = rotationBasis(object.rotation);
      hit = boxDistance(axes.map(axis => dot(axis, origin)), axes.map(axis => dot(axis, ray)), halfSize(object));
    }
    if (hit < distance) {
      distance = hit;
      id = object.id;
    }
  }
  return id;
}

function record(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}: objektum szükséges.`);
  return value;
}

function number(value, min, max, label, integer = false) {
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`${label}: érvénytelen szám.`);
  }
  return value;
}

function vector(value, min, max, label) {
  if (!Array.isArray(value) || value.length !== 3) throw new Error(`${label}: három koordináta szükséges.`);
  return value.map(n => number(n, min, max, label));
}

function choice(value, options, label) {
  if (!options.includes(value)) throw new Error(`${label}: ismeretlen érték.`);
  return value;
}

function list(value, limit, label) {
  if (!Array.isArray(value) || value.length > limit) throw new Error(`${label}: legfeljebb ${limit} elem lehet.`);
  return value;
}

function item(value, types, ids) {
  record(value, 'Jelenetelem');
  const id = number(value.id, 1, 1_000_000_000, 'Elem azonosítója', true);
  if (ids.has(id)) throw new Error('Egy jelenetelem azonosítója többször szerepel.');
  ids.add(id);
  if (typeof value.name !== 'string' || value.name.length > 64) throw new Error('Érvénytelen elemnév.');
  if (typeof value.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(value.color)) throw new Error('Érvénytelen szín.');
  return { id, type: choice(value.type, types, 'Elem típusa'), name: value.name, color: value.color.toLowerCase() };
}

function readObject(value, ids) {
  const base = {
    ...item(value, OBJECT_TYPES, ids),
    position: vector(value.position, -60, 60, 'Test pozíciója'),
    texture: choice(value.texture, TEXTURES, 'Textúra'),
    transparency: number(value.transparency, 0, 1, 'Áttetszőség'),
    reflectivity: number(value.reflectivity, 0, 1, 'Fényvisszaverés'),
  };
  if (base.type === 'sphere') return { ...base, radius: number(value.radius, 0.02, 30, 'Sugár') };
  const rotation = vector(value.rotation, -360, 360, 'Forgatás');
  if (base.type === 'cube') return { ...base, rotation, edge: number(value.edge, 0.02, 60, 'Élhossz') };
  const panel = {
    ...base,
    rotation,
    width: number(value.width, 0.02, 60, 'Szélesség'),
    depth: number(value.depth, 0.02, 60, 'Mélység vagy magasság'),
  };
  if (value.preset === undefined) return panel;
  return { ...panel, preset: choice(value.preset, [...SURFACE_PRESETS.keys()], 'Felület típusa') };
}

function readLight(value, ids) {
  const base = { ...item(value, LIGHT_TYPES, ids), intensity: number(value.intensity, 0, 8, 'Fényerő') };
  if (base.type === 'point') return { ...base, position: vector(value.position, -60, 60, 'Fény pozíciója') };
  return { ...base, yaw: number(value.yaw, -360, 360, 'Vízszintes szög'), pitch: number(value.pitch, -90, 90, 'Magassági szög') };
}

export function encodeScene(scene, settings) {
  return JSON.stringify({ format: 'boroscode-raytracing', version: 1, scene, settings }, null, 2);
}

export function decodeScene(json) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('A fájl nem olvasható JSON-jelenetként.');
  }
  const doc = record(parsed, 'Jelenetfájl');
  if (doc.format !== 'boroscode-raytracing' || doc.version !== 1) throw new Error('Ismeretlen jelenetformátum vagy verzió.');
  const source = record(doc.scene, 'Jelenet');
  const camera = record(source.camera, 'Kamera');
  const settings = record(doc.settings, 'Renderbeállítások');
  if (typeof settings.adaptive !== 'boolean') throw new Error('Érvénytelen adaptív beállítás.');
  const ids = new Set();

  return {
    scene: {
      camera: {
        target: vector(camera.target, -60, 60, 'Kamera célpontja'),
        yaw: number(camera.yaw, -360, 360, 'Kamera vízszintes szöge'),
        pitch: number(camera.pitch, -85, 85, 'Kamera magassági szöge'),
        distance: number(camera.distance, 1.2, 45, 'Kamera távolsága'),
        fov: number(camera.fov, 20, 95, 'Kamera látószöge'),
      },
      objects: list(source.objects, MAX_OBJECTS, 'Testek').map(value => readObject(value, ids)),
      lights: list(source.lights, MAX_LIGHTS, 'Fények').map(value => readLight(value, ids)),
    },
    settings: {
      adaptive: settings.adaptive,
      targetFps: number(settings.targetFps, 10, 120, 'FPS-küszöb', true),
      previewHeight: choice(settings.previewHeight, PREVIEW_HEIGHTS, 'Előnézeti magasság'),
      renderWidth: number(settings.renderWidth, 160, 3840, 'Render szélessége', true),
      renderHeight: number(settings.renderHeight, 160, 2160, 'Render magassága', true),
    },
  };
}

export const PREVIEW_QUALITY = [
  { scale: 1, rays: 2 },
  { scale: 0.75, rays: 2 },
  { scale: 0.52, rays: 2 },
  { scale: 0.52, rays: 1 },
  { scale: 0.37, rays: 0 },
];

export class PreviewBudget {
  level = 0;
  #slow = 0;
  #fast = 0;

  resetTiming() {
    this.#slow = 0;
    this.#fast = 0;
  }

  update(fps, elapsed, target) {
    const recoveryFps = target + Math.min(7, target * 0.15);
    this.#slow = fps < target * 0.97 ? this.#slow + elapsed : 0;
    this.#fast = fps >= recoveryFps ? this.#fast + elapsed : 0;
    const previous = this.level;
    if (this.#slow >= 550) this.level = Math.min(this.level + 1, PREVIEW_QUALITY.length - 1);
    if (this.#fast >= 1800) this.level = Math.max(this.level - 1, 0);
    if (this.level !== previous) this.resetTiming();
    return this.level !== previous;
  }
}
