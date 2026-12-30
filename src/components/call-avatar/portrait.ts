import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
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

async function detect(photo: HTMLImageElement, signal: AbortSignal) {
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  signal.throwIfAborted();
  const model = await FaceLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/face_landmarker.task', delegate: 'CPU' },
    numFaces: 2,
    runningMode: 'IMAGE',
  });
  try {
    signal.throwIfAborted();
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
      width < 68 ||
      distance(pts[61], pts[291]) < width * 0.19 ||
      [13, 14, 61, 291, 33, 263].some((i) => pts[i].x < 0 || pts[i].x > w || pts[i].y < 0 || pts[i].y > h)
    )
      throw Error('Choose a closer, front-facing reference photo.');
    return { image, pts, width };
  } finally {
    model.close();
  }
}

// Segment the person once, locally. Keep the uncut portrait if the optional mask is unavailable.
async function backdrop(image: HTMLCanvasElement, signal: AbortSignal) {
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  signal.throwIfAborted();
  const model = await ImageSegmenter.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/selfie.tflite', delegate: 'CPU' },
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
  try {
    signal.throwIfAborted();
    const small = document.createElement('canvas');
    small.width = 512;
    small.height = Math.round((512 * image.height) / image.width);
    small.getContext('2d')!.drawImage(image, 0, 0, small.width, small.height);
    const result = model.segment(small);
    try {
      const background = result.confidenceMasks?.[model.getLabels().indexOf('background')];
      if (!background) return;
      const confidence = background.getAsFloat32Array();
      const mask = document.createElement('canvas');
      mask.width = background.width;
      mask.height = background.height;
      const ctx = mask.getContext('2d')!;
      const alpha = ctx.createImageData(mask.width, mask.height);
      for (let i = 0; i < confidence.length; i++)
        alpha.data[4 * i + 3] = 255 * clamp((confidence[i] - 0.08) * 1.15);
      ctx.putImageData(alpha, 0, 0);
      image.getContext('2d')!.drawImage(mask, 0, 0, image.width, image.height);
    } finally {
      result.close();
    }
  } finally {
    model.close();
  }
}

// The MediaPipe topology leaves three openings. Bridge the eyelids with the original
// eye texture and give the inner lips a separate recessed oral surface.
function mesh(pts: Point[]) {
  const indices = FaceLandmarker.FACE_LANDMARKS_TESSELATION.map((edge) => edge.start);
  function strip(a: number[], b: number[]) {
    for (let i = 1; i < a.length; i++) indices.push(a[i - 1], a[i], b[i - 1], b[i - 1], a[i], b[i]);
  }
  for (const [top, bottom] of eyes) strip(top, bottom);
  const oval = FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map((edge) => edge.start);
  // Extend the surface to the hair, neck and background. The outside ring is fixed.
  const origin = pts[168];
  let inner = oval;
  for (const factor of [1.35, 2, 12]) {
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

const vertex =
  'attribute vec3 position; attribute vec4 uv; varying vec2 tex; varying vec2 local; void main(){tex=uv.xy; local=uv.zw; gl_Position=vec4(position,1.0);}';
const fragment = [
  'precision mediump float;',
  'uniform sampler2D portrait; varying vec2 tex;',
  'varying vec2 local; uniform float original; uniform float interior; uniform float gap;',
  'void main(){',
  ' vec3 rgb = texture2D(portrait,tex).rgb;',
  ' if(interior>0.5){',
  '  float x = abs(local.x); float y = local.y;',
  '  float side = 1.0-smoothstep(0.34,0.94,x);',
  '  float teeth = (1.0-smoothstep(0.24,0.29,y*gap+0.17*x*x))*side;',
  '  float tongue = smoothstep(0.48,1.0,y)*side;',
  '  vec3 oral = vec3(0.135,0.048,0.052) + tongue*vec3(0.31,0.091,0.1);',
  '  float seam = 0.89+0.11*smoothstep(0.0,0.09,abs(fract(x*3.45+0.025)-0.03));',
  '  oral = mix(oral,vec3(0.89,0.82,0.74)*seam,teeth);',
  '  oral *= 0.42+0.58*smoothstep(0.0,0.23,y);',
  '  rgb=mix(oral,rgb,original);',
  ' }',
  ' gl_FragColor=vec4(rgb,1.0);',
  '}',
].join('\n');

// Duplicate mouth vertices to interpolate local coordinates independently of the photograph.
function buildSurface(pts: Point[], width: number, height: number) {
  const { indices, mouthStart } = mesh(pts);
  const local = new Map<number, [number, number]>();
  for (const [row, ids] of lips.entries())
    ids.forEach((id, i) => {
      local.set(id, [(i - 5) / 5, i === 0 || i === 10 ? 0.5 : row]);
    });
  const mouthIDs = [...local.keys()];
  const n = pts.length;
  for (let i = mouthStart; i < indices.length; i++) indices[i] = n + mouthIDs.indexOf(indices[i]);
  const uv = new Float32Array((n + mouthIDs.length) * 4);
  [...pts, ...mouthIDs.map((id) => pts[id])].forEach((p, i) => {
    uv.set([p.x / width, p.y / height, ...(i >= n ? local.get(mouthIDs[i - n])! : [0, 0])], i * 4);
  });
  return { indices, mouthStart, uv, mouthIDs };
}

function renderer(canvas: HTMLCanvasElement, photo: HTMLCanvasElement, pts: Point[]) {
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
  attr('uv', 4);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  attr('position', 3);
  const interior = gl.getUniformLocation(program, 'interior');
  const gap = gl.getUniformLocation(program, 'gap');
  const original = gl.getUniformLocation(program, 'original');
  const pos = new Float32Array((pts.length + mouthIDs.length) * 3);
  const natural = distance(pts[13], pts[14]) / distance(pts[61], pts[291]);
  return {
    pos,
    draw(open: number) {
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
      gl.uniform1f(gap, Math.max(0.37, open + natural * 2.8));
      gl.uniform1f(original, clamp(natural * 11) * (1 - open * 0.55));
      gl.drawElements(gl.TRIANGLES, indices.length - mouthStart, gl.UNSIGNED_SHORT, mouthStart * 2);
    },
    close() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(coords);
      gl.deleteBuffer(faces);
      gl.deleteProgram(program);
    },
  };
}

export async function createPortrait(canvas: HTMLCanvasElement, url: string, signal: AbortSignal) {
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
  const { image, pts, width } = await detect(photo, signal);
  signal.throwIfAborted();
  await backdrop(image, signal).catch(() => {});
  signal.throwIfAborted();
  const surface = renderer(canvas, image, pts);
  const center = pts[168],
    chin = pts[152],
    lip = pts[13],
    lipWidth = distance(pts[61], pts[291]);
  const roll = Math.atan2(pts[291].y - pts[61].y, pts[291].x - pts[61].x);
  const c = Math.cos(roll),
    s = Math.sin(roll);
  const blink = new Float32Array(pts.length);
  for (const [top, bottom] of eyes)
    top.forEach((id, i) => {
      const dy = pts[bottom[i]].y - pts[id].y;
      blink[id] = dy * 0.75;
      blink[bottom[i]] = -dy * 0.24;
    });
  const oralGap = distance(pts[13], pts[14]);
  const innerGap = new Map<number, number>();
  lips[0].forEach((id, i) => {
    innerGap.set(id, -0.23 * Math.sin((i * Math.PI) / 10));
    innerGap.set(lips[1][i], 0.77 * Math.sin((i * Math.PI) / 10));
  });
  const rig = pts.map((p, i) => {
    const x = ((p.x - lip.x) * c + (p.y - lip.y) * s) / lipWidth;
    const y = (-(p.x - lip.x) * s + (p.y - lip.y) * c - oralGap / 2) / lipWidth;
    const jaw = clamp((p.y - lip.y) / (chin.y - lip.y));
    const mouth = Math.exp(-(x * x * 3.4 + y * y * 10));
    const upper = [0, 11, 12, 37, 39, 40, 185, 267, 269, 270, 409].includes(i);
    const lower = [17, 16, 15, 84, 181, 91, 146, 314, 405, 321, 375].includes(i);
    const vertical = innerGap.get(i) ?? (upper ? -0.18 : lower ? 0.65 : y > 0 ? 0.59 : -0.12) * mouth;
    const face = i < 468 ? 1 : i < 504 ? 0.77 : i < 540 ? 0.26 : 0;
    const brow = [70, 63, 105, 66, 107, 336, 296, 334, 293, 300].includes(i);
    return { x, y, mouth, jaw, vertical, face, brow };
  });
  const viewW = Math.min(image.width * 0.975, image.height * 0.8, width * 2.05);
  const viewH = viewW * 1.25;
  const cx = clamp(center.x, viewW * 0.5, image.width - viewW * 0.5);
  const cy = clamp(center.y + width * 0.17, viewH * 0.5, image.height - viewH * 0.5);
  return {
    close: surface.close,
    frame(pose: SpeechPose, time: number, still: boolean) {
      const { open, wide, round, bite } = pose;
      const turn = still ? 0 : Math.sin(time * 1.42) * 0.021 + Math.sin(time * 0.53) * 0.017;
      const pitch = still ? 0 : Math.sin(time * 1.87) * 0.012 + open * 0.021;
      const tilt = still ? 0 : 0.024 * Math.sin(time * 0.97) + 0.012 * Math.sin(time * 1.46);
      const browLift = still ? 0 : width * (0.003 * Math.sin(time * 1.82) + 0.007 * open);
      const blinkTime = (time + Math.sin(time * 0.71) * 0.33) % 4.13;
      const shut = still ? 0 : Math.max(0, 1 - Math.abs(blinkTime - 3.8) / 0.101);
      const gap =
        open * lipWidth * 0.238 -
        Math.min(oralGap, lipWidth * 0.24) * clamp(open + wide + round + bite) * 0.89;
      const pos = surface.pos;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i],
          r = rig[i];
        const dx = r.x * lipWidth * (0.12 * wide - 0.39 * round) * r.mouth;
        const dy = gap * r.vertical - (r.y > 0 ? bite * lipWidth * 0.049 * r.mouth : 0);
        // Rotate the lower jaw about a hinge just in front of the ears.
        const a = r.jaw * r.face * open * 0.103;
        const hinge = pts[234].z;
        const y = p.y - center.y;
        const z = p.z - hinge;
        const jawY = y * (Math.cos(a) - 1) - z * Math.sin(a);
        const depth = z * Math.cos(a) + y * Math.sin(a) - r.mouth * round * lipWidth * 0.13;
        const x = p.x - center.x;
        const X = x + dx * c - dy * s;
        const Y = y + dy * c + dx * s + blink[i] * shut + jawY - (r.brow ? browLift : 0);
        const xx = X * Math.cos(turn) + depth * Math.sin(turn);
        const zz = depth * Math.cos(turn) - X * Math.sin(turn);
        const yy = Y * Math.cos(pitch) - zz * Math.sin(pitch);
        const rotatedX = xx * Math.cos(tilt) - yy * Math.sin(tilt);
        const rotatedY = yy * Math.cos(tilt) + xx * Math.sin(tilt);
        pos[3 * i] = ((center.x + X + (rotatedX - X) * r.face - cx) * 2) / viewW;
        pos[3 * i + 1] = ((cy - center.y - Y - (rotatedY - Y) * r.face) * 2) / viewH;
        pos[3 * i + 2] = ((zz * Math.cos(pitch) + Y * Math.sin(pitch)) / width) * 0.18;
      }
      surface.draw(open);
    },
  };
}
