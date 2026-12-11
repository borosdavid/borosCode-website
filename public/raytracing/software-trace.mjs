import { cameraBasis, clamp, colorChannels, direction, halfSize, rotationBasis } from './scene.mjs';

const EPS = 0.001;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, t) => a + (b - a) * t;
const scale = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const offset = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const unit = v => scale(v, 1 / Math.max(Math.hypot(...v), EPS));
const linear = hex => colorChannels(hex).map(v => v ** 2.2);
const skyDirection = unit([-0.65, 0.52, -0.5]);
const toLocal = (axes, v) => [dot(axes[0], v), dot(axes[1], v), dot(axes[2], v)];

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function sky(ray) {
  const h = smooth(-0.15, 0.85, ray[1]);
  const glow = Math.max(dot(ray, skyDirection), 0) ** 7;
  return [mix(0.13, 0.025, h) + 0.38 * glow, mix(0.13, 0.035, h) + 0.27 * glow, mix(0.23, 0.08, h) + 0.47 * glow];
}

function distance(object, origin, ray) {
  const rel = offset(origin, object.position, -1);
  if (!object.axes) {
    const b = dot(rel, ray);
    const discriminant = b * b - dot(rel, rel) + object.radius * object.radius;
    if (discriminant < 0) return Infinity;
    const root = Math.sqrt(discriminant);
    const near = -b - root;
    const far = -b + root;
    return near > EPS ? near : far > EPS ? far : Infinity;
  }

  let near = -Infinity;
  let far = Infinity;
  for (let k = 0; k < 3; k++) {
    const o = dot(object.axes[k], rel);
    const d = dot(object.axes[k], ray);
    const size = object.half[k];
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(o) > size) return Infinity;
      continue;
    }
    const a = (-size - o) / d;
    const b = (size - o) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near > EPS ? near : far > EPS ? far : Infinity;
}

function closest(objects, origin, ray, visited) {
  let index = -1;
  let t = Infinity;
  for (let i = 0; i < objects.length; i++) {
    if (visited & (1 << i)) continue;
    const hit = distance(objects[i], origin, ray);
    if (hit < t) {
      t = hit;
      index = i;
    }
  }
  if (index < 0) return null;
  const object = objects[index];
  const point = offset(origin, ray, t);
  const objectPoint = offset(point, object.position, -1);
  let local = objectPoint;
  let normal;
  if (object.axes) {
    local = toLocal(object.axes, objectPoint);
    const faces = local.map((n, i) => Math.abs(Math.abs(n) - object.half[i]));
    const i = faces.indexOf(Math.min(...faces));
    normal = scale(object.axes[i], Math.sign(local[i]));
  } else normal = unit(local);
  if (dot(normal, ray) > 0) normal = scale(normal, -1);
  return { index, object, local, point, normal };
}

function tint(hit) {
  const [x, y, z] = hit.local;
  switch (hit.object.texture) {
    case 'checker': return mix(0.42, 1, (Math.floor(x * 1.15) + Math.floor(y * 1.15) + Math.floor(z * 1.15)) & 1);
    case 'stripe': return mix(0.4, 1.15, smooth(-0.18, 0.18, Math.sin((x + z) * 11)));
    case 'marble': {
      const seam = Math.abs(Math.sin(8.5 * (x + z * 0.6 + y * 0.35) + 2.7 * Math.sin(z * 3.4 + y * 4)));
      return mix(0.33, 1.12, smooth(0.01, 0.37, seam));
    }
    default: return 1;
  }
}

function transmittance(objects, hit, lightRay, limit) {
  const start = offset(hit.point, hit.normal, 2 * EPS);
  let transmission = 1;
  for (let i = 0; i < objects.length; i++) {
    if (i !== hit.index && distance(objects[i], start, lightRay) < limit) transmission *= objects[i].transparency;
    if (transmission < 0.015) return 0;
  }
  return transmission;
}

function shade(frame, hit, ray, shadows) {
  const { object, normal, point } = hit;
  const albedo = scale(object.linear, tint(hit));
  const hemisphere = normal[1] * 0.5 + 0.5;
  const lightMix = [albedo[0] * mix(0.11, 0.28, hemisphere), albedo[1] * mix(0.12, 0.3, hemisphere), albedo[2] * mix(0.16, 0.38, hemisphere)];
  for (const light of frame.lights) {
    const toLight = light.position ? offset(light.position, point, -1) : light.direction;
    const d = light.position ? Math.max(Math.hypot(...toLight), EPS) : 1;
    const l = light.position ? scale(toLight, 1 / d) : toLight;
    const diffuse = dot(normal, l);
    if (diffuse <= 0) continue;
    const received = shadows ? transmittance(frame.objects, hit, l, light.position ? d : Infinity) : 1;
    const falloff = light.position ? 1 / (1 + 0.09 * d * d) : 1;
    const highlight = Math.max(dot(normal, unit(offset(l, ray, -1))), 0) ** 34 * mix(0.08, 0.5, object.reflectivity);
    const strength = light.intensity * received * falloff;
    for (let i = 0; i < 3; i++) lightMix[i] += light.linear[i] * strength * (albedo[i] * diffuse + highlight);
  }
  return lightMix;
}

function trace(frame, ray) {
  const { origin } = frame.camera;
  let visited = 0;
  let remaining = 1;
  let result = [0, 0, 0];
  for (let layer = 0; layer < frame.objects.length; layer++) {
    const hit = closest(frame.objects, origin, ray, visited);
    if (!hit) break;
    visited |= 1 << hit.index;
    const { reflectivity, transparency } = hit.object;
    let color = shade(frame, hit, ray, frame.rays > 0);
    const reflect = frame.rays > 1 && layer === 0;
    if (reflect && reflectivity > 0.005) {
      const facing = dot(ray, hit.normal);
      const reflected = offset(ray, hit.normal, -2 * facing);
      const start = offset(hit.point, hit.normal, 2 * EPS);
      const other = closest(frame.objects, start, reflected, 1 << hit.index);
      const background = sky(reflected);
      const reflectedColor = other ? shade(frame, other, reflected, true).map((v, i) => mix(v, background[i], other.object.transparency)) : background;
      const weight = reflectivity * mix(0.62, 1, (1 - clamp(-facing, 0, 1)) ** 4);
      color = color.map((v, i) => mix(v, reflectedColor[i], weight));
    }
    const transmission = transparency * (1 - (reflect ? reflectivity * 0.22 : 0));
    result = offset(result, color, remaining * (1 - transmission));
    remaining *= transmission;
    if (remaining < 0.008) return result;
  }
  return offset(result, sky(ray), remaining);
}

export function prepareSoftwareFrame(scene, width, height, rays) {
  return {
    width, height, rays,
    camera: cameraBasis(scene.camera),
    objects: scene.objects.map(object => ({
      ...object, half: halfSize(object), axes: object.rotation ? rotationBasis(object.rotation) : null, linear: linear(object.color),
    })),
    lights: scene.lights.map(light => ({ ...light, linear: linear(light.color), direction: light.position ? null : direction(light.yaw, light.pitch) })),
  };
}

export async function renderSoftwareTile(frame, tile, canceled = () => false) {
  const { camera, width, height } = frame;
  const { forward, right, up, spread } = camera;
  const pixels = new Uint8ClampedArray(tile.width * tile.height * 4);
  const step = 2 * spread / height;
  let p = 0;
  let deadline = performance.now() + 10;
  for (let row = 0; row < tile.height; row++) {
    // Tile coordinates follow the GPU viewport, while ImageData starts at the top.
    const filmY = (height / 2 - (height - tile.y - tile.height + row + 0.5)) * step;
    const base = offset(forward, up, filmY);
    for (let column = 0; column < tile.width; column++) {
      const filmX = (tile.x + column + 0.5 - width / 2) * step;
      const c = trace(frame, unit(offset(base, right, filmX)));
      for (let i = 0; i < 3; i++) pixels[p++] = 255 * clamp(c[i] / (1 + 0.42 * c[i]), 0, 1) ** (1 / 2.2);
      pixels[p++] = 255;
    }
    if (performance.now() > deadline) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (canceled()) return null;
      deadline = performance.now() + 10;
    }
  }
  return canceled() ? null : pixels;
}
