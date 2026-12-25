// Timber Billionaire — Pure WebGL1 Low-Poly 3D Renderer (Zero External Dependencies)

import { AXES, SAWMILL_POS, SELL_PAD_POS, UPGRADE_PAD_POS, ZONES } from "./data.js";
import { getAxe } from "./economy.js";

// Minimal 4x4 matrix math (column-major for WebGL)
function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0
  ]);
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1
  ]);
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Invert(m) {
  const inv = new Float32Array(16);
  inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
  let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (!det) return inv;
  det = 1.0 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

class MeshBatch {
  constructor(floatsPerVert = 9, initialVerts = 24000) {
    this.stride = floatsPerVert;
    this.data = new Float32Array(initialVerts * floatsPerVert);
    this.vertCount = 0;
  }

  reset() {
    this.vertCount = 0;
  }

  _ensure(addVerts) {
    const needed = (this.vertCount + addVerts) * this.stride;
    if (needed <= this.data.length) return;
    let nextLen = this.data.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Float32Array(nextLen);
    next.set(this.data);
    this.data = next;
  }

  addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b) {
    this._ensure(3);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    let o = this.vertCount * 9;
    const d = this.data;
    d[o++] = ax; d[o++] = ay; d[o++] = az; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b;
    d[o++] = bx; d[o++] = by; d[o++] = bz; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b;
    d[o++] = cx; d[o++] = cy; d[o++] = cz; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b;
    this.vertCount += 3;
  }

  addQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b) {
    this.addTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b);
    this.addTri(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b);
  }

  // Oriented box centered at (cx, cy, cz) with size (sx, sy, sz) rotated by yaw around Y and optional pitch around local X
  addBox(cx, cy, cz, sx, sy, sz, col, yaw = 0, pitch = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    const pts = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz]
    ];
    const w = pts.map(([x, y, z]) => {
      // pitch around X
      const y1 = y * cp - z * sp;
      const z1 = y * sp + z * cp;
      // yaw around Y
      const x2 = x * cyaw + z1 * syaw;
      const z2 = -x * syaw + z1 * cyaw;
      return [cx + x2, cy + y1, cz + z2];
    });

    const [r, g, b] = col;
    // +Z front
    this.addQuad(...w[4], ...w[5], ...w[6], ...w[7], r, g, b);
    // -Z back
    this.addQuad(...w[1], ...w[0], ...w[3], ...w[2], r, g, b);
    // +X right
    this.addQuad(...w[5], ...w[1], ...w[2], ...w[6], r, g, b);
    // -X left
    this.addQuad(...w[0], ...w[4], ...w[7], ...w[3], r, g, b);
    // +Y top
    this.addQuad(...w[7], ...w[6], ...w[2], ...w[3], r, g, b);
    // -Y bottom
    this.addQuad(...w[0], ...w[1], ...w[5], ...w[4], r, g, b);
  }

  // Tapered vertical cylinder / cone (bottom at y0, top at y1) with optional tilt for falling trees!
  addFrustum(cx, y0, cz, rBottom, rTop, height, sides, col, tiltAngle = 0, tiltDir = 0, pivotY = y0) {
    const [r, g, b] = col;
    const ct = Math.cos(tiltAngle), st = Math.sin(tiltAngle);
    const cd = Math.cos(tiltDir), sd = Math.sin(tiltDir);

    const xform = (lx, ly, lz) => {
      if (tiltAngle === 0) return [cx + lx, ly, cz + lz];
      const dy = ly - pivotY;
      // Rotate along tiltDir
      const proj = lx * cd + lz * sd;
      const perpX = lx - proj * cd;
      const perpZ = lz - proj * sd;
      const rProj = proj * ct + dy * st;
      const rY = -proj * st + dy * ct;
      return [cx + perpX + rProj * cd, pivotY + rY, cz + perpZ + rProj * sd];
    };

    const y1 = y0 + height;
    const bot = [];
    const top = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      bot.push(xform(ca * rBottom, y0, sa * rBottom));
      if (rTop > 0.001) top.push(xform(ca * rTop, y1, sa * rTop));
    }
    const apex = rTop <= 0.001 ? xform(0, y1, 0) : null;
    const topCenter = rTop > 0.001 ? xform(0, y1, 0) : null;

    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      if (apex) {
        this.addTri(...bot[ni], ...bot[i], ...apex, r, g, b);
      } else {
        this.addQuad(...bot[ni], ...bot[i], ...top[i], ...top[ni], r, g, b);
        this.addTri(...top[ni], ...top[i], ...topCenter, r, g, b);
      }
    }
  }
}

class ShadowBatch {
  constructor(initialVerts = 8000) {
    this.data = new Float32Array(initialVerts * 4); // x, y, z, alpha
    this.vertCount = 0;
  }

  reset() {
    this.vertCount = 0;
  }

  _ensure(addVerts) {
    const needed = (this.vertCount + addVerts) * 4;
    if (needed <= this.data.length) return;
    let nextLen = this.data.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Float32Array(nextLen);
    next.set(this.data);
    this.data = next;
  }

  addDisc(cx, cz, radius, alpha = 0.28, sides = 10) {
    this._ensure(sides * 3);
    const y = 0.035;
    let o = this.vertCount * 4;
    const d = this.data;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      d[o++] = cx; d[o++] = y; d[o++] = cz; d[o++] = alpha;
      d[o++] = cx + Math.cos(a1) * radius; d[o++] = y; d[o++] = cz + Math.sin(a1) * radius; d[o++] = 0.0;
      d[o++] = cx + Math.cos(a0) * radius; d[o++] = y; d[o++] = cz + Math.sin(a0) * radius; d[o++] = 0.0;
    }
    this.vertCount += sides * 3;
  }
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error("Shader compile error: " + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
  }
  return prog;
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL1 is not supported on this browser.");
    this.gl = gl;

    this.glErrors = 0;
    this.width = 1;
    this.height = 1;
    this.dpr = 1.25;

    // Camera state (smooth tilted ~40 deg third-person follow)
    this.camYaw = 0;
    this.camPitch = 0.68; // ~39 deg
    this.camDist = 23;
    this.camTarget = [0, 1.2, 4.5];
    this.camEye = [0, 15, 22];
    this.vpMatrix = new Float32Array(16);
    this.invVpMatrix = new Float32Array(16);

    this.mesh = new MeshBatch(9, 45000);
    this.shadows = new ShadowBatch(12000);

    this._initShaders();
    this._initBuffers();
  }

  _initShaders() {
    const gl = this.gl;

    // 1. Sky gradient shader
    this.skyProg = createProgram(
      gl,
      `attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.999, 1.0);
      }`,
      `precision mediump float;
      varying vec2 vUv;
      void main() {
        vec3 topCol = vec3(0.20, 0.62, 0.97);
        vec3 midCol = vec3(0.55, 0.84, 1.00);
        vec3 horCol = vec3(0.84, 0.95, 1.00);
        vec3 col = mix(horCol, midCol, smoothstep(0.0, 0.48, vUv.y));
        col = mix(col, topCol, smoothstep(0.45, 1.0, vUv.y));
        gl_FragColor = vec4(col, 1.0);
      }`
    );
    this.skyLoc = { aPos: gl.getAttribLocation(this.skyProg, "aPos") };

    // 2. Main low-poly sunlit shader with crisp shading + soft fog
    this.mainProg = createProgram(
      gl,
      `attribute vec3 aPos;
      attribute vec3 aNorm;
      attribute vec3 aCol;
      uniform mat4 uVP;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      void main() {
        vNorm = aNorm;
        vCol = aCol;
        vWorldPos = aPos;
        gl_Position = uVP * vec4(aPos, 1.0);
      }`,
      `precision mediump float;
      uniform vec3 uCamPos;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNorm);
        vec3 L = normalize(vec3(0.52, 0.84, 0.36));
        float ndl = max(dot(N, L), 0.0);
        // Bright cheerful hemisphere lighting
        vec3 hemi = mix(vec3(0.42, 0.48, 0.46), vec3(0.72, 0.80, 0.86), N.y * 0.5 + 0.5);
        vec3 lit = vCol * (hemi * 0.68 + vec3(1.00, 0.97, 0.88) * ndl * 0.64);
        // Subtle sunlit specular sparkle
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 22.0) * 0.14;
        lit += vec3(1.0, 0.98, 0.88) * spec;
        // Soft distance fog blending into sky horizon
        float dist = length(uCamPos - vWorldPos);
        float fog = smoothstep(58.0, 138.0, dist);
        vec3 fogCol = vec3(0.78, 0.92, 1.00);
        gl_FragColor = vec4(mix(lit, fogCol, fog), 1.0);
      }`
    );
    this.mainLoc = {
      aPos: gl.getAttribLocation(this.mainProg, "aPos"),
      aNorm: gl.getAttribLocation(this.mainProg, "aNorm"),
      aCol: gl.getAttribLocation(this.mainProg, "aCol"),
      uVP: gl.getUniformLocation(this.mainProg, "uVP"),
      uCamPos: gl.getUniformLocation(this.mainProg, "uCamPos")
    };

    // 3. Soft contact shadow shader
    this.shadowProg = createProgram(
      gl,
      `attribute vec3 aPos;
      attribute float aAlpha;
      uniform mat4 uVP;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        gl_Position = uVP * vec4(aPos, 1.0);
      }`,
      `precision mediump float;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(0.06, 0.15, 0.10, vAlpha);
      }`
    );
    this.shadowLoc = {
      aPos: gl.getAttribLocation(this.shadowProg, "aPos"),
      aAlpha: gl.getAttribLocation(this.shadowProg, "aAlpha"),
      uVP: gl.getUniformLocation(this.shadowProg, "uVP")
    };
  }

  _initBuffers() {
    const gl = this.gl;
    this.skyVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    this.mainVbo = gl.createBuffer();
    this.shadowVbo = gl.createBuffer();
  }

  setQuality(quality) {
    const maxDpr = quality === "lite" ? 1.0 : quality === "high" ? 2.0 : 1.25;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width || window.innerWidth));
    const cssH = Math.max(1, Math.floor(rect.height || window.innerHeight));
    const w = Math.max(1, Math.floor(cssW * this.dpr));
    const h = Math.max(1, Math.floor(cssH * this.dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = cssW;
    this.height = cssH;
    this.gl.viewport(0, 0, w, h);
  }

  orbit(deltaYaw) {
    this.camYaw += deltaYaw;
  }

  zoom(deltaDist) {
    this.camDist = Math.max(13, Math.min(38, this.camDist + deltaDist));
  }

  updateCamera(world, dt, titleMode = false) {
    const desiredX = titleMode ? 0 : world.player.x;
    const desiredZ = titleMode ? 2.5 : world.player.z;
    const smooth = Math.min(1, dt * 7.5);
    this.camTarget[0] += (desiredX - this.camTarget[0]) * smooth;
    this.camTarget[1] = 1.2;
    this.camTarget[2] += (desiredZ - this.camTarget[2]) * smooth;

    const yaw = titleMode ? Math.sin(world.time * 0.22) * 0.45 : this.camYaw;
    const dist = titleMode ? 26 : this.camDist;
    const pitch = this.camPitch;
    const horiz = Math.cos(pitch) * dist;
    this.camEye[0] = this.camTarget[0] + Math.sin(yaw) * horiz;
    this.camEye[1] = this.camTarget[1] + Math.sin(pitch) * dist;
    this.camEye[2] = this.camTarget[2] + Math.cos(yaw) * horiz;

    const aspect = this.width / Math.max(1, this.height);
    const fov = aspect < 0.8 ? 0.96 : 0.78;
    const proj = mat4Perspective(fov, aspect, 0.5, 220);
    const view = mat4LookAt(this.camEye, this.camTarget, [0, 1, 0]);
    this.vpMatrix = mat4Mul(proj, view);
    this.invVpMatrix = mat4Invert(this.vpMatrix);
  }

  projectToScreen(wx, wy, wz) {
    const m = this.vpMatrix;
    const x = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
    const y = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
    const z = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const w = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (w <= 0.1) return { x: -999, y: -999, visible: false };
    const nx = x / w;
    const ny = y / w;
    const nz = z / w;
    return {
      x: (nx * 0.5 + 0.5) * this.width,
      y: (-ny * 0.5 + 0.5) * this.height,
      visible: nz >= -1 && nz <= 1 && nx >= -1.15 && nx <= 1.15 && ny >= -1.15 && ny <= 1.15
    };
  }

  screenToGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    const unproj = (ndcZ) => {
      const m = this.invVpMatrix;
      const x = m[0] * nx + m[4] * ny + m[8] * ndcZ + m[12];
      const y = m[1] * nx + m[5] * ny + m[9] * ndcZ + m[13];
      const z = m[2] * nx + m[6] * ny + m[10] * ndcZ + m[14];
      const w = m[3] * nx + m[7] * ny + m[11] * ndcZ + m[15];
      return [x / w, y / w, z / w];
    };
    const p0 = unproj(-1);
    const p1 = unproj(1);
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-5) return null;
    const t = -p0[1] / dy;
    if (t < 0) return null;
    return { x: p0[0] + (p1[0] - p0[0]) * t, z: p0[2] + (p1[2] - p0[2]) * t };
  }

  _buildWorldGeometry(world) {
    const m = this.mesh;
    const sh = this.shadows;
    const state = world.state;
    m.reset();
    sh.reset();

    // 1. Ground slabs for each biome + outer meadow base
    m.addBox(0, -0.55, 36, 170, 0.9, 170, [0.30, 0.66, 0.25]);
    // Hub plaza lawn
    m.addBox(0, -0.08, -2, 32, 0.16, 18, [0.44, 0.80, 0.32]);
    for (const z of ZONES) {
      const cx = (z.bounds.minX + z.bounds.maxX) * 0.5;
      const cz = (z.bounds.minZ + z.bounds.maxZ) * 0.5;
      const sx = z.bounds.maxX - z.bounds.minX + 3.0;
      const sz = z.bounds.maxZ - z.bounds.minZ + 3.0;
      const unlocked = state.unlockedZones[z.id];
      const col = unlocked ? z.groundColor : z.groundColor.map((c) => c * 0.72);
      m.addBox(cx, -0.06, cz, sx, 0.14, sz, col);
    }

    // Pathways connecting zones
    // Main north-south avenue
    m.addBox(0, 0.015, 13, 4.4, 0.05, 34, [0.80, 0.68, 0.46]); // dirt path
    m.addBox(0, 0.018, 43, 4.4, 0.05, 30, [0.68, 0.76, 0.78]); // crystal stone path
    m.addBox(0, 0.02, 73, 4.8, 0.05, 30, [0.98, 0.86, 0.42]); // golden marble path
    // East-west road
    m.addBox(0, 0.016, 12, 108, 0.05, 4.2, [0.78, 0.66, 0.44]);

    // 2. 3D Sawmill Depot
    this._buildSawmill(world);

    // 3. Unlock Gates
    this._buildGates(world);

    // 4. Decorative Props (Crystals, Pillars, Rocks, Flowers)
    for (let i = 0; i < world.props.length; i++) {
      const p = world.props[i];
      if (p.type === "crystal") {
        const glow = 0.85 + Math.sin(world.time * 3 + p.x) * 0.15;
        m.addFrustum(p.x, 0, p.z, 0.55 * p.scale, 0.02, 2.2 * p.scale, 5, [0.16 * glow, 0.92 * glow, 0.94 * glow]);
        m.addFrustum(p.x + 0.45, 0, p.z + 0.25, 0.35 * p.scale, 0.02, 1.3 * p.scale, 5, [0.35 * glow, 0.96 * glow, 1.0]);
      } else if (p.type === "pillar") {
        m.addBox(p.x, 0.25, p.z, 1.3, 0.5, 1.3, [0.96, 0.94, 0.88]);
        m.addFrustum(p.x, 0.5, p.z, 0.42, 0.38, 3.6, 8, [0.98, 0.95, 0.86]);
        m.addBox(p.x, 4.25, p.z, 1.25, 0.35, 1.25, [1.0, 0.84, 0.20]);
      } else if (p.type === "rock") {
        m.addBox(p.x, 0.22 * p.scale, p.z, 0.9 * p.scale, 0.48 * p.scale, 0.75 * p.scale, [0.58, 0.62, 0.64], p.rot);
      } else if (p.type === "flower") {
        const fCols = [[1.0, 0.88, 0.20], [1.0, 0.42, 0.52], [0.98, 0.98, 0.98]];
        m.addBox(p.x, 0.14, p.z, 0.08, 0.28, 0.08, [0.22, 0.66, 0.24]);
        m.addBox(p.x, 0.30, p.z, 0.24, 0.12, 0.24, fCols[p.colorIdx]);
      }
    }

    // 5. Trees & Stumps
    for (let i = 0; i < world.trees.length; i++) {
      this._buildTree(world.trees[i], world.time);
    }

    // 6. Dropped 3D Logs & Flying Sell Logs
    for (let i = 0; i < world.droppedLogs.length; i++) {
      const log = world.droppedLogs[i];
      const col = log.golden ? [1.0, 0.84, 0.18] : ZONES[log.zoneId].logColor;
      m.addBox(log.x, log.y, log.z, 0.95, 0.36, 0.36, col, log.rot);
      sh.addDisc(log.x, log.z, 0.55, 0.22, 8);
    }
    for (let i = 0; i < world.flyingLogs.length; i++) {
      const fl = world.flyingLogs[i];
      if (fl.t < 0) continue;
      const u = Math.min(1, fl.t);
      const x = fl.startX + (fl.endX - fl.startX) * u;
      const z = fl.startZ + (fl.endZ - fl.startZ) * u;
      const y = fl.startY + (fl.endY - fl.startY) * u + Math.sin(u * Math.PI) * 3.2;
      const col = fl.golden ? [1.0, 0.86, 0.20] : ZONES[fl.zoneId].logColor;
      m.addBox(x, y, z, 0.9, 0.34, 0.34, col, u * 6.0);
    }

    // 7. 3D Lumberjack Player
    this._buildLumberjack(world);

    // 8. 3D Woodcutter Helpers
    for (let i = 0; i < world.helpers.length; i++) {
      this._buildHelper(world.helpers[i]);
    }

    // 9. 3D Log Tractor / Truck
    if (state.truckLevel > 0) {
      this._buildTruck(world.truck, state.truckLevel);
    }

    // 10. 3D Golden Harvest Drone
    if (state.droneLevel > 0) {
      this._buildDrone(world.drone);
    }

    // 11. Particles & Drifting Low-Poly Clouds
    for (let i = 0; i < world.particles.length; i++) {
      const p = world.particles[i];
      const s = p.size * Math.min(1, p.life / 0.25);
      m.addBox(p.x, p.y, p.z, s, s, s, p.color, p.life * 5);
    }

    const cloudLimit = state.settings?.quality === "lite" ? 6 : world.clouds.length;
    for (let i = 0; i < cloudLimit; i++) {
      const c = world.clouds[i];
      m.addBox(c.x, c.y, c.z, c.scale * 2.2, c.scale * 0.55, c.scale * 1.1, [0.98, 0.99, 1.0]);
      m.addBox(c.x + c.scale * 0.55, c.y + c.scale * 0.28, c.z, c.scale * 1.2, c.scale * 0.45, c.scale * 0.85, [1.0, 1.0, 1.0]);
    }
  }

  _buildSawmill(world) {
    const m = this.mesh;
    const sh = this.shadows;
    const millLv = world.state.millLevel;
    const sx = SAWMILL_POS.x;
    const sz = SAWMILL_POS.z;
    const pulse = 0.88 + Math.sin(world.time * 4.2) * 0.12;

    // Wooden platform base
    m.addBox(sx, 0.18, sz, 11.5, 0.36, 6.2, [0.58, 0.40, 0.22]);
    sh.addDisc(sx, sz, 6.8, 0.22, 12);

    // Main cabin walls & timber posts
    const wallCol = millLv >= 6 ? [0.96, 0.86, 0.54] : [0.76, 0.52, 0.28];
    m.addBox(sx, 1.85, sz - 0.8, 8.6, 3.0, 4.0, wallCol);
    // Corner gold/wood pillars
    const trimCol = millLv >= 6 ? [1.0, 0.84, 0.18] : [0.44, 0.28, 0.14];
    for (const dx of [-4.4, 4.4]) {
      for (const dz of [-2.7, 1.3]) {
        m.addBox(sx + dx, 1.9, sz + dz, 0.48, 3.5, 0.48, trimCol);
      }
    }

    // Pitched Roof (expands with awning at lv 2+)
    const roofCol = millLv >= 8 ? [0.98, 0.78, 0.16] : millLv >= 4 ? [0.16, 0.58, 0.76] : [0.80, 0.24, 0.18];
    const roofDepth = millLv >= 2 ? 7.2 : 5.2;
    m.addBox(sx, 3.8, sz - 0.2, 10.6, 0.6, roofDepth, roofCol);
    m.addBox(sx, 4.45, sz - 0.2, 7.6, 0.7, roofDepth * 0.72, roofCol.map((c) => Math.min(1, c * 1.08)));

    // Conveyor Belt running into Sawmill
    m.addBox(sx, 0.55, sz + 2.5, 2.3, 0.45, 3.8, [0.24, 0.26, 0.30]);
    for (let i = 0; i < 6; i++) {
      const slatZ = sz + 4.2 - ((i / 6 + world.conveyorOffset * 0.2) % 1.0) * 3.4;
      m.addBox(sx, 0.80, slatZ, 2.0, 0.08, 0.22, [0.42, 0.45, 0.50]);
    }

    // Spinning Circular Buzzsaw Blade(s)!
    const drawSaw = (bx, by, bz) => {
      m.addBox(bx, by, bz, 0.16, 1.45, 1.45, [0.84, 0.88, 0.92], 0, world.sawSpin);
      m.addBox(bx, by, bz, 0.18, 1.45, 1.45, [0.76, 0.80, 0.86], 0, world.sawSpin + Math.PI * 0.25);
      m.addBox(bx, by, bz, 0.26, 0.38, 0.38, [0.96, 0.68, 0.14]);
    };
    drawSaw(sx - 0.9, 1.45, sz + 1.5);
    if (millLv >= 3) {
      drawSaw(sx + 0.9, 1.45, sz + 1.5);
    }

    // Growing Stacked Log Yard on the left side of Sawmill
    const yardLogs = Math.min(15, 3 + Math.floor(Math.log2(1 + world.state.stats.logsSold)) + millLv);
    for (let i = 0; i < yardLogs; i++) {
      const row = Math.floor(i / 5);
      const colIdx = i % 5;
      m.addBox(sx - 6.6 + colIdx * 0.42, 0.28 + row * 0.38, sz - 0.3, 0.36, 0.36, 2.4, [0.58, 0.38, 0.18]);
    }

    // Golden Sky Beacon at Mill lv 8+
    if (millLv >= 8) {
      m.addFrustum(sx, 4.8, sz - 0.2, 0.45, 0.25, 18, 8, [1.0, 0.90, 0.32]);
    }

    // Glowing Golden SELL PAD
    const sp = SELL_PAD_POS;
    m.addBox(sp.x, 0.06, sp.z, 5.4, 0.12, 4.2, [1.0 * pulse, 0.82 * pulse, 0.14]);
    m.addBox(sp.x, 0.11, sp.z, 4.5, 0.08, 3.3, [1.0, 0.94, 0.45]);

    // Glowing Blue UPGRADE PAD
    const up = UPGRADE_PAD_POS;
    m.addBox(up.x, 0.06, up.z, 4.2, 0.12, 3.8, [0.14, 0.68 * pulse, 1.0 * pulse]);
    m.addBox(up.x, 0.11, up.z, 3.3, 0.08, 2.9, [0.46, 0.88, 1.0]);
  }

  _buildGates(world) {
    const m = this.mesh;
    for (let i = 1; i < ZONES.length; i++) {
      const z = ZONES[i];
      const g = z.gate;
      if (!g) continue;
      const unlocked = world.state.unlockedZones[i];
      const pillarCol = unlocked ? g.color : [0.56, 0.40, 0.24];
      const yaw = g.axis === "x" ? Math.PI * 0.5 : 0;
      const offX = g.axis === "x" ? 0 : 2.8;
      const offZ = g.axis === "x" ? 2.8 : 0;

      // Two arch pillars + overhead lintel
      m.addBox(g.x - offX, 2.1, g.z - offZ, 0.75, 4.2, 0.75, pillarCol);
      m.addBox(g.x + offX, 2.1, g.z + offZ, 0.75, 4.2, 0.75, pillarCol);
      m.addBox(g.x, 4.35, g.z, 6.8, 0.7, 0.95, unlocked ? g.color : [0.76, 0.56, 0.22], yaw);

      // Closed barrier beams when locked
      if (!unlocked) {
        m.addBox(g.x, 1.35, g.z, 5.4, 0.34, 0.24, [0.92, 0.26, 0.20], yaw);
        m.addBox(g.x, 2.35, g.z, 5.4, 0.34, 0.24, [0.98, 0.86, 0.24], yaw);
      }
    }
  }

  _buildTree(t, time) {
    const m = this.mesh;
    const sh = this.shadows;
    const zone = ZONES[t.zoneId];
    const s = t.scale * (t.state === "alive" ? t.growScale : 1);

    // Stump always visible when stump or falling
    if (t.state === "stump") {
      m.addFrustum(t.x, 0, t.z, 0.46 * t.scale, 0.40 * t.scale, 0.42, 7, zone.trunkColor);
      sh.addDisc(t.x, t.z, 0.65 * t.scale, 0.20, 8);
      return;
    }

    const shakeAmt = t.shake > 0 ? Math.sin(time * 60) * t.shake * 0.35 : 0;
    const tiltAngle = t.state === "falling" ? Math.pow(t.fallProgress, 1.8) * (Math.PI * 0.48) : Math.abs(shakeAmt);
    const tiltDir = t.state === "falling" ? t.fallAngle : (shakeAmt >= 0 ? 0 : Math.PI);

    const trunkCol = t.golden ? [0.96, 0.78, 0.18] : zone.trunkColor;
    const leafCol = t.golden ? [1.0, 0.90, 0.24] : zone.leafColors[t.variant % zone.leafColors.length];
    const leafCol2 = leafCol.map((c) => Math.min(1, c * 1.12));

    sh.addDisc(t.x, t.z, 1.55 * s, 0.25, 10);

    if (zone.style === "pine") {
      m.addFrustum(t.x, 0, t.z, 0.38 * s, 0.28 * s, 1.9 * s, 7, trunkCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 1.5 * s, t.z, 1.55 * s, 0.01, 1.9 * s, 7, leafCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 2.7 * s, t.z, 1.25 * s, 0.01, 1.7 * s, 7, leafCol2, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 3.8 * s, t.z, 0.85 * s, 0.01, 1.3 * s, 7, leafCol, tiltAngle, tiltDir, 0);
    } else if (zone.style === "redwood") {
      m.addFrustum(t.x, 0, t.z, 0.60 * s, 0.44 * s, 3.4 * s, 8, trunkCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 2.8 * s, t.z, 1.95 * s, 0.4 * s, 1.8 * s, 7, leafCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 4.3 * s, t.z, 1.55 * s, 0.3 * s, 1.7 * s, 7, leafCol2, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 5.7 * s, t.z, 1.05 * s, 0.01, 1.5 * s, 7, leafCol, tiltAngle, tiltDir, 0);
    } else if (zone.style === "birch") {
      m.addFrustum(t.x, 0, t.z, 0.32 * s, 0.25 * s, 2.6 * s, 7, trunkCol, tiltAngle, tiltDir, 0);
      // Dark birch bark stripe
      m.addFrustum(t.x, 0.9 * s, t.z, 0.34 * s, 0.33 * s, 0.22 * s, 7, [0.18, 0.20, 0.22], tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 2.2 * s, t.z, 1.45 * s, 0.95 * s, 1.6 * s, 7, leafCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 3.5 * s, t.z, 1.10 * s, 0.25 * s, 1.1 * s, 7, leafCol2, tiltAngle, tiltDir, 0);
    } else if (zone.style === "golden") {
      m.addFrustum(t.x, 0, t.z, 0.48 * s, 0.38 * s, 2.8 * s, 8, trunkCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 2.4 * s, t.z, 1.75 * s, 1.25 * s, 1.7 * s, 8, leafCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 3.9 * s, t.z, 1.25 * s, 0.02, 1.5 * s, 8, leafCol2, tiltAngle, tiltDir, 0);
    } else {
      // Autumn Maple
      m.addFrustum(t.x, 0, t.z, 0.40 * s, 0.30 * s, 2.2 * s, 7, trunkCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 1.9 * s, t.z, 1.65 * s, 1.15 * s, 1.5 * s, 7, leafCol, tiltAngle, tiltDir, 0);
      m.addFrustum(t.x, 3.2 * s, t.z, 1.20 * s, 0.30 * s, 1.2 * s, 7, leafCol2, tiltAngle, tiltDir, 0);
    }
  }

  _buildLumberjack(world) {
    const m = this.mesh;
    const sh = this.shadows;
    const p = world.player;
    const state = world.state;
    const yaw = p.yaw;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const toWorld = (lx, ly, lz) => [p.x + lx * cy + lz * sy, ly, p.z - lx * sy + lz * cy];

    sh.addDisc(p.x, p.z, 0.95, 0.30, 10);

    const walk = p.speed > 0.1 ? Math.sin(p.walkPhase) * 0.45 : 0;
    const bob = p.speed > 0.1 ? Math.abs(Math.sin(p.walkPhase)) * 0.08 : 0;

    // Legs & boots
    const lLeg = toWorld(-0.20, 0.42 + bob, walk * 0.35);
    const rLeg = toWorld(0.20, 0.42 + bob, -walk * 0.35);
    m.addBox(...lLeg, 0.28, 0.62, 0.28, [0.18, 0.34, 0.62], yaw);
    m.addBox(...rLeg, 0.28, 0.62, 0.28, [0.18, 0.34, 0.62], yaw);
    const bootCol = state.bootsLevel >= 5 ? [1.0, 0.82, 0.18] : [0.28, 0.18, 0.12];
    m.addBox(lLeg[0], 0.12, lLeg[2], 0.30, 0.24, 0.38, bootCol, yaw);
    m.addBox(rLeg[0], 0.12, rLeg[2], 0.30, 0.24, 0.38, bootCol, yaw);

    // Red flannel torso
    m.addBox(...toWorld(0, 1.15 + bob, 0), 0.72, 0.88, 0.44, [0.86, 0.18, 0.18], yaw);
    m.addBox(...toWorld(0, 1.12 + bob, 0), 0.74, 0.16, 0.46, [0.18, 0.14, 0.14], yaw); // plaid stripe

    // Head & cute beanie
    m.addBox(...toWorld(0, 1.88 + bob, 0), 0.54, 0.54, 0.54, [0.98, 0.82, 0.68], yaw);
    m.addBox(...toWorld(0, 2.20 + bob, -0.02), 0.58, 0.24, 0.58, [0.92, 0.20, 0.18], yaw);
    m.addBox(...toWorld(0, 2.38 + bob, -0.04), 0.22, 0.18, 0.22, [0.98, 0.96, 0.92], yaw);

    // 3D Golden Crown once Billionaire (or prestiged)!
    if (state.billionReached || state.prestigeCount > 0) {
      const cBase = toWorld(0, 2.54 + bob, 0);
      m.addBox(...cBase, 0.56, 0.18, 0.56, [1.0, 0.84, 0.14], yaw);
      m.addBox(...toWorld(-0.20, 2.70 + bob, 0.20), 0.14, 0.22, 0.14, [1.0, 0.92, 0.30], yaw);
      m.addBox(...toWorld(0.20, 2.70 + bob, 0.20), 0.14, 0.22, 0.14, [1.0, 0.92, 0.30], yaw);
      m.addBox(...toWorld(0, 2.74 + bob, 0.20), 0.14, 0.28, 0.14, [0.22, 0.94, 0.98], yaw);
    }

    // Left arm
    m.addBox(...toWorld(-0.48, 1.15 + bob, -walk * 0.28), 0.24, 0.68, 0.24, [0.84, 0.18, 0.18], yaw);

    // Right arm + 3D Held Tool (animates chop swing!)
    const swingAng = p.swinging ? Math.sin(p.swingProgress * Math.PI) * 1.35 : 0;
    const armZ = 0.12 + Math.sin(swingAng) * 0.35;
    const armY = 1.18 + bob + Math.cos(swingAng) * 0.14;
    m.addBox(...toWorld(0.48, armY, armZ), 0.24, 0.68, 0.24, [0.84, 0.18, 0.18], yaw, -swingAng * 0.8);

    const axe = getAxe(state);
    const toolPos = toWorld(0.54, armY + 0.05, armZ + 0.48);
    if (axe.style === "axe") {
      m.addBox(...toolPos, 0.10, 0.10, 1.05, axe.handleColor, yaw, -swingAng);
      const headPos = toWorld(0.54, armY + 0.12 - Math.sin(swingAng) * 0.32, armZ + 0.88);
      m.addBox(...headPos, 0.14, 0.48, 0.34, axe.headColor, yaw, -swingAng);
    } else if (axe.style === "chainsaw") {
      m.addBox(...toolPos, 0.30, 0.32, 0.56, axe.headColor, yaw, -swingAng);
      const barPos = toWorld(0.54, armY + 0.02, armZ + 0.98);
      m.addBox(...barPos, 0.10, 0.20, 0.78, [0.78, 0.82, 0.86], yaw, -swingAng);
    } else {
      // Laser Cutter / Cosmic Plasma Saw
      m.addBox(...toolPos, 0.24, 0.26, 0.52, axe.handleColor, yaw, -swingAng);
      const beamPos = toWorld(0.54, armY + 0.02, armZ + 1.08);
      m.addBox(...beamPos, 0.14, 0.22, 1.05, axe.headColor, yaw, -swingAng);
    }

    // Towering Stacked 3D Logs on Backpack!
    const bagCount = state.bag.length;
    if (bagCount > 0) {
      const visibleLogs = Math.min(24, bagCount);
      for (let i = 0; i < visibleLogs; i++) {
        const layer = Math.floor(i / 3);
        const colIdx = (i % 3) - 1;
        const item = state.bag[bagCount - 1 - i] || state.bag[0];
        const col = item.golden ? [1.0, 0.86, 0.18] : ZONES[item.zoneId].logColor;
        const lp = toWorld(colIdx * 0.30, 1.15 + bob + layer * 0.26, -0.52);
        m.addBox(...lp, 0.26, 0.24, 0.72, col, yaw);
      }
    }
  }

  _buildHelper(h) {
    const m = this.mesh;
    const sh = this.shadows;
    const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw);
    const toW = (lx, ly, lz) => [h.x + lx * cy + lz * sy, ly, h.z - lx * sy + lz * cy];
    sh.addDisc(h.x, h.z, 0.72, 0.24, 8);

    const walk = h.state !== "chop" ? Math.sin(h.walkPhase) * 0.32 : 0;
    m.addBox(...toW(-0.15, 0.32, walk * 0.25), 0.20, 0.52, 0.20, [0.20, 0.30, 0.55], h.yaw);
    m.addBox(...toW(0.15, 0.32, -walk * 0.25), 0.20, 0.52, 0.20, [0.20, 0.30, 0.55], h.yaw);
    m.addBox(...toW(0, 0.90, 0), 0.56, 0.68, 0.34, h.shirtColor, h.yaw);
    m.addBox(...toW(0, 1.48, 0), 0.44, 0.44, 0.44, [0.98, 0.82, 0.68], h.yaw);
    m.addBox(...toW(0, 1.74, 0), 0.48, 0.16, 0.48, h.shirtColor, h.yaw);

    // Helper mini axe
    const swing = h.state === "chop" ? Math.sin(h.swingProgress * Math.PI) * 1.1 : 0;
    m.addBox(...toW(0.40, 0.92, 0.32), 0.08, 0.08, 0.75, [0.48, 0.30, 0.16], h.yaw, -swing);
    m.addBox(...toW(0.40, 0.98, 0.62), 0.10, 0.32, 0.24, [0.80, 0.84, 0.88], h.yaw, -swing);

    if (h.carrying > 0) {
      for (let i = 0; i < h.carrying; i++) {
        m.addBox(...toW(0, 0.95 + i * 0.22, -0.40), 0.58, 0.20, 0.22, [0.64, 0.42, 0.20], h.yaw);
      }
    }
  }

  _buildTruck(truck, tier) {
    const m = this.mesh;
    const sh = this.shadows;
    const cy = Math.cos(truck.yaw), sy = Math.sin(truck.yaw);
    const toW = (lx, ly, lz) => [truck.x + lx * cy + lz * sy, ly, truck.z - lx * sy + lz * cy];
    sh.addDisc(truck.x, truck.z, 2.8, 0.28, 10);

    const cabCol = tier >= 5 ? [1.0, 0.82, 0.18] : tier >= 3 ? [0.16, 0.56, 0.94] : [0.90, 0.20, 0.16];
    // Chassis & flatbed
    m.addBox(...toW(0, 0.65, 0), 2.1, 0.42, 4.8, [0.22, 0.24, 0.28], truck.yaw);
    // Cab
    m.addBox(...toW(0, 1.48, 1.45), 1.95, 1.35, 1.65, cabCol, truck.yaw);
    m.addBox(...toW(0, 1.62, 2.28), 1.65, 0.62, 0.12, [0.68, 0.92, 1.0], truck.yaw);
    // 4 wheels
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.45, 1.45]) {
        m.addBox(...toW(wx, 0.48, wz), 0.36, 0.88, 0.88, [0.14, 0.15, 0.18], truck.yaw, truck.wheelSpin);
      }
    }
    // Giant stacked logs on flatbed
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        m.addBox(...toW(col * 0.54, 1.15 + row * 0.48, -0.85), 0.46, 0.46, 2.8, [0.64, 0.40, 0.18], truck.yaw);
      }
    }
  }

  _buildDrone(drone) {
    const m = this.mesh;
    const sh = this.shadows;
    sh.addDisc(drone.x, drone.z, 0.7, 0.18, 8);
    // Golden drone body
    m.addBox(drone.x, drone.y, drone.z, 0.9, 0.32, 0.9, [1.0, 0.84, 0.18], drone.rotorSpin * 0.1);
    m.addBox(drone.x, drone.y + 0.18, drone.z, 0.42, 0.24, 0.42, [0.22, 0.94, 0.98]);
    // 4 spinning rotors
    for (const rx of [-0.65, 0.65]) {
      for (const rz of [-0.65, 0.65]) {
        m.addBox(drone.x + rx, drone.y + 0.14, drone.z + rz, 0.62, 0.06, 0.12, [0.95, 0.96, 1.0], drone.rotorSpin);
      }
    }
    // Golden laser beam to target tree
    if (drone.beamTarget) {
      const tx = drone.beamTarget.x, ty = drone.beamTarget.y, tz = drone.beamTarget.z;
      const mx = (drone.x + tx) * 0.5;
      const my = (drone.y + ty) * 0.5;
      const mz = (drone.z + tz) * 0.5;
      const dx = tx - drone.x, dy = ty - drone.y, dz = tz - drone.z;
      const len = Math.hypot(dx, dy, dz);
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.asin(Math.max(-1, Math.min(1, dy / Math.max(0.01, len))));
      m.addBox(mx, my, mz, 0.14, 0.14, len, [1.0, 0.92, 0.32], yaw, pitch);
    }
  }

  render(world) {
    const gl = this.gl;
    this._buildWorldGeometry(world);

    gl.clearColor(0.55, 0.84, 1.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Draw Sky Gradient
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.enableVertexAttribArray(this.skyLoc.aPos);
    gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Draw Main 3D Low-Poly World
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    gl.useProgram(this.mainProg);
    gl.uniformMatrix4fv(this.mainLoc.uVP, false, this.vpMatrix);
    gl.uniform3fv(this.mainLoc.uCamPos, this.camEye);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.mainVbo);
    const sub = this.mesh.data.subarray(0, this.mesh.vertCount * 9);
    gl.bufferData(gl.ARRAY_BUFFER, sub, gl.DYNAMIC_DRAW);

    const strideBytes = 9 * 4;
    gl.enableVertexAttribArray(this.mainLoc.aPos);
    gl.vertexAttribPointer(this.mainLoc.aPos, 3, gl.FLOAT, false, strideBytes, 0);
    gl.enableVertexAttribArray(this.mainLoc.aNorm);
    gl.vertexAttribPointer(this.mainLoc.aNorm, 3, gl.FLOAT, false, strideBytes, 12);
    gl.enableVertexAttribArray(this.mainLoc.aCol);
    gl.vertexAttribPointer(this.mainLoc.aCol, 3, gl.FLOAT, false, strideBytes, 24);
    gl.drawArrays(gl.TRIANGLES, 0, this.mesh.vertCount);

    // 3. Draw Soft Ground Contact Shadows
    if (this.shadows.vertCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);

      gl.useProgram(this.shadowProg);
      gl.uniformMatrix4fv(this.shadowLoc.uVP, false, this.vpMatrix);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowVbo);
      const sSub = this.shadows.data.subarray(0, this.shadows.vertCount * 4);
      gl.bufferData(gl.ARRAY_BUFFER, sSub, gl.DYNAMIC_DRAW);

      gl.enableVertexAttribArray(this.shadowLoc.aPos);
      gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(this.shadowLoc.aAlpha);
      gl.vertexAttribPointer(this.shadowLoc.aAlpha, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.TRIANGLES, 0, this.shadows.vertCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    const err = gl.getError();
    if (err !== gl.NO_ERROR) {
      this.glErrors++;
    }
  }
}
