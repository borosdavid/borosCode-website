import { cameraBasis, colorChannels, direction, halfSize, LIGHT_TYPES, MAX_LIGHTS, MAX_OBJECTS, rotationBasis, TEXTURES } from './scene.mjs';

const vertexSource = `#version 300 es
void main() {
  vec2 points[3] = vec2[](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
  gl_Position = vec4(points[gl_VertexID], 0, 1);
}
`;

const fragmentSource = `#version 300 es
precision highp float;
precision highp int;

const int MAX_OBJECTS = ${MAX_OBJECTS};
const int MAX_LIGHTS = ${MAX_LIGHTS};
const float FAR = 10000.0;
const float EPS = 0.001;
out vec4 outColor;
uniform vec2 resolution;
uniform vec3 eye, forward, right, up;
uniform float spread;
uniform int objectCount, lightCount, samples, rays;
uniform vec4 centers[MAX_OBJECTS];
uniform vec4 extents[MAX_OBJECTS];
uniform vec4 materials[MAX_OBJECTS];
uniform vec3 colors[MAX_OBJECTS];
uniform mat3 rotations[MAX_OBJECTS];
uniform vec4 lights[MAX_LIGHTS];
uniform vec4 lightColors[MAX_LIGHTS];

struct Hit { int id; float distance; vec3 normal; vec3 local; };

vec3 sky(vec3 d) {
  float h = smoothstep(-0.15, 0.85, d.y);
  vec3 base = mix(vec3(0.13, 0.13, 0.23), vec3(0.025, 0.035, 0.08), h);
  float glow = pow(max(dot(d, normalize(vec3(-0.65, 0.52, -0.5))), 0.0), 7.0);
  return base + vec3(0.38, 0.27, 0.47) * glow;
}

float intersection(int id, vec3 origin, vec3 ray, out vec3 local, out vec3 normal) {
  vec3 offset = origin - centers[id].xyz;
  vec3 halfSize = extents[id].xyz;
  if (centers[id].w == 0.0) {
    float b = dot(offset, ray);
    float disc = b * b - dot(offset, offset) + halfSize.x * halfSize.x;
    if (disc < 0.0) return FAR;
    float root = sqrt(disc);
    float t = -b - root;
    if (t <= EPS) t = -b + root;
    if (t <= EPS) return FAR;
    local = offset + t * ray;
    normal = normalize(local);
    return t;
  }

  mat3 basis = rotations[id];
  vec3 o = offset * basis;
  vec3 d = ray * basis;
  if (any(greaterThan(mix(vec3(0), abs(o) - halfSize, lessThan(abs(d), vec3(0.000001))), vec3(0)))) return FAR;
  vec3 safeDirection = mix(d, mix(vec3(-0.000001), vec3(0.000001), greaterThanEqual(d, vec3(0))), lessThan(abs(d), vec3(0.000001)));
  vec3 a = (-halfSize - o) / safeDirection;
  vec3 b = (halfSize - o) / safeDirection;
  vec3 lo = min(a, b), hi = max(a, b);
  float nearT = max(lo.x, max(lo.y, lo.z));
  float farT = min(hi.x, min(hi.y, hi.z));
  if (farT < nearT || farT <= EPS) return FAR;
  float t = nearT > EPS ? nearT : farT;
  local = o + t * d;
  vec3 face = abs(abs(local) - halfSize);
  vec3 n;
  if (face.x <= face.y && face.x <= face.z) n = vec3(sign(local.x), 0, 0);
  else if (face.y <= face.z) n = vec3(0, sign(local.y), 0);
  else n = vec3(0, 0, sign(local.z));
  normal = basis * n;
  return t;
}

Hit closest(vec3 origin, vec3 ray, int ignored, int visited) {
  Hit result = Hit(-1, FAR, vec3(0), vec3(0));
  for (int i = 0; i < objectCount; ++i) {
    if (i == ignored || (visited & (1 << i)) != 0) continue;
    vec3 local, normal;
    float t = intersection(i, origin, ray, local, normal);
    if (t < result.distance) result = Hit(i, t, normal, local);
  }
  return result;
}

vec3 textureColor(Hit hit) {
  vec3 p = hit.local;
  float pattern = materials[hit.id].z;
  float tint = 1.0;
  if (pattern == 1.0) {
    float square = mod(dot(floor(p * 1.15), vec3(1)), 2.0);
    tint = mix(0.42, 1.0, square);
  } else if (pattern == 2.0) {
    tint = mix(0.4, 1.15, smoothstep(-0.18, 0.18, sin((p.x + p.z) * 11.0)));
  } else if (pattern == 3.0) {
    float seam = abs(sin(8.5 * (p.x + p.z * 0.6 + p.y * 0.35) + 2.7 * sin(p.z * 3.4 + p.y * 4.0)));
    tint = mix(0.33, 1.12, smoothstep(0.01, 0.37, seam));
  }
  return colors[hit.id] * tint;
}

float visibility(vec3 origin, vec3 direction, float maximum, int ignored) {
  float transmission = 1.0;
  for (int i = 0; i < objectCount; ++i) {
    if (i == ignored) continue;
    vec3 local, normal;
    float distance = intersection(i, origin, direction, local, normal);
    if (distance < maximum) transmission *= materials[i].x;
    if (transmission < 0.015) return 0.0;
  }
  return transmission;
}

vec3 directLight(Hit hit, vec3 p, vec3 view, bool shadows) {
  vec3 albedo = textureColor(hit);
  vec3 n = hit.normal;
  vec3 result = albedo * mix(vec3(0.11, 0.12, 0.16), vec3(0.28, 0.30, 0.38), n.y * 0.5 + 0.5);
  for (int i = 0; i < lightCount; ++i) {
    bool isPoint = lights[i].w == 0.0;
    vec3 toLight = isPoint ? lights[i].xyz - p : lights[i].xyz;
    float distance = max(length(toLight), EPS);
    vec3 l = toLight / distance;
    float diffuse = max(dot(n, l), 0.0);
    if (diffuse <= 0.0) continue;
    float amount = shadows ? visibility(p + n * (EPS * 2.0), l, isPoint ? distance : FAR, hit.id) : 1.0;
    float falloff = isPoint ? 1.0 / (1.0 + 0.09 * distance * distance) : 1.0;
    vec3 halfVector = view + l;
    float highlight = pow(max(dot(n, halfVector / max(length(halfVector), EPS)), 0.0), 34.0);
    float glossy = mix(0.08, 0.5, materials[hit.id].y);
    result += lightColors[i].rgb * (lightColors[i].a * amount * falloff) *
      (albedo * diffuse + vec3(highlight * glossy));
  }
  return result;
}

vec3 trace(vec3 origin, vec3 ray) {
  vec3 result = vec3(0.0);
  float remaining = 1.0;
  int visited = 0;
  for (int layer = 0; layer < MAX_OBJECTS; ++layer) {
    Hit hit = closest(origin, ray, -1, visited);
    if (hit.id < 0) return result + remaining * sky(ray);
    visited |= 1 << hit.id;
    vec3 p = origin + ray * hit.distance;
    if (dot(hit.normal, ray) > 0.0) hit.normal *= -1.0;
    vec3 color = directLight(hit, p, -ray, rays > 0);
    float reflectivity = materials[hit.id].y;
    if (rays > 1 && reflectivity > 0.005 && layer == 0) {
      vec3 reflected = reflect(ray, hit.normal);
      vec3 start = p + hit.normal * (EPS * 2.0);
      Hit other = closest(start, reflected, hit.id, 0);
      vec3 reflection = other.id < 0 ? sky(reflected) :
        mix(directLight(other, start + reflected * other.distance, -reflected, true), sky(reflected), materials[other.id].x);
      float fresnel = pow(1.0 - clamp(dot(-ray, hit.normal), 0.0, 1.0), 4.0);
      color = mix(color, reflection, reflectivity * mix(0.62, 1.0, fresnel));
    }
    float transparency = materials[hit.id].x;
    float reflectedShare = rays > 1 && layer == 0 ? reflectivity * 0.22 : 0.0;
    float opacity = 1.0 - transparency * (1.0 - reflectedShare);
    result += remaining * opacity * color;
    remaining *= 1.0 - opacity;
    if (remaining < 0.008) return result;
  }
  return result + remaining * sky(ray);
}

void main() {
  vec2 offsets[4] = vec2[](vec2(-0.27, -0.13), vec2(0.15, -0.32), vec2(-0.12, 0.28), vec2(0.31, 0.17));
  vec3 radiance = vec3(0);
  for (int i = 0; i < samples; i++) {
    vec2 samplePoint = samples == 1 ? gl_FragCoord.xy : gl_FragCoord.xy + offsets[i];
    vec2 film = (samplePoint * 2.0 - resolution) / resolution.y * spread;
    vec3 ray = normalize(forward + right * film.x + up * film.y);
    radiance += trace(eye, ray);
  }
  radiance /= float(samples);
  vec3 color = pow(clamp(radiance / (1.0 + 0.42 * radiance), 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(color, 1.0);
}
`;

const neutralRotation = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const linearColor = hex => colorChannels(hex).map(v => v ** 2.2);

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message || 'A shader fordítása sikertelen.');
  }
  return shader;
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('Ez a böngésző nem tud WebGL 2 grafikát megjeleníteni.');
    const program = gl.createProgram();
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'A renderelő program indítása sikertelen.');
    }
    this.canvas = canvas;
    this.gl = gl;
    this.program = program;
    const arrayNames = ['centers', 'extents', 'materials', 'colors', 'rotations', 'lights', 'lightColors'];
    const names = ['resolution', 'eye', 'forward', 'right', 'up', 'spread', 'objectCount', 'lightCount', 'samples', 'rays', ...arrayNames];
    this.location = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, arrayNames.includes(name) ? name + '[0]' : name)]));
  }

  prepare(scene, width, height, samples, rays) {
    const { gl, canvas, location: loc } = this;
    const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    if (width > maxWidth || height > maxHeight) throw new Error('A kiválasztott felbontás túl nagy ehhez az eszközhöz.');
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) {
      throw new Error('A böngésző nem tudta lefoglalni a kiválasztott felbontást.');
    }
    gl.useProgram(this.program);
    gl.viewport(0, 0, width, height);
    const camera = cameraBasis(scene.camera);
    gl.uniform2f(loc.resolution, width, height);
    gl.uniform3fv(loc.eye, camera.origin);
    gl.uniform3fv(loc.forward, camera.forward);
    gl.uniform3fv(loc.right, camera.right);
    gl.uniform3fv(loc.up, camera.up);
    gl.uniform1f(loc.spread, camera.spread);
    gl.uniform1i(loc.samples, samples);
    gl.uniform1i(loc.rays, rays);
    gl.uniform1i(loc.objectCount, scene.objects.length);
    gl.uniform1i(loc.lightCount, scene.lights.length);

    if (scene.objects.length) {
      gl.uniform4fv(loc.centers, scene.objects.flatMap(obj => [...obj.position, obj.type === 'sphere' ? 0 : 1]));
      gl.uniform4fv(loc.extents, scene.objects.flatMap(obj => [...halfSize(obj), 0]));
      gl.uniform4fv(loc.materials, scene.objects.flatMap(obj => [obj.transparency, obj.reflectivity, TEXTURES.indexOf(obj.texture), 0]));
      gl.uniform3fv(loc.colors, scene.objects.flatMap(obj => linearColor(obj.color)));
      gl.uniformMatrix3fv(loc.rotations, false, scene.objects.flatMap(obj => obj.rotation ? rotationBasis(obj.rotation).flat() : neutralRotation));
    }
    if (scene.lights.length) {
      gl.uniform4fv(loc.lights, scene.lights.flatMap(light => [
        ...(light.position ?? direction(light.yaw, light.pitch)), LIGHT_TYPES.indexOf(light.type),
      ]));
      gl.uniform4fv(loc.lightColors, scene.lights.flatMap(light => [...linearColor(light.color), light.intensity]));
    }
  }

  draw(tile) {
    const { gl } = this;
    if (tile) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(tile.x, tile.y, tile.width, tile.height);
    } else {
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  fence() {
    const { gl } = this;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return fence;
  }

  releaseFence(fence) {
    this.gl.deleteSync(fence);
  }

  isDone(fence) {
    if (!fence) return true;
    const state = this.gl.clientWaitSync(fence, 0, 0);
    if (state === this.gl.WAIT_FAILED) throw new Error('A GPU számítása megszakadt.');
    return state !== this.gl.TIMEOUT_EXPIRED;
  }
}
