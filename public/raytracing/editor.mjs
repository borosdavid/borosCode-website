import {
  changeHue, clamp, colorHue, createLight, createObject, decodeScene, DEFAULT_CAMERA, DEFAULT_SETTINGS,
  encodeScene, LIGHT_TYPES, MAX_LIGHTS, MAX_OBJECTS, OBJECT_TYPES, pickObject, PREVIEW_QUALITY, PreviewBudget,
  startingScene, wrapAngle,
} from './scene.mjs';
import { Renderer } from './renderer.mjs';
import { SoftwareRenderer } from './software-renderer.mjs';
import { workingScene } from './working-scene.mjs';
import './pwa.mjs';

const element = id => document.getElementById(id);
const preview = element('preview');
const rendered = element('render');
const stage = preview.parentElement;
const previewContext = preview.getContext('2d', { alpha: false });
const sceneList = element('scene-list');
const properties = element('properties');
const budget = new PreviewBudget();
const typeNames = {
  sphere: 'Gömb', cube: 'Kocka', rectangle: 'Téglalap', floor: 'Padló', wall: 'Fal',
  point: 'Pontfény', directional: 'Irányfény',
};
const settingsControls = {
  adaptive: element('adaptive'),
  targetFps: element('target-fps'),
  previewHeight: element('preview-height'),
  renderWidth: element('render-width'),
  renderHeight: element('render-height'),
};

let scene = startingScene();
let settings = { ...DEFAULT_SETTINGS };
let selection = scene.objects[1].id;
let revision = 0;
let savedRender = null;
let renderJob = null;
let previewRenderer;
let detailRenderer;
let previewFence;
let previewAvailable = false;
let showingRender = false;
let frame = 0;
let dirty = true;
let activeUntil = 0;
let sampleStart = null;
let completedFrames = 0;
let lastFps = null;
let importSequence = 0;

const saveMessages = {
  ready: 'Az automatikus helyi mentés aktív.',
  restored: 'A mentett munkajelenet megnyílt.',
  recovered: 'Az előző érvényes jelenet állt vissza.',
  corrupt: 'A helyi mentés sérült. Az alapjelenet nyílt meg.',
  saving: 'Mentés folyamatban…',
  saved: 'Jelenet mentve ezen az eszközön.',
  unavailable: 'A helyi mentés nem érhető el. Exportálhatod a jelenetet.',
  failed: 'A helyi mentés sikertelen. Exportálhatod a jelenetet.',
  conflict: 'Egy másik lap újabb jelenetet mentett. Exportálhatod az itteni munkát, vagy megnyithatod a mentett jelenetet.',
};
const autosave = await workingScene((status, hasPrevious) => {
  const label = element('save-status');
  if (label.textContent !== saveMessages[status]) label.textContent = saveMessages[status];
  element('reload-scene').hidden = status !== 'conflict';
  element('restore-scene').hidden = !hasPrevious || ['saving', 'failed', 'conflict'].includes(status);
});
if (autosave?.initial) {
  ({ scene, settings } = autosave.initial);
  selection = (scene.objects[0] ?? scene.lights[0])?.id ?? null;
}

function scheduleSave(backup) {
  autosave?.schedule(encodeScene(scene, settings), backup);
}

const sceneItems = () => [...scene.objects, ...scene.lights];
const selected = () => sceneItems().find(item => item.id === selection);
const itemKind = item => item.preset ?? item.type;
const itemName = item => item.name || typeNames[itemKind(item)];

function note(message) {
  element('feedback').textContent = message;
}

function viewControls() {
  element('preview-view').setAttribute('aria-pressed', String(!showingRender));
  element('render-view').setAttribute('aria-pressed', String(showingRender));
  element('render-view').disabled = !savedRender;
  element('save-render').disabled = !savedRender;
  element('save-preview').disabled = !previewAvailable;
  element('render-button').disabled = Boolean(renderJob) || !previewRenderer;
  element('render-progress').hidden = !renderJob;
  updatePreviewInfo();
}

function switchView(detail) {
  showingRender = detail;
  preview.hidden = detail;
  rendered.hidden = !detail;
  if (!detail) invalidate();
  viewControls();
}

function queueFrame() {
  if (!frame && previewRenderer && !showingRender && !document.hidden) frame = requestAnimationFrame(previewFrame);
}

function invalidate(interacting = false) {
  dirty = true;
  if (interacting) {
    const now = performance.now();
    if (now > activeUntil) resetTiming();
    activeUntil = now + 850;
    if (sampleStart === null) sampleStart = now;
  }
  queueFrame();
}

function changeScene(interacting = false, backup = null) {
  scheduleSave(backup);
  revision++;
  if (showingRender) switchView(false);
  invalidate(interacting);
}

function resetTiming() {
  budget.resetTiming();
  sampleStart = null;
  completedFrames = 0;
  lastFps = null;
}

function updatePreviewInfo() {
  if (!previewRenderer) {
    element('preview-info').textContent = '';
    return;
  }
  if (showingRender && savedRender) {
    const previous = savedRender.revision !== revision ? ' · korábbi jelenet' : '';
    element('preview-info').textContent = `${rendered.width} × ${rendered.height} px · részletes kép${previous}`;
    return;
  }
  const fps = lastFps === null ? '' : ` · ${Math.round(lastFps)} FPS`;
  const quality = !settings.adaptive || budget.level === 0 ? '' : ' · egyszerűsített';
  const software = previewRenderer.software ? ' · processzoros' : '';
  const label = `${preview.width} × ${preview.height} px${fps}${quality}${software}`;
  if (element('preview-info').textContent !== label) element('preview-info').textContent = label;
}

function drawPreview() {
  const box = stage.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return false;
  const quality = PREVIEW_QUALITY[settings.adaptive ? budget.level : 0];
  const density = Math.min(window.devicePixelRatio || 1, 1.5, settings.previewHeight / box.height, 1920 / box.width);
  const limit = previewRenderer.software ? Math.min(density, 420 / box.width, 270 / box.height) : density;
  const width = Math.max(1, Math.round(box.width * limit * quality.scale));
  const height = Math.max(1, Math.round(box.height * limit * quality.scale));
  previewRenderer.prepare(scene, width, height, 1, quality.rays);
  previewRenderer.draw();
  dirty = false;
  return true;
}

function previewFrame(time) {
  frame = 0;
  const active = time < activeUntil;
  try {
    if (previewFence && previewRenderer.isDone(previewFence)) {
      previewRenderer.releaseFence(previewFence);
      previewFence = null;
      const image = previewRenderer.canvas;
      if (preview.width !== image.width || preview.height !== image.height) {
        preview.width = image.width;
        preview.height = image.height;
      }
      previewContext.drawImage(image, 0, 0);
      if (!previewAvailable) {
        previewAvailable = true;
        viewControls();
      }
      completedFrames++;
    }
    if (sampleStart !== null) {
      const elapsed = time - sampleStart;
      if (elapsed >= 190 || (!active && elapsed > 0)) {
        lastFps = completedFrames * 1000 / elapsed;
        if (settings.adaptive && budget.update(lastFps, elapsed, settings.targetFps)) dirty = true;
        sampleStart = active ? time : null;
        completedFrames = 0;
      }
    }

    if (!previewFence && (dirty || active) && drawPreview()) previewFence = previewRenderer.fence();
    updatePreviewInfo();
    if (previewFence || dirty || active) queueFrame();
  } catch (error) {
    if (previewRenderer.software) graphicsError(error);
    else initPreview(true);
  }
}

function graphicsError(error) {
  previewRenderer = null;
  previewFence = null;
  const errorBox = element('graphics-error');
  errorBox.hidden = false;
  errorBox.textContent = 'A 3D-előnézet nem indítható. A megjelenítéshez működő Canvas szükséges.';
  console.error(error);
  viewControls();
}

function createRenderer(preferSoftware = false) {
  if (!preferSoftware) {
    try {
      return new Renderer(document.createElement('canvas'));
    } catch (error) {
      console.info('A processzoros renderelő indul.', error.message);
    }
  }
  return new SoftwareRenderer(document.createElement('canvas'));
}

function initPreview(software = false) {
  const previous = previewRenderer;
  try {
    if (previewFence) previous?.releaseFence(previewFence);
    previewFence = null;
    if (!previewContext) throw new Error('A Canvas 2D nem érhető el.');
    const renderer = createRenderer(software);
    previewRenderer = renderer;
    if (!renderer.software) renderer.canvas.addEventListener('webglcontextlost', () => {
      if (previewRenderer === renderer) initPreview(true);
    });
    element('graphics-error').hidden = true;
    if (renderer.software) note('Processzoros megjelenítés aktív. A részletes render tovább tarthat.');
    invalidate();
    viewControls();
  } catch (error) {
    graphicsError(error);
  }
}

function readValue(item, field) {
  if (field === 'hue') return colorHue(item.color);
  const [key, index] = field.split('.');
  return index === undefined ? item[key] : item[key][Number(index)];
}

function applyValue(item, field, value) {
  if (field === 'hue') {
    item.color = changeHue(item.color, value);
    return;
  }
  const [key, index] = field.split('.');
  if (index === undefined) item[key] = value;
  else item[key][Number(index)] = value;
}

function formatSlider(input) {
  const field = input.dataset.field;
  const value = Number(input.value);
  const label = field === 'hue' ? `${value}°` : field === 'intensity' ? value.toFixed(2) : `${Math.round(value * 100)}%`;
  input.closest('label').querySelector('output').value = label;
}

function showSelection(options = {}) {
  const item = selected();
  for (const button of sceneList.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.id) === selection));
  }
  if (options.scroll) {
    const button = sceneList.querySelector('[aria-pressed="true"]');
    if (button) {
      const row = button.getBoundingClientRect();
      const bounds = sceneList.getBoundingClientRect();
      if (row.bottom > bounds.bottom) sceneList.scrollTop += row.bottom - bounds.bottom;
      if (row.top < bounds.top) sceneList.scrollTop -= bounds.top - row.top;
    }
  }
  element('remove').hidden = !item;
  element('no-selection').hidden = Boolean(item);
  properties.replaceChildren();
  if (!item) return;

  const label = document.createElement('label');
  label.textContent = 'Név';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.dataset.field = 'name';
  nameInput.placeholder = typeNames[itemKind(item)];
  nameInput.maxLength = 64;
  label.append(nameInput);
  const nameField = document.createElement('fieldset');
  nameField.append(label);
  properties.append(nameField);

  const isLight = LIGHT_TYPES.includes(item.type);
  const fields = element(isLight ? 'light-fields' : 'object-fields').content.cloneNode(true);
  if (isLight) {
    fields.querySelector(item.type === 'point' ? '.direction-fields' : '.point-fields').remove();
  } else {
    for (const shape of OBJECT_TYPES) {
      if (shape !== item.type) fields.querySelector('.' + shape + '-size').remove();
    }
    if (item.type === 'sphere') fields.querySelector('.rotation-fields').remove();
    if (item.preset === 'wall') fields.querySelector('[data-panel-depth-label]').textContent = 'Magasság';
  }
  properties.append(fields);
  for (const control of properties.querySelectorAll('[data-field]')) {
    const value = readValue(item, control.dataset.field);
    control.value = control.type === 'number' ? Number(value.toFixed(3)) : value;
    if (control.type === 'range') formatSlider(control);
  }
}

function rebuildList(options = {}) {
  sceneList.replaceChildren();
  for (const item of sceneItems()) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = item.id;
    button.textContent = itemName(item);
    li.append(button);
    sceneList.append(li);
  }
  element('scene-count').textContent = `${scene.objects.length} test · ${scene.lights.length} fény`;
  for (const option of element('add-kind').options) {
    const isLight = LIGHT_TYPES.includes(option.value);
    option.disabled = isLight ? scene.lights.length >= MAX_LIGHTS : scene.objects.length >= MAX_OBJECTS;
  }
  const select = element('add-kind');
  const firstAllowed = Array.from(select.options).find(option => !option.disabled);
  if (select.selectedOptions[0]?.disabled) select.value = firstAllowed?.value ?? '';
  element('add-form').querySelector('button').disabled = !firstAllowed;
  showSelection(options);
}

function allocId() {
  const ids = new Set(sceneItems().map(item => item.id));
  let id = 1;
  while (ids.has(id)) id++;
  return id;
}

function addItem(type) {
  const isLight = LIGHT_TYPES.includes(type);
  const list = isLight ? scene.lights : scene.objects;
  if (list.length >= (isLight ? MAX_LIGHTS : MAX_OBJECTS)) return;
  const item = isLight ? createLight(type, allocId(), list.length) : createObject(type, allocId(), list.length);
  const familiarCount = list.filter(entry => itemKind(entry) === type).length;
  item.name = `${typeNames[type]} ${familiarCount + 1}`;
  list.push(item);
  selection = item.id;
  rebuildList({ scroll: true });
  changeScene();
  note(`Hozzáadva: ${item.name}.`);
}

function removeItem() {
  const item = selected();
  if (!item) return;
  const list = LIGHT_TYPES.includes(item.type) ? scene.lights : scene.objects;
  const index = list.indexOf(item);
  list.splice(index, 1);
  selection = (list[index] ?? list[index - 1] ?? sceneItems()[0])?.id ?? null;
  rebuildList();
  if (!element('remove').hidden) element('remove').focus();
  else element('add-kind').focus();
  changeScene();
  note(`Törölve: ${itemName(item)}.`);
}

function updateProperty(event) {
  const input = event.target;
  const field = input.dataset.field;
  const item = selected();
  if (!field || !item) return;
  const numeric = input.type === 'number' || input.type === 'range';
  let value = numeric ? input.valueAsNumber : input.value;
  if (numeric) {
    if (!Number.isFinite(value)) {
      if (event.type !== 'input') input.value = readValue(item, field);
      return;
    }
    value = clamp(value, Number(input.min), Number(input.max));
    if (event.type === 'input' && value !== input.valueAsNumber) return;
    if (event.type !== 'input') input.value = value;
  }
  const same = readValue(item, field) === value;
  if (!same) {
    applyValue(item, field, value);
    if (field === 'name') scheduleSave();
    else changeScene(event.type === 'input');
  }
  if (input.type === 'range') formatSlider(input);
  if (field === 'hue') properties.querySelector('[data-field="color"]').value = item.color;
  if (field === 'color') {
    const hue = properties.querySelector('[data-field="hue"]');
    hue.value = colorHue(item.color);
    formatSlider(hue);
  }
  if (field === 'name') {
    sceneList.querySelector(`button[data-id="${item.id}"]`).textContent = itemName(item);
  }
}

function applySettings() {
  for (const [key, control] of Object.entries(settingsControls)) {
    if (control.type === 'checkbox') control.checked = settings[key];
    else control.value = settings[key];
  }
  settingsControls.targetFps.disabled = !settings.adaptive;
}

function updateSettings(key, input) {
  let value;
  if (input.type === 'checkbox') value = input.checked;
  else if (input.type === 'number') {
    const parsed = input.valueAsNumber;
    value = Number.isFinite(parsed) ? Math.round(clamp(parsed, Number(input.min), Number(input.max))) : settings[key];
  } else value = Number(input.value);
  const changed = settings[key] !== value;
  settings[key] = value;
  if (changed) scheduleSave();
  applySettings();
  if (key === 'adaptive' || key === 'targetFps' || key === 'previewHeight') {
    budget.level = 0;
    resetTiming();
    switchView(false);
    invalidate(true);
  }
}

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function png(canvas, fileName) {
  canvas.toBlob(blob => {
    if (blob) {
      download(blob, fileName);
      note('A PNG elkészült.');
    } else note('A PNG mentése sikertelen.');
  }, 'image/png');
}

function savePreview() {
  if (previewAvailable) png(preview, 'raytracing-elonezet.png');
}

function replaceWorkingScene(next) {
  const backup = encodeScene(scene, settings);
  ({ scene, settings } = next);
  selection = sceneItems()[0]?.id ?? null;
  budget.level = 0;
  resetTiming();
  rebuildList();
  applySettings();
  changeScene(false, backup);
  autosave?.flush();
}

async function importFile(file) {
  if (!file) return;
  const sequence = ++importSequence;
  try {
    if (file.size > 256 * 1024) throw new Error('A jelenetfájl legfeljebb 256 KB lehet.');
    const next = decodeScene(await file.text());
    if (sequence !== importSequence) return;
    replaceWorkingScene(next);
    note(`Jelenet importálva: ${file.name}.`);
  } catch (error) {
    if (sequence === importSequence) note('Importálási hiba. ' + error.message);
  }
}

function zoom(multiplier) {
  scene.camera.distance = clamp(scene.camera.distance * multiplier, 1.2, 45);
  changeScene(true);
}

function orbit(x, y) {
  scene.camera.yaw = wrapAngle(scene.camera.yaw + x);
  scene.camera.pitch = clamp(scene.camera.pitch + y, -85, 85);
  changeScene(true);
}

const pointers = new Map();
let moved = false;
function pairDistance() {
  const [a, b] = pointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
}

preview.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !previewRenderer) return;
  if (!pointers.size) moved = false;
  if (pointers.size >= 2) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, dx: 0, dy: 0 });
  if (pointers.size > 1) moved = true;
  preview.setPointerCapture(event.pointerId);
});

preview.addEventListener('pointermove', event => {
  const p = pointers.get(event.pointerId);
  if (!p) return;
  const distance = pointers.size === 2 ? pairDistance() : 0;
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  p.x = event.clientX;
  p.y = event.clientY;
  if (pointers.size === 2) {
    const next = pairDistance();
    if (distance > 4 && next > 4) zoom(distance / next);
    return;
  }
  p.dx += dx;
  p.dy += dy;
  if (!moved && Math.hypot(p.dx, p.dy) < 4) return;
  moved = true;
  orbit(-p.dx * 0.34, p.dy * 0.29);
  p.dx = 0;
  p.dy = 0;
});

preview.addEventListener('pointerup', event => {
  if (!pointers.delete(event.pointerId) || moved || pointers.size) return;
  const box = preview.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width * 2 - 1;
  const y = 1 - (event.clientY - box.top) / box.height * 2;
  const candidate = pickObject(scene, x, y, box.width / box.height);
  if (candidate !== null) {
    selection = candidate;
    showSelection();
    note(`Kijelölve: ${itemName(selected())}.`);
  }
});
for (const name of ['pointercancel', 'lostpointercapture']) {
  preview.addEventListener(name, event => pointers.delete(event.pointerId));
}
preview.addEventListener('wheel', event => {
  if (!previewRenderer) return;
  event.preventDefault();
  const equivalent = event.deltaY * (event.deltaMode === 1 ? 14 : event.deltaMode === 2 ? 200 : 1);
  zoom(Math.exp(clamp(equivalent, -300, 300) * 0.0015));
}, { passive: false });
preview.addEventListener('keydown', event => {
  const action = {
    ArrowLeft: () => orbit(-5, 0),
    ArrowRight: () => orbit(5, 0),
    ArrowUp: () => orbit(0, 5),
    ArrowDown: () => orbit(0, -5),
    '+': () => zoom(0.86),
    '-': () => zoom(1.16),
  }[event.key];
  if (!action) return;
  event.preventDefault();
  action();
});

function renderTiles(width, height) {
  const tiles = [];
  for (let y = 0; y < height; y += 128) {
    for (let x = 0; x < width; x += 224) {
      tiles.push({ x, y, width: Math.min(224, width - x), height: Math.min(128, height - y) });
    }
  }
  return tiles;
}

function paintTiles(renderer, tiles, signal) {
  let i = 0;
  let fence = null;
  return new Promise((resolve, reject) => {
    const step = () => {
      try {
        if (signal.aborted) {
          if (fence) renderer.releaseFence(fence);
          resolve(false);
          return;
        }
        if (fence && !renderer.isDone(fence)) {
          requestAnimationFrame(step);
          return;
        }
        if (fence) {
          renderer.releaseFence(fence);
          fence = null;
          i++;
          element('progress-bar').value = i / tiles.length;
        }
        if (i === tiles.length) {
          resolve(true);
          return;
        }
        renderer.draw(tiles[i]);
        fence = renderer.fence();
        if (!fence) throw new Error('A képszámítás megszakadt.');
        requestAnimationFrame(step);
      } catch (error) {
        if (fence) renderer.releaseFence(fence);
        reject(error);
      }
    };
    requestAnimationFrame(step);
  });
}

function detailedRenderer() {
  if (detailRenderer) return detailRenderer;
  const renderer = createRenderer(previewRenderer.software);
  if (!renderer.software) renderer.canvas.addEventListener('webglcontextlost', () => {
    if (detailRenderer === renderer) detailRenderer = null;
  });
  detailRenderer = renderer;
  return renderer;
}

async function renderImage() {
  if (renderJob || !previewRenderer) return;
  const controller = new AbortController();
  const snapshot = structuredClone(scene);
  const startedAt = revision;
  const { renderWidth: width, renderHeight: height } = settings;
  renderJob = controller;
  element('progress-bar').value = 0;
  viewControls();
  note(`Részletes render: ${width} × ${height} px.`);
  try {
    let renderer = detailedRenderer();
    const tiles = renderTiles(width, height);
    const paint = async () => {
      renderer.prepare(snapshot, width, height, 4, 2);
      return paintTiles(renderer, tiles, controller.signal);
    };
    let complete;
    try {
      complete = await paint();
    } catch (error) {
      if (renderer.software || controller.signal.aborted) throw error;
      renderer = detailRenderer = createRenderer(true);
      element('progress-bar').value = 0;
      note('A részletes kép processzoros módban folytatódik.');
      complete = await paint();
    }
    if (!complete) {
      note('A renderelés megszakítva.');
      return;
    }
    rendered.width = width;
    rendered.height = height;
    rendered.getContext('2d').drawImage(renderer.canvas, 0, 0);
    savedRender = { revision: startedAt };
    if (revision === startedAt) {
      switchView(true);
      note('Elkészült a részletes kép.');
    } else note('Elkészült a részletes kép a render indításakor megnyitott jelenetről.');
  } catch (error) {
    note('A renderelés sikertelen. ' + error.message);
  } finally {
    renderJob = null;
    viewControls();
  }
}

element('add-form').addEventListener('submit', event => {
  event.preventDefault();
  addItem(element('add-kind').value);
});
sceneList.addEventListener('click', event => {
  const button = event.target.closest('button[data-id]');
  if (!button) return;
  selection = Number(button.dataset.id);
  showSelection();
});
element('remove').addEventListener('click', removeItem);
properties.addEventListener('input', updateProperty);
properties.addEventListener('change', updateProperty);
properties.addEventListener('focusout', event => {
  if (event.target.type === 'number' && !Number.isFinite(event.target.valueAsNumber)) updateProperty(event);
});
for (const [key, input] of Object.entries(settingsControls)) input.addEventListener('change', () => updateSettings(key, input));

element('preview-view').addEventListener('click', () => switchView(false));
element('render-view').addEventListener('click', () => switchView(true));
element('render-button').addEventListener('click', renderImage);
element('cancel-render').addEventListener('click', () => renderJob?.abort());
element('save-render').addEventListener('click', () => png(rendered, 'raytracing-render.png'));
element('save-preview').addEventListener('click', savePreview);
element('reset-camera').addEventListener('click', () => {
  scene.camera = structuredClone(DEFAULT_CAMERA);
  changeScene();
});
element('zoom-out').addEventListener('click', () => zoom(1.18));
element('zoom-in').addEventListener('click', () => zoom(0.85));

element('export-button').addEventListener('click', () => {
  download(new Blob([encodeScene(scene, settings)], { type: 'application/json' }), 'raytracing-jelenet.json');
  note('A szerkeszthető jelenetfájl elkészült.');
});
element('new-scene').addEventListener('click', () => {
  if (!window.confirm('Új munkajelenetet indítasz? A jelenlegi jelenetet előtte JSON-ként exportálhatod.')) return;
  importSequence++;
  replaceWorkingScene({ scene: startingScene(), settings: { ...DEFAULT_SETTINGS } });
  note('Új munkajelenet indult.');
});
element('restore-scene').addEventListener('click', () => {
  const previous = autosave?.previous();
  if (!previous) return;
  importSequence++;
  replaceWorkingScene(previous);
  note('Az előző mentés megnyílt.');
});
element('reload-scene').addEventListener('click', () => {
  if (window.confirm('Megnyitod a tárolt jelenetet? Az itteni módosításaidat előtte JSON-ként exportálhatod.')) {
    location.reload();
  }
});
const fileInput = element('import-file');
element('import-button').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  importFile(file);
});

document.addEventListener('visibilitychange', () => {
  resetTiming();
  activeUntil = 0;
  if (document.hidden) autosave?.flush();
  else invalidate();
});
window.addEventListener('pagehide', () => autosave?.flush());
new ResizeObserver(() => invalidate()).observe(stage);
rebuildList();
applySettings();
initPreview();
