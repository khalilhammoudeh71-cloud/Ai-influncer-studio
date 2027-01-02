import { lipMotion } from './articulation';
import { background } from './background';
import { createExpression } from './expression';
import { shapes } from './performance.json';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { loadFaceModel, standbyDetector, withPortraitDetector } from './portraitSetup';
import { clamp, type SpeechPose } from './motion';

type Point = { x: number; y: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lips = [
  [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308],
  [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
];
const eyes = [
  [
    [33, 246, 161, 160, 159, 158, 157, 173, 133],
    [33, 7, 163, 144, 145, 153, 154, 155, 133],
  ],
  [
    [362, 398, 384, 385, 386, 387, 388, 466, 263],
    [362, 382, 381, 380, 374, 373, 390, 249, 263],
  ],
];

async function openDetector(signal: AbortSignal) {
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  signal.throwIfAborted();
  return loadFaceModel(signal, reader => FaceLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetBuffer: reader, delegate: 'CPU' },
    numFaces: 2,
    runningMode: 'IMAGE',
  }));
}

async function detect(photo: HTMLImageElement, model: FaceLandmarker, signal: AbortSignal) {
  const image = document.createElement('canvas');
  const scale = Math.min(1, 1500 / Math.max(photo.naturalWidth, photo.naturalHeight));
  const w = (image.width = Math.round(photo.naturalWidth * scale));
  const h = (image.height = Math.round(photo.naturalHeight * scale));
  image.getContext('2d')!.drawImage(photo, 0, 0, w, h);
  let faces = model.detect(image).faceLandmarks;
  // A distant face may be too small at whole-image scale. Only retry with a unique subject.
  if (!faces.length) {
    const { findFaces } = await import('../detectFaceFocus');
    const found = await findFaces(image);
    signal.throwIfAborted();
    if (found.length === 1) {
      const face = found[0],
        size = Math.min(w, h, face.width * w * 1.6);
      const x = clamp(face.x * w - size / 2, 0, w - size),
        y = clamp(face.y * h - size / 2, 0, h - size);
      const crop = document.createElement('canvas');
      crop.width = crop.height = 512;
      crop.getContext('2d')!.drawImage(image, x, y, size, size, 0, 0, 512, 512);
      faces = model.detect(crop).faceLandmarks.map((row) =>
        row.map((p) => ({
          ...p,
          x: (x + p.x * size) / w,
          y: (y + p.y * size) / h,
          z: (p.z * size) / w,
        })),
      );
    }
  }
  if (faces.length !== 1) throw Error('Choose a reference photo with one clear face.');
  const pts = faces[0].slice(0, 468).map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w }));
  const width = distance(pts[234], pts[454]);
  const tilt = Math.atan2(pts[263].y - pts[33].y, pts[263].x - pts[33].x);
  const yaw = Math.atan2(pts[263].z - pts[33].z, distance(pts[33], pts[263]));
  if (Math.abs(tilt) > 0.48 || Math.abs(yaw) > 0.7)
    throw Error('Choose a front-facing photo to animate this face.');
  if (
    width < 40 ||
    distance(pts[61], pts[291]) < width * 0.19 ||
    [13, 14, 61, 291, 33, 263].some((i) => pts[i].x < 0 || pts[i].x > w || pts[i].y < 0 || pts[i].y > h)
  )
    throw Error('Choose a closer, front-facing reference photo.');
  return { image, pts, width };
}

// The MediaPipe topology leaves three openings. Bridge the eyelids with the original
// eye texture and give the inner lips a separate recessed oral surface.
function mesh(pts: Point[], diagonal: number) {
  const indices = FaceLandmarker.FACE_LANDMARKS_TESSELATION.map((edge) => edge.start);
  function strip(a: number[], b: number[]) {
    for (let i = 1; i < a.length; i++) indices.push(a[i - 1], a[i], b[i - 1], b[i - 1], a[i], b[i]);
  }
  for (const [top, bottom] of eyes) strip(top, bottom);
  const oval = FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map((edge) => edge.start);
  // Extend the surface to the hair, neck and background. The outside ring is fixed.
  const origin = pts[168];
  let inner = oval;
  const far = Math.max(6, (diagonal * 4) / distance(pts[234], pts[454]));
  for (const factor of [1.35, 1.85, 2.65, 4, far]) {
    const outer = oval.map(
      (i) =>
        pts.push({
          x: origin.x + (pts[i].x - origin.x) * factor,
          y: origin.y + (pts[i].y - origin.y) * factor,
          z: pts[i].z,
        }) - 1,
    );
    strip([...inner, inner[0]], [...outer, outer[0]]);
    inner = outer;
  }
  const mouthStart = indices.length;
  strip(lips[0], lips[1]);
  return { indices: new Uint16Array(indices), mouthStart };
}

const vertex = `
attribute vec3 position;
attribute vec4 uv;
attribute vec2 upperLip;
varying vec2 tex;
varying vec2 local;
varying vec2 rim;
varying vec2 screen;
void main() {
  tex=uv.xy;
  local=uv.zw;
  rim=upperLip;
  screen=position.xy*vec2(.5,-.5)+.5;
  gl_Position=vec4(position,1.0);
}`;
const fragment = `
precision highp float;
uniform sampler2D portrait;
uniform sampler2D backdrop;
uniform float layered;
uniform float resting;
uniform float roundness;
uniform float interior;
uniform float gap;
uniform vec4 leftEye;
uniform vec4 rightEye;
uniform vec2 gaze;
varying vec2 tex;
varying vec2 local;
varying vec2 rim;
varying vec2 screen;

vec2 look(vec4 eye) {
  vec2 delta=(tex-eye.xy)/eye.zw;
  return gaze*eye.zw*(1.0-smoothstep(.16,.48,length(delta)));
}
void main() {
  vec2 uv=tex-look(leftEye)-look(rightEye);
  vec3 rgb=texture2D(portrait,uv).rgb;
  if(interior>.5){
    float x=abs(local.x);
    float y=local.y;
    // Upper teeth stay anchored while the jaw drops. Keep the reference
    // texture at its own height instead of stretching it over the opening.
    float side=1.0-smoothstep(.38,.98,x);
    float shade=smoothstep(.02,.34,y)*(1.0-smoothstep(.84,1.0,y));
    float depth=y*gap;
    float edge=(.054-.026*roundness)*(1.0-.62*x*x);
    float enamel=(1.0-smoothstep(edge-.009,edge+.009,depth))*side;
    vec3 inside=vec3(.105,.037,.041)+vec3(.18,.048,.045)*smoothstep(.55,.99,y)*side;
    float light=.38+.49*side;
    float seam=1.0-.10*(1.0-smoothstep(.01,.065,abs(fract(x*3.2+.5)-.5)));
    vec3 oral=mix(inside,vec3(.86,.78,.73)*light*seam,enamel*(1.0-.46*roundness));
    oral*=.48+.52*shade;
    float ratio=gap/max(.008,resting);
    vec3 original=texture2D(portrait,mix(rim,tex,min(ratio,1.0/max(.001,y)))).rgb;
    float visible=smoothstep(.018,.062,resting);
    float reveal=smoothstep(1.0,1.24,ratio);
    float cut=1.0-smoothstep(.78,1.0,y*ratio);
    vec3 smile=mix(rgb,mix(inside,original,cut),reveal);
    rgb=mix(oral,smile,visible);
  } else if(layered>.5){
    vec4 plate=texture2D(backdrop,screen);
    vec3 scene=mix(texture2D(portrait,screen).rgb,plate.rgb,smoothstep(.08,.88,plate.a));
    float alpha=smoothstep(.04,.79,texture2D(backdrop,tex).a);
    rgb=mix(scene,rgb,alpha);
  }
  gl_FragColor=vec4(rgb,1.0);
}`;

// Duplicate mouth vertices to interpolate local coordinates independently of the photograph.
function buildSurface(pts: Point[], width: number, height: number) {
  const { indices, mouthStart } = mesh(pts, Math.hypot(width, height));
  const local = new Map<number, [number, number]>();
  for (const [row, ids] of lips.entries())
    ids.forEach((id, i) => {
      local.set(id, [(i - 5) / 5, i === 0 || i === 10 ? 0.5 : row]);
    });
  const mouthIDs = [...local.keys()];
  const n = pts.length;
  for (let i = mouthStart; i < indices.length; i++) indices[i] = n + mouthIDs.indexOf(indices[i]);
  const uv = new Float32Array((n + mouthIDs.length) * 6);
  [...pts, ...mouthIDs.map((id) => pts[id])].forEach((p, i) => {
    const id = mouthIDs[i - n];
    const lower = lips[1].indexOf(id);
    const upper = lower < 0 ? p : pts[lips[0][lower]];
    uv.set([p.x / width, p.y / height, ...(local.get(id) ?? [0, 0]), upper.x / width, upper.y / height], i * 6);
  });
  return { indices, mouthStart, uv, mouthIDs };
}

function renderer(canvas: HTMLCanvasElement, photo: HTMLCanvasElement, pts: Point[], plate?: ImageData) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true });
  if (!gl) throw Error('Enable WebGL in your browser to show the talking avatar.');
  const { indices, mouthStart, uv, mouthIDs } = buildSurface(pts, photo.width, photo.height);
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Could not prepare 3D rendering.');
  gl.useProgram(program);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
  const location = (name: string) => gl.getUniformLocation(program, name);
  const back = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, back);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate ?? new ImageData(1, 1));
  gl.uniform1i(location('backdrop'), 1);
  gl.uniform1f(location('layered'), plate ? 1 : 0);
  for (const [i, [row]] of eyes.entries()) {
    const a = pts[row[0]],
      b = pts[row[row.length - 1]],
      span = distance(a, b);
    gl.uniform4f(
      location(i ? 'rightEye' : 'leftEye'),
      (a.x + b.x) / 2 / photo.width,
      (a.y + b.y) / 2 / photo.height,
      span / photo.width,
      (span * 0.48) / photo.height,
    );
  }
  const gaze = location('gaze');
  const faces = gl.createBuffer(),
    coords = gl.createBuffer(),
    vertices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, coords);
  gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const attr = (name: string, n: number) => {
    const i = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0);
  };
  for (const [name, components, offset] of [['uv', 4, 0], ['upperLip', 2, 16]] as const) {
    const index = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, components, gl.FLOAT, false, 24, offset);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  attr('position', 3);
  const interior = gl.getUniformLocation(program, 'interior');
  const gap = gl.getUniformLocation(program, 'gap');
  const roundness = location('roundness');
  const pos = new Float32Array((pts.length + mouthIDs.length) * 3);
  gl.uniform1f(location('resting'), distance(pts[13], pts[14]) / distance(pts[61], pts[291]));
  return {
    pos,
    draw(open: number, round: number, gazeX: number, gazeY: number) {
      gl.uniform2f(gaze, gazeX, gazeY);
      if (gl.isContextLost()) throw Error('Rendering paused. Try reopening the avatar.');
      mouthIDs.forEach((id, i) => {
        const base = (pts.length + i) * 3;
        pos[base] = pos[id * 3];
        pos[base + 1] = pos[id * 3 + 1];
        pos[base + 2] = pos[id * 3 + 2] + 0.002;
      });
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
      gl.uniform1f(interior, 0);
      gl.drawElements(gl.TRIANGLES, mouthStart, gl.UNSIGNED_SHORT, 0);
      gl.uniform1f(interior, 1);
      gl.uniform1f(gap, open);
      gl.uniform1f(roundness, round);
      gl.drawElements(gl.TRIANGLES, indices.length - mouthStart, gl.UNSIGNED_SHORT, mouthStart * 2);
    },
    close() {
      gl.deleteTexture(texture);
      gl.deleteTexture(back);
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(coords);
      gl.deleteBuffer(faces);
      gl.deleteProgram(program);
    },
  };
}

async function decodePhoto(url: string, signal: AbortSignal) {
  const photo = new Image();
  photo.crossOrigin = 'anonymous';
  try {
    // Refresh expired signed links and resolve private workspace references on demand.
    if (url.startsWith('supabase-media://') || url.includes('/storage/v1/object/sign/workspace-media/')) {
      const { resolvePortraitUrl } = await import('../../services/workspaceMediaService');
      url = await resolvePortraitUrl(url);
    }
    signal.throwIfAborted();
    photo.src = url;
    await photo.decode();
  } catch {
    throw Error('Couldn’t open this photo. Try another reference.');
  }
  signal.throwIfAborted();
  return photo;
}

const detectors = standbyDetector(openDetector);
export const warmPortraitDetector = detectors.warm;

export function readPortrait(url: string, signal: AbortSignal) {
  return withPortraitDetector(() => decodePhoto(url, signal), () => detectors.take(signal),
    (photo, model) => detect(photo, model, signal), signal);
}

export async function createPortrait(
  canvas: HTMLCanvasElement, reference: Awaited<ReturnType<typeof readPortrait>>, signal: AbortSignal,
) {
  const { image, pts, width } = reference;
  signal.throwIfAborted();
  const plate = await background(image, signal).catch(() => undefined);
  signal.throwIfAborted();
  // Use the entire source plane, including the shoulders and lower body.
  // A recognition crop must never change the camera or the output dimensions.
  canvas.width = image.width;
  canvas.height = image.height;
  const surface = renderer(canvas, image, pts, plate);
  const expression = createExpression();
  const center = pts[168],
    lip = pts[13],
    lipWidth = distance(pts[61], pts[291]);
  const roll = Math.atan2(pts[291].y - pts[61].y, pts[291].x - pts[61].x);
  const c = Math.cos(roll),
    s = Math.sin(roll);
  const natural = distance(lip, pts[14]);
  const blink = new Float32Array(pts.length);
  for (const [top, bottom] of eyes)
    top.forEach((id, i) => {
      const dy = pts[bottom[i]].y - pts[id].y;
      blink[id] = dy * 0.78;
      blink[bottom[i]] = -dy * 0.21;
    });
  const rig = pts.map((p, i) => {
    const x = p.x - center.x,
      y = p.y - center.y,
      z = p.z - center.z;
    const radius = clamp(Math.min(p.x, image.width - p.x, p.y, image.height - p.y) / (0.18 * width));
    const ring = Math.floor((i - 468) / 36);
    const influence = i < 468 ? 1 : ([0.93, 0.64, 0.25, 0.06, 0][ring] ?? 0);
    const weight = influence * radius;
    // Where the head meets the neck, transfer some of the translation to
    // the shoulders while progressively damping rigid rotation.
    const shoulder = clamp((y / width - 0.66) * 2) * clamp((3.2 - y / width) * 0.67) * radius;
    const contact =
      clamp(1 - Math.abs(p.x - lip.x) / (0.45 * lipWidth)) *
      clamp(1 - Math.abs(p.y - pts[14].y) / (0.33 * lipWidth));
    return { x, y, z, weight, shoulder, contact, shape: shapes[i] };
  });
  const offset = new Float32Array(pts.length * 3);
  const projection = clamp((pts[263].z - pts[33].z) / distance(pts[263], pts[33]), -0.55, 0.55);
  const unit = width / 4096;
  return {
    close: surface.close,
    frame(pose: SpeechPose, time: number, still: boolean) {
      const state = expression(pose, time, still);
      const { wide, round, bite } = pose;
      const motion = lipMotion(pose, state.speaking, natural, lipWidth, width);
      const jaw = motion.travel / width;
      const spread = 0.34 * wide + 0.26 * state.smile - 0.08 * round;
      const pout = 0.57 * round;
      const brow = state.brow;
      const { pos } = surface;
      for (let i = 0; i < 468; i++) {
        const { shape: b, contact } = rig[i];
        const dx = unit * (b[0] * jaw + b[3] * pout + b[6] * spread + b[9] * brow);
        const dy =
          unit * (b[1] * jaw + b[4] * pout + b[7] * spread + b[10] * brow) +
          blink[i] * state.blink -
          contact * bite * lipWidth * 0.032;
        const dz = unit * (b[2] * jaw + b[5] * pout + b[8] * spread + b[11] * brow);
        offset[3 * i] = dx * c - dy * s + dz * projection;
        offset[3 * i + 1] = dy * c + dx * s;
        offset[3 * i + 2] = dz;
      }
      // Fit the inner lip contours as opposing pairs. The expression basis
      // handles cheek and chin motion while each contact stays watertight.
      for (let k = 1; k < 10; k++) {
        const a = lips[0][k],
          b = lips[1][k];
        const x = pts[b].x - pts[a].x + offset[3 * b] - offset[3 * a];
        const y = pts[b].y - pts[a].y + offset[3 * b + 1] - offset[3 * a + 1];
        const rest = (pts[b].y - pts[a].y) * c - (pts[b].x - pts[a].x) * s;
        const along = (pts[a].x - lip.x) * c + (pts[a].y - lip.y) * s;
        const half = distance(lip, pts[along < 0 ? 78 : 308]);
        const profile = clamp(1 - (along / half) ** 2) ** (1.15 + round);
        const desired = (motion.gap - natural * motion.neutral) * profile + rest * motion.neutral;
        const correction = desired - (y * c - x * s);
        offset[3 * a] += s * 0.19 * correction;
        offset[3 * a + 1] -= c * 0.19 * correction;
        offset[3 * b] -= s * 0.81 * correction;
        offset[3 * b + 1] += c * 0.81 * correction;
      }
      const ct = Math.cos(state.yaw),
        st = Math.sin(state.yaw);
      const cp = Math.cos(state.pitch),
        sp = Math.sin(state.pitch);
      const cr = Math.cos(state.roll),
        sr = Math.sin(state.roll);
      for (let i = 0; i < pts.length; i++) {
        const r = rig[i],
          weight = r.weight;
        const x = r.x + offset[3 * i],
          y = r.y + offset[3 * i + 1],
          z = r.z + offset[3 * i + 2];
        const X = ct * x + st * z,
          Z = ct * z - st * x,
          Y = cp * y - sp * Z;
        const tx = (cr * X - sr * Y) * state.scale,
          ty = (sr * X + cr * Y) * state.scale;
        const follow = r.shoulder * (1 - weight);
        const px = center.x + x + (tx - x + state.x * width) * weight + state.x * width * 0.46 * follow;
        const py =
          center.y +
          y +
          (ty - y + state.y * width) * weight +
          (state.shoulder * width + state.roll * x * 0.21) * follow;
        pos[3 * i] = (px * 2) / image.width - 1;
        pos[3 * i + 1] = 1 - (py * 2) / image.height;
        pos[3 * i + 2] = clamp(((cp * Z + sp * y) / width) * 0.15, -0.85, 0.85);
      }
      surface.draw(motion.gap / lipWidth, round, state.gaze, state.gazeY);
    },
  };
}
