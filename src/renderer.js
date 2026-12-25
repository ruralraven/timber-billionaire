// Timber Billionaire v2 — Pure WebGL1 Textured 3D Renderer (First-Person + 3rd-Person + Detailed World)

import { getCameraBasis } from "./camera.js";
import { SAWMILL_POS, SELL_PAD_POS, UPGRADE_PAD_POS, ZONES } from "./data.js";
import { getAxe } from "./economy.js";
import { createProceduralAtlasTexture, getTileUV, MAT } from "./textures.js";
import { CREEK_BOUNDS } from "./world.js";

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

// 11 floats per vertex: x, y, z, nx, ny, nz, r, g, b, u, v
class MeshBatch {
  constructor(initialVerts = 50000) {
    this.stride = 11;
    this.data = new Float32Array(initialVerts * 11);
    this.vertCount = 0;
  }

  reset() {
    this.vertCount = 0;
  }

  _ensure(addVerts) {
    const needed = (this.vertCount + addVerts) * 11;
    if (needed <= this.data.length) return;
    let nextLen = this.data.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Float32Array(nextLen);
    next.set(this.data);
    this.data = next;
  }

  addTriUV(ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv, r, g, b) {
    this._ensure(3);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    let o = this.vertCount * 11;
    const d = this.data;
    d[o++] = ax; d[o++] = ay; d[o++] = az; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = au; d[o++] = av;
    d[o++] = bx; d[o++] = by; d[o++] = bz; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = bu; d[o++] = bv;
    d[o++] = cx; d[o++] = cy; d[o++] = cz; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = cu; d[o++] = cv;
    this.vertCount += 3;
  }

  addQuadMat(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b, matId = MAT.PLAIN) {
    const [u0, v0, u1, v1] = getTileUV(matId);
    this.addTriUV(ax, ay, az, u0, v1, bx, by, bz, u1, v1, cx, cy, cz, u1, v0, r, g, b);
    this.addTriUV(ax, ay, az, u0, v1, cx, cy, cz, u1, v0, dx, dy, dz, u0, v0, r, g, b);
  }

  addBox(cx, cy, cz, sx, sy, sz, col, yaw = 0, pitch = 0, matId = MAT.PLAIN, topMatId = matId) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    const pts = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz]
    ];
    const w = pts.map(([x, y, z]) => {
      const y1 = y * cp - z * sp;
      const z1 = y * sp + z * cp;
      const x2 = x * cyaw + z1 * syaw;
      const z2 = -x * syaw + z1 * cyaw;
      return [cx + x2, cy + y1, cz + z2];
    });

    const [r, g, b] = col;
    this.addQuadMat(...w[4], ...w[5], ...w[6], ...w[7], r, g, b, matId);
    this.addQuadMat(...w[1], ...w[0], ...w[3], ...w[2], r, g, b, matId);
    this.addQuadMat(...w[5], ...w[1], ...w[2], ...w[6], r, g, b, matId);
    this.addQuadMat(...w[0], ...w[4], ...w[7], ...w[3], r, g, b, matId);
    this.addQuadMat(...w[7], ...w[6], ...w[2], ...w[3], r, g, b, topMatId);
    this.addQuadMat(...w[0], ...w[1], ...w[5], ...w[4], r, g, b, matId);
  }

  addFrustum(cx, y0, cz, rBottom, rTop, height, sides, col, tiltAngle = 0, tiltDir = 0, pivotY = y0, sideMat = MAT.PLAIN, topMat = sideMat) {
    const [r, g, b] = col;
    const ct = Math.cos(tiltAngle), st = Math.sin(tiltAngle);
    const cd = Math.cos(tiltDir), sd = Math.sin(tiltDir);
    const [su0, sv0, su1, sv1] = getTileUV(sideMat);
    const [tu0, tv0, tu1, tv1] = getTileUV(topMat);
    const tuc = (tu0 + tu1) * 0.5, tvc = (tv0 + tv1) * 0.5;
    const tur = (tu1 - tu0) * 0.48, tvr = (tv1 - tv0) * 0.48;

    const xform = (lx, ly, lz) => {
      if (tiltAngle === 0) return [cx + lx, ly, cz + lz];
      const dy = ly - pivotY;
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
    const caArr = [], saArr = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      caArr.push(ca); saArr.push(sa);
      bot.push(xform(ca * rBottom, y0, sa * rBottom));
      if (rTop > 0.001) top.push(xform(ca * rTop, y1, sa * rTop));
    }
    const apex = rTop <= 0.001 ? xform(0, y1, 0) : null;
    const topCenter = rTop > 0.001 ? xform(0, y1, 0) : null;

    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      if (apex) {
        this.addTriUV(...bot[ni], su1, sv1, ...bot[i], su0, sv1, ...apex, (su0 + su1) * 0.5, sv0, r, g, b);
      } else {
        this.addQuadMat(...bot[ni], ...bot[i], ...top[i], ...top[ni], r, g, b, sideMat);
        this.addTriUV(
          ...top[ni], tuc + caArr[ni] * tur, tvc + saArr[ni] * tvr,
          ...top[i], tuc + caArr[i] * tur, tvc + saArr[i] * tvr,
          ...topCenter, tuc, tvc,
          r, g, b
        );
      }
    }
  }
}

class ShadowBatch {
  constructor(initialVerts = 12000) {
    this.data = new Float32Array(initialVerts * 4);
    this.vertCount = 0;
  }

  reset() { this.vertCount = 0; }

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
    const y = 0.04;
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

    // Camera state: First-Person default!
    this.cameraMode = "first"; // "first" | "third"
    this.fpYaw = 0; // 0 looks along -Z toward Sawmill & Pine Grove
    this.fpPitch = -0.06;
    this.camDist = 21;
    this.camTarget = [0, 1.8, 4.5];
    this.camEye = [0, 2.0, 4.5];
    this.camForward = [0, 0, -1];
    this.vpMatrix = new Float32Array(16);
    this.invVpMatrix = new Float32Array(16);
    this.vmProj = new Float32Array(16);

    this.mesh = new MeshBatch(60000);
    this.vmMesh = new MeshBatch(4000);
    this.shadows = new ShadowBatch(14000);

    this.atlasTex = createProceduralAtlasTexture(gl);
    this._initShaders();
    this._initBuffers();
  }

  _initShaders() {
    const gl = this.gl;

    // 1. Sky gradient + glowing sun halo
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
        vec3 topCol = vec3(0.16, 0.56, 0.96);
        vec3 midCol = vec3(0.52, 0.82, 1.00);
        vec3 horCol = vec3(0.86, 0.96, 1.00);
        vec3 col = mix(horCol, midCol, smoothstep(0.0, 0.45, vUv.y));
        col = mix(col, topCol, smoothstep(0.45, 1.0, vUv.y));
        // Cheerful warm sun glow in upper-right sky
        vec2 sunPos = vec2(0.76, 0.82);
        float d = length((vUv - sunPos) * vec2(1.5, 1.0));
        col += vec3(1.0, 0.96, 0.72) * smoothstep(0.28, 0.0, d) * 0.55;
        col += vec3(1.0, 1.0, 0.90) * smoothstep(0.06, 0.02, d) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }`
    );
    this.skyLoc = { aPos: gl.getAttribLocation(this.skyProg, "aPos") };

    // 2. Main textured + lit + fogged 3D shader
    this.mainProg = createProgram(
      gl,
      `attribute vec3 aPos;
      attribute vec3 aNorm;
      attribute vec3 aCol;
      attribute vec2 aUv;
      uniform mat4 uVP;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vNorm = aNorm;
        vCol = aCol;
        vWorldPos = aPos;
        vUv = aUv;
        gl_Position = uVP * vec4(aPos, 1.0);
      }`,
      `precision mediump float;
      uniform vec3 uCamPos;
      uniform sampler2D uAtlas;
      uniform float uUseFog;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vec3 texCol = texture2D(uAtlas, vUv).rgb;
        vec3 baseCol = vCol * texCol;
        vec3 N = normalize(vNorm);
        vec3 L = normalize(vec3(0.55, 0.82, 0.35));
        float ndl = max(dot(N, L), 0.0);
        vec3 hemi = mix(vec3(0.42, 0.48, 0.45), vec3(0.76, 0.84, 0.90), N.y * 0.5 + 0.5);
        vec3 lit = baseCol * (hemi * 0.68 + vec3(1.00, 0.97, 0.88) * ndl * 0.68);
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 20.0) * 0.14;
        lit += vec3(1.0, 0.98, 0.88) * spec;
        if (uUseFog > 0.5) {
          float dist = length(uCamPos - vWorldPos);
          float fog = smoothstep(68.0, 155.0, dist);
          vec3 fogCol = vec3(0.80, 0.93, 1.00);
          lit = mix(lit, fogCol, fog);
        }
        gl_FragColor = vec4(lit, 1.0);
      }`
    );
    this.mainLoc = {
      aPos: gl.getAttribLocation(this.mainProg, "aPos"),
      aNorm: gl.getAttribLocation(this.mainProg, "aNorm"),
      aCol: gl.getAttribLocation(this.mainProg, "aCol"),
      aUv: gl.getAttribLocation(this.mainProg, "aUv"),
      uVP: gl.getUniformLocation(this.mainProg, "uVP"),
      uCamPos: gl.getUniformLocation(this.mainProg, "uCamPos"),
      uAtlas: gl.getUniformLocation(this.mainProg, "uAtlas"),
      uUseFog: gl.getUniformLocation(this.mainProg, "uUseFog")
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
        gl_FragColor = vec4(0.05, 0.14, 0.09, vAlpha);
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
    this.vmVbo = gl.createBuffer();
    this.shadowVbo = gl.createBuffer();
  }

  setQuality(quality) {
    const maxDpr = quality === "lite" ? 1.0 : quality === "high" ? 2.0 : 1.25;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.resize();
  }

  setCameraMode(mode) {
    this.cameraMode = mode === "third" ? "third" : "first";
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
    this.fpYaw += deltaYaw;
  }

  zoom(deltaDist) {
    this.camDist = Math.max(12, Math.min(36, this.camDist + deltaDist));
  }

  updateCamera(world, dt, titleMode = false) {
    const aspect = this.width / Math.max(1, this.height);
    if (titleMode) {
      const yaw = Math.sin(world.time * 0.22) * 0.45;
      const dist = 25;
      const pitch = 0.62;
      const horiz = Math.cos(pitch) * dist;
      this.camTarget = [0, 1.8, 2.0];
      this.camEye = [Math.sin(yaw) * horiz, 1.8 + Math.sin(pitch) * dist, 2.0 + Math.cos(yaw) * horiz];
      const proj = mat4Perspective(aspect < 0.8 ? 0.96 : 0.78, aspect, 0.5, 260);
      const view = mat4LookAt(this.camEye, this.camTarget, [0, 1, 0]);
      this.vpMatrix = mat4Mul(proj, view);
      this.invVpMatrix = mat4Invert(this.vpMatrix);
      return;
    }

    const p = world.player;
    if (this.cameraMode === "first") {
      const bob = p.speed > 0.1 && p.onGround ? Math.sin(p.walkPhase * 1.15) * 0.09 : 0;
      const punch = p.chopPunch * 0.045;
      const basis = getCameraBasis(this.fpYaw, this.fpPitch - punch);
      this.camForward = basis.forward;
      this.camEye = [p.x, 1.88 + p.y + bob, p.z];
      this.camTarget = [
        this.camEye[0] + basis.forward[0],
        this.camEye[1] + basis.forward[1],
        this.camEye[2] + basis.forward[2]
      ];
      const proj = mat4Perspective(aspect < 0.8 ? 1.18 : 1.04, aspect, 0.15, 260);
      const view = mat4LookAt(this.camEye, this.camTarget, [0, 1, 0]);
      this.vpMatrix = mat4Mul(proj, view);
      this.invVpMatrix = mat4Invert(this.vpMatrix);
      this.vmProj = mat4Perspective(1.02, aspect, 0.05, 12);
    } else {
      // Smooth 3rd-person camera behind/above lumberjack using fpYaw
      const desiredX = p.x;
      const desiredZ = p.z;
      const smooth = Math.min(1, dt * 8.0);
      this.camTarget[0] += (desiredX - this.camTarget[0]) * smooth;
      this.camTarget[1] = 1.4 + p.y;
      this.camTarget[2] += (desiredZ - this.camTarget[2]) * smooth;

      const pitch3 = 0.62;
      const horiz = Math.cos(pitch3) * this.camDist;
      this.camEye = [
        this.camTarget[0] - Math.sin(this.fpYaw) * horiz,
        this.camTarget[1] + Math.sin(pitch3) * this.camDist,
        this.camTarget[2] + Math.cos(this.fpYaw) * horiz
      ];
      const basis = getCameraBasis(this.fpYaw, -0.2);
      this.camForward = basis.forward;
      const proj = mat4Perspective(aspect < 0.8 ? 0.96 : 0.78, aspect, 0.5, 260);
      const view = mat4LookAt(this.camEye, this.camTarget, [0, 1, 0]);
      this.vpMatrix = mat4Mul(proj, view);
      this.invVpMatrix = mat4Invert(this.vpMatrix);
    }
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
    const quality = state.settings?.quality || "balanced";
    m.reset();
    sh.reset();

    // 1. Textured biome terrain slabs & outer valley meadow
    m.addBox(0, -0.55, 36, 190, 0.9, 190, [0.34, 0.72, 0.28], 0, 0, MAT.GRASS, MAT.GRASS);
    m.addBox(0, -0.08, -2, 32, 0.16, 18, [0.46, 0.82, 0.34], 0, 0, MAT.GRASS, MAT.GRASS);
    for (const z of ZONES) {
      const cx = (z.bounds.minX + z.bounds.maxX) * 0.5;
      const cz = (z.bounds.minZ + z.bounds.maxZ) * 0.5;
      const sx = z.bounds.maxX - z.bounds.minX + 3.0;
      const sz = z.bounds.maxZ - z.bounds.minZ + 3.0;
      const unlocked = state.unlockedZones[z.id];
      const col = unlocked ? z.groundColor : z.groundColor.map((c) => c * 0.75);
      const mat = z.id === 4 ? MAT.MARBLE : MAT.GRASS;
      m.addBox(cx, -0.06, cz, sx, 0.14, sz, col, 0, 0, mat, mat);
    }

    // Textured cobblestone / stone / marble trails
    m.addBox(0, 0.015, 13, 4.4, 0.05, 34, [0.84, 0.74, 0.54], 0, 0, MAT.STONE_PATH, MAT.STONE_PATH);
    m.addBox(0, 0.018, 43, 4.4, 0.05, 30, [0.72, 0.82, 0.84], 0, 0, MAT.STONE_PATH, MAT.STONE_PATH);
    m.addBox(0, 0.02, 73, 4.8, 0.05, 30, [1.0, 0.90, 0.54], 0, 0, MAT.MARBLE, MAT.MARBLE);
    m.addBox(0, 0.016, 12, 108, 0.05, 4.2, [0.82, 0.72, 0.52], 0, 0, MAT.STONE_PATH, MAT.STONE_PATH);

    // 2. Sparkling Blue Forest Creek / Pond + Wooden Footbridge!
    const cb = CREEK_BOUNDS;
    const creekCx = (cb.minX + cb.maxX) * 0.5;
    const creekCz = (cb.minZ + cb.maxZ) * 0.5;
    const creekW = cb.maxX - cb.minX;
    const creekL = cb.maxZ - cb.minZ;
    // Pebble bank rim
    m.addBox(creekCx, 0.01, creekCz, creekW + 1.2, 0.06, creekL + 1.2, [0.68, 0.64, 0.54], 0, 0, MAT.STONE_PATH, MAT.STONE_PATH);
    // Shimmering water surface
    const shimmer = 0.94 + Math.sin(world.time * 2.8) * 0.06;
    m.addBox(creekCx, 0.05, creekCz, creekW, 0.06, creekL, [0.18 * shimmer, 0.68 * shimmer, 0.98], 0, 0, MAT.WATER, MAT.WATER);
    // Wooden Footbridge crossing at z = 12
    m.addBox(creekCx, 0.34, cb.bridgeZ, creekW + 1.8, 0.22, 4.4, [0.66, 0.44, 0.24], 0, 0, MAT.PLANKS, MAT.PLANKS);
    for (const side of [-2.05, 2.05]) {
      m.addBox(creekCx, 1.05, cb.bridgeZ + side, creekW + 1.6, 0.14, 0.16, [0.54, 0.35, 0.18], 0, 0, MAT.PLANKS);
      for (const px of [cb.minX - 0.6, creekCx, cb.maxX + 0.6]) {
        m.addBox(px, 0.72, cb.bridgeZ + side, 0.22, 0.85, 0.22, [0.46, 0.28, 0.14], 0, 0, MAT.BARK);
      }
    }

    // 3. Distant Scenic Mountain & Pine Silhouette Ring around the valley!
    const mtnCount = quality === "lite" ? 12 : 20;
    for (let i = 0; i < mtnCount; i++) {
      const ang = (i / mtnCount) * Math.PI * 2;
      const rad = 112 + (i % 3) * 10;
      const mx = Math.cos(ang) * rad;
      const mz = 34 + Math.sin(ang) * rad;
      const h = 18 + (i % 4) * 7;
      const baseR = 14 + (i % 3) * 4;
      m.addFrustum(mx, -0.5, mz, baseR, 0.01, h, 6, [0.28, 0.48, 0.46], 0, 0, 0, MAT.PLAIN);
      if (h >= 25) {
        m.addFrustum(mx, h * 0.66, mz, baseR * 0.34, 0.01, h * 0.35, 6, [0.94, 0.97, 1.0], 0, 0, 0, MAT.PLAIN);
      }
    }

    // 4. Detailed 3D Sawmill Depot
    this._buildSawmill(world);

    // 5. Unlock Gates
    this._buildGates(world);

    // 6. Rich Environmental Props (Lanterns, Signposts, Fallen Logs, Mushrooms, Flowers, Grass, Rocks, Crystals, Pillars)
    this._buildProps(world, quality);

    // 7. Detailed Trees & Concentric-Ring Stumps
    for (let i = 0; i < world.trees.length; i++) {
      this._buildTree(world.trees[i], world.time, quality);
    }

    // 8. Dropped & Flying 3D Logs
    for (let i = 0; i < world.droppedLogs.length; i++) {
      const log = world.droppedLogs[i];
      const col = log.golden ? [1.0, 0.86, 0.22] : ZONES[log.zoneId].logColor;
      m.addBox(log.x, log.y, log.z, 0.95, 0.36, 0.36, col, log.rot, 0, log.golden ? MAT.GOLD : MAT.BARK);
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
      m.addBox(x, y, z, 0.9, 0.34, 0.34, col, u * 6.0, 0, fl.golden ? MAT.GOLD : MAT.BARK);
    }

    // 9. Lumberjack (drawn in 3rd-person or on Title Screen)
    if (this.cameraMode === "third" || !world.state._startedFlag) {
      this._buildLumberjack(world);
    }

    // 10. Detailed Helpers, Log Truck & Golden Harvest Drone
    for (let i = 0; i < world.helpers.length; i++) {
      this._buildHelper(world.helpers[i]);
    }
    if (state.truckLevel > 0) this._buildTruck(world.truck, state.truckLevel);
    if (state.droneLevel > 0) this._buildDrone(world.drone);

    // 11. Chimney Smoke Puffs, Particles & Layered Clouds
    for (let i = 0; i < world.smokePuffs.length; i++) {
      const sp = world.smokePuffs[i];
      const fade = 0.78 + (1 - sp.life / sp.maxLife) * 0.20;
      m.addBox(sp.x, sp.y, sp.z, sp.size, sp.size * 0.85, sp.size, [fade, fade, fade + 0.02], sp.life, 0, MAT.PLAIN);
    }
    for (let i = 0; i < world.particles.length; i++) {
      const p = world.particles[i];
      const s = p.size * Math.min(1, p.life / 0.25);
      m.addBox(p.x, p.y, p.z, s, s, s, p.color, p.life * 5, 0, MAT.PLAIN);
    }

    const cloudLimit = quality === "lite" ? 6 : world.clouds.length;
    for (let i = 0; i < cloudLimit; i++) {
      const c = world.clouds[i];
      m.addBox(c.x, c.y, c.z, c.scale * 2.4, c.scale * 0.55, c.scale * 1.15, [0.98, 0.99, 1.0]);
      m.addBox(c.x + c.scale * 0.55, c.y + c.scale * 0.30, c.z, c.scale * 1.25, c.scale * 0.45, c.scale * 0.85, [1.0, 1.0, 1.0]);
      m.addBox(c.x - c.scale * 0.65, c.y + c.scale * 0.20, c.z + 0.2, c.scale * 0.95, c.scale * 0.38, c.scale * 0.75, [0.96, 0.98, 1.0]);
    }
  }

  _buildSawmill(world) {
    const m = this.mesh;
    const sh = this.shadows;
    const millLv = world.state.millLevel;
    const sx = SAWMILL_POS.x;
    const sz = SAWMILL_POS.z;
    const pulse = 0.88 + Math.sin(world.time * 4.2) * 0.12;

    // Timber platform
    m.addBox(sx, 0.18, sz, 11.8, 0.36, 6.6, [0.64, 0.46, 0.26], 0, 0, MAT.PLANKS, MAT.PLANKS);
    sh.addDisc(sx, sz, 7.2, 0.24, 12);

    // Timber-frame cabin walls
    const wallCol = millLv >= 6 ? [0.98, 0.88, 0.56] : [0.82, 0.60, 0.36];
    m.addBox(sx, 1.9, sz - 0.8, 8.8, 3.1, 4.2, wallCol, 0, 0, MAT.PLANKS, MAT.PLANKS);
    const trimCol = millLv >= 6 ? [1.0, 0.86, 0.22] : [0.44, 0.28, 0.14];
    const trimMat = millLv >= 6 ? MAT.GOLD : MAT.BARK;
    for (const dx of [-4.5, 0, 4.5]) {
      for (const dz of [-2.8, 1.4]) {
        if (dx === 0 && dz > 0) continue;
        m.addBox(sx + dx, 1.95, sz + dz, 0.50, 3.6, 0.50, trimCol, 0, 0, trimMat);
      }
    }

    // Brick Chimney on right rear corner!
    m.addBox(sx + 3.2, 3.4, sz - 1.6, 1.35, 5.2, 1.35, [0.86, 0.34, 0.26], 0, 0, MAT.BRICK, MAT.BRICK);
    m.addBox(sx + 3.2, 6.0, sz - 1.6, 1.55, 0.32, 1.55, [0.55, 0.54, 0.52], 0, 0, MAT.STONE_PATH);

    // Shingled Pitched Roof (expands with awning at lv 2+)
    const roofCol = millLv >= 8 ? [1.0, 0.82, 0.18] : millLv >= 4 ? [0.18, 0.60, 0.80] : [0.86, 0.26, 0.20];
    const roofMat = millLv >= 8 ? MAT.GOLD : MAT.SHINGLES;
    const roofDepth = millLv >= 2 ? 7.4 : 5.4;
    m.addBox(sx, 3.85, sz - 0.2, 10.8, 0.62, roofDepth, roofCol, 0, 0, roofMat, roofMat);
    m.addBox(sx, 4.52, sz - 0.2, 7.8, 0.72, roofDepth * 0.72, roofCol.map((c) => Math.min(1, c * 1.08)), 0, 0, roofMat, roofMat);

    // Warm Glowing Hanging Lanterns under front eaves!
    for (const lx of [-3.4, 3.4]) {
      m.addBox(sx + lx, 3.25, sz + 1.8, 0.08, 0.55, 0.08, [0.22, 0.22, 0.24], 0, 0, MAT.METAL);
      m.addBox(sx + lx, 2.85, sz + 1.8, 0.36, 0.44, 0.36, [1.0, 0.90, 0.38], 0, 0, MAT.GOLD);
    }

    // Conveyor Belt & Moving Rollers
    m.addBox(sx, 0.55, sz + 2.5, 2.4, 0.48, 3.9, [0.28, 0.30, 0.34], 0, 0, MAT.METAL, MAT.METAL);
    for (let i = 0; i < 6; i++) {
      const slatZ = sz + 4.2 - ((i / 6 + world.conveyorOffset * 0.2) % 1.0) * 3.4;
      m.addBox(sx, 0.82, slatZ, 2.1, 0.10, 0.22, [0.58, 0.62, 0.68], 0, 0, MAT.METAL);
    }

    // Spinning Metallic Circular Buzzsaw Blade(s)!
    const drawSaw = (bx, by, bz) => {
      m.addBox(bx, by, bz, 0.16, 1.50, 1.50, [0.90, 0.94, 0.98], 0, world.sawSpin, MAT.METAL);
      m.addBox(bx, by, bz, 0.18, 1.50, 1.50, [0.80, 0.84, 0.90], 0, world.sawSpin + Math.PI * 0.25, MAT.METAL);
      m.addBox(bx, by, bz, 0.28, 0.40, 0.40, [0.98, 0.72, 0.16], 0, 0, MAT.GOLD);
    };
    drawSaw(sx - 0.95, 1.50, sz + 1.5);
    if (millLv >= 3) drawSaw(sx + 0.95, 1.50, sz + 1.5);

    // Growing Stacked Lumber Yard
    const yardLogs = Math.min(18, 4 + Math.floor(Math.log2(1 + world.state.stats.logsSold)) + millLv);
    for (let i = 0; i < yardLogs; i++) {
      const row = Math.floor(i / 6);
      const colIdx = i % 6;
      m.addBox(sx - 7.1 + colIdx * 0.42, 0.28 + row * 0.38, sz - 0.3, 0.36, 0.36, 2.5, [0.68, 0.46, 0.24], 0, 0, MAT.BARK, MAT.PLANKS);
    }

    // Golden Sky Beacon at Mill lv 8+
    if (millLv >= 8) {
      m.addFrustum(sx, 4.9, sz - 0.2, 0.48, 0.24, 18, 8, [1.0, 0.92, 0.34], 0, 0, 0, MAT.GOLD);
    }

    // Ornate Glowing Golden SELL PAD & Blue UPGRADE PAD
    const sp = SELL_PAD_POS;
    m.addBox(sp.x, 0.06, sp.z, 5.6, 0.12, 4.4, [1.0 * pulse, 0.82 * pulse, 0.16], 0, 0, MAT.GOLD, MAT.GOLD);
    m.addBox(sp.x, 0.12, sp.z, 4.6, 0.08, 3.4, [1.0, 0.96, 0.56], 0, 0, MAT.GOLD, MAT.GOLD);

    const up = UPGRADE_PAD_POS;
    m.addBox(up.x, 0.06, up.z, 4.4, 0.12, 4.0, [0.16, 0.72 * pulse, 1.0 * pulse], 0, 0, MAT.CRYSTAL, MAT.CRYSTAL);
    m.addBox(up.x, 0.12, up.z, 3.4, 0.08, 3.0, [0.56, 0.92, 1.0], 0, 0, MAT.CRYSTAL, MAT.CRYSTAL);
  }

  _buildGates(world) {
    const m = this.mesh;
    for (let i = 1; i < ZONES.length; i++) {
      const z = ZONES[i];
      const g = z.gate;
      if (!g) continue;
      const unlocked = world.state.unlockedZones[i];
      const pillarCol = unlocked ? g.color : [0.62, 0.44, 0.26];
      const mat = i === 4 ? MAT.GOLD : i === 3 ? MAT.CRYSTAL : MAT.PLANKS;
      const yaw = g.axis === "x" ? Math.PI * 0.5 : 0;
      const offX = g.axis === "x" ? 0 : 2.8;
      const offZ = g.axis === "x" ? 2.8 : 0;

      m.addBox(g.x - offX, 2.2, g.z - offZ, 0.82, 4.4, 0.82, pillarCol, 0, 0, mat);
      m.addBox(g.x + offX, 2.2, g.z + offZ, 0.82, 4.4, 0.82, pillarCol, 0, 0, mat);
      m.addBox(g.x, 4.5, g.z, 6.9, 0.75, 1.0, unlocked ? g.color : [0.80, 0.60, 0.24], yaw, 0, mat);

      if (!unlocked) {
        m.addBox(g.x, 1.35, g.z, 5.4, 0.34, 0.24, [0.92, 0.26, 0.20], yaw, 0, MAT.PLANKS);
        m.addBox(g.x, 2.35, g.z, 5.4, 0.34, 0.24, [0.98, 0.86, 0.24], yaw, 0, MAT.PLANKS);
      }
    }
  }

  _buildProps(world, quality) {
    const m = this.mesh;
    const sh = this.shadows;
    for (let i = 0; i < world.props.length; i++) {
      const p = world.props[i];
      if (quality === "lite" && p.tier !== "always") continue;
      if (quality === "balanced" && p.tier === "high") continue;

      if (p.type === "lantern") {
        m.addBox(p.x, 1.6, p.z, 0.22, 3.2, 0.22, [0.34, 0.24, 0.16], 0, 0, MAT.BARK);
        m.addBox(p.x, 3.25, p.z, 0.52, 0.14, 0.52, [0.22, 0.24, 0.28], 0, 0, MAT.METAL);
        m.addBox(p.x, 2.95, p.z, 0.38, 0.44, 0.38, [1.0, 0.92, 0.44], 0, 0, MAT.GOLD);
        sh.addDisc(p.x, p.z, 0.45, 0.20, 6);
      } else if (p.type === "signpost") {
        m.addBox(p.x, 1.25, p.z, 0.24, 2.5, 0.24, [0.46, 0.30, 0.16], 0, 0, MAT.BARK);
        m.addBox(p.x, 2.15, p.z, 1.6, 0.36, 0.14, [0.84, 0.66, 0.38], p.rot, 0, MAT.PLANKS);
        m.addBox(p.x, 1.68, p.z, 1.4, 0.34, 0.14, [0.76, 0.58, 0.34], p.rot + 1.2, 0, MAT.PLANKS);
      } else if (p.type === "fallen_log") {
        m.addBox(p.x, 0.30, p.z, 2.6, 0.58, 0.58, [0.48, 0.34, 0.20], p.rot, 0, MAT.BARK, MAT.GRASS);
        sh.addDisc(p.x, p.z, 1.2, 0.20, 8);
      } else if (p.type === "mushroom") {
        m.addFrustum(p.x, 0, p.z, 0.10 * p.scale, 0.08 * p.scale, 0.28 * p.scale, 6, [0.96, 0.94, 0.86]);
        m.addFrustum(p.x, 0.24 * p.scale, p.z, 0.28 * p.scale, 0.08 * p.scale, 0.20 * p.scale, 7, [0.92, 0.20, 0.18]);
        m.addBox(p.x + 0.08, 0.36 * p.scale, p.z, 0.09 * p.scale, 0.06, 0.09 * p.scale, [1, 1, 1]);
      } else if (p.type === "grass") {
        m.addBox(p.x, 0.22 * p.scale, p.z, 0.10, 0.44 * p.scale, 0.36 * p.scale, [0.24, 0.72, 0.28], p.rot, 0, MAT.LEAVES);
        m.addBox(p.x, 0.22 * p.scale, p.z, 0.36 * p.scale, 0.44 * p.scale, 0.10, [0.28, 0.76, 0.30], p.rot, 0, MAT.LEAVES);
      } else if (p.type === "crystal") {
        const glow = 0.88 + Math.sin(world.time * 3 + p.x) * 0.12;
        m.addFrustum(p.x, 0, p.z, 0.56 * p.scale, 0.02, 2.3 * p.scale, 5, [0.18 * glow, 0.94 * glow, 0.98 * glow], 0, 0, 0, MAT.CRYSTAL);
        m.addFrustum(p.x + 0.45, 0, p.z + 0.25, 0.36 * p.scale, 0.02, 1.4 * p.scale, 5, [0.38 * glow, 0.98 * glow, 1.0], 0, 0, 0, MAT.CRYSTAL);
      } else if (p.type === "pillar") {
        m.addBox(p.x, 0.25, p.z, 1.3, 0.5, 1.3, [0.98, 0.95, 0.88], 0, 0, MAT.MARBLE, MAT.MARBLE);
        m.addFrustum(p.x, 0.5, p.z, 0.42, 0.38, 3.6, 8, [0.98, 0.96, 0.90], 0, 0, 0, MAT.MARBLE);
        m.addBox(p.x, 4.25, p.z, 1.25, 0.35, 1.25, [1.0, 0.86, 0.22], 0, 0, MAT.GOLD, MAT.GOLD);
      } else if (p.type === "rock") {
        m.addBox(p.x, 0.26 * p.scale, p.z, 1.0 * p.scale, 0.56 * p.scale, 0.85 * p.scale, [0.60, 0.64, 0.64], p.rot, 0, MAT.STONE_PATH, MAT.GRASS);
      } else if (p.type === "flower") {
        const fCols = [[1.0, 0.88, 0.20], [1.0, 0.42, 0.54], [0.98, 0.98, 0.98], [0.58, 0.72, 1.0]];
        m.addBox(p.x, 0.16, p.z, 0.08, 0.32, 0.08, [0.22, 0.68, 0.24]);
        m.addBox(p.x, 0.34, p.z, 0.26, 0.14, 0.26, fCols[p.colorIdx % 4]);
      }
    }
  }

  _buildTree(t, time, quality) {
    const m = this.mesh;
    const sh = this.shadows;
    const zone = ZONES[t.zoneId];
    const s = t.scale * (t.state === "alive" ? t.growScale : 1);
    const trunkMat = t.golden ? MAT.GOLD : zone.style === "birch" ? MAT.BIRCH_BARK : MAT.BARK;
    const leafMat = t.golden || zone.style === "golden" ? MAT.GOLD : MAT.LEAVES;

    // Detailed Cut Stump with concentric WOOD_RINGS on top!
    if (t.state === "stump") {
      m.addFrustum(t.x, 0, t.z, 0.54 * t.scale, 0.42 * t.scale, 0.46, 8, zone.trunkColor, 0, 0, 0, trunkMat, MAT.WOOD_RINGS);
      sh.addDisc(t.x, t.z, 0.72 * t.scale, 0.22, 8);
      return;
    }

    const shakeAmt = t.shake > 0 ? Math.sin(time * 60) * t.shake * 0.35 : 0;
    const tiltAngle = t.state === "falling" ? Math.pow(t.fallProgress, 1.8) * (Math.PI * 0.48) : Math.abs(shakeAmt);
    const tiltDir = t.state === "falling" ? t.fallAngle : (shakeAmt >= 0 ? 0 : Math.PI);

    const trunkCol = t.golden ? [1.0, 0.84, 0.24] : zone.trunkColor;
    const leafCol = t.golden ? [1.0, 0.92, 0.28] : zone.leafColors[t.variant % zone.leafColors.length];
    const leafCol2 = leafCol.map((c) => Math.min(1, c * 1.12));

    sh.addDisc(t.x, t.z, 1.75 * s, 0.26, 10);

    // Flared root buttresses at base (on balanced/high)
    if (quality !== "lite" && t.state === "alive") {
      m.addFrustum(t.x, 0, t.z, 0.62 * s, 0.34 * s, 0.48 * s, 6, trunkCol, 0, 0, 0, trunkMat);
    }

    if (zone.style === "pine") {
      m.addFrustum(t.x, 0, t.z, 0.40 * s, 0.28 * s, 2.0 * s, 7, trunkCol, tiltAngle, tiltDir, 0, trunkMat);
      m.addFrustum(t.x, 1.5 * s, t.z, 1.65 * s, 0.01, 2.0 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 2.8 * s, t.z, 1.32 * s, 0.01, 1.8 * s, 7, leafCol2, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 4.0 * s, t.z, 0.90 * s, 0.01, 1.4 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
    } else if (zone.style === "redwood") {
      m.addFrustum(t.x, 0, t.z, 0.64 * s, 0.46 * s, 3.6 * s, 8, trunkCol, tiltAngle, tiltDir, 0, trunkMat);
      // Glowing teal crystal veins on trunk
      if (quality !== "lite" && t.state === "alive") {
        m.addBox(t.x + 0.48 * s, 1.5 * s, t.z, 0.14, 1.4 * s, 0.16, [0.20, 0.96, 0.98], 0, 0, MAT.CRYSTAL);
      }
      m.addFrustum(t.x, 2.9 * s, t.z, 2.05 * s, 0.45 * s, 1.9 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 4.5 * s, t.z, 1.62 * s, 0.30 * s, 1.8 * s, 7, leafCol2, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 6.0 * s, t.z, 1.08 * s, 0.01, 1.5 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
    } else if (zone.style === "birch") {
      m.addFrustum(t.x, 0, t.z, 0.34 * s, 0.25 * s, 2.7 * s, 7, trunkCol, tiltAngle, tiltDir, 0, trunkMat);
      m.addFrustum(t.x, 2.3 * s, t.z, 1.52 * s, 0.98 * s, 1.6 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 3.6 * s, t.z, 1.12 * s, 0.25 * s, 1.1 * s, 7, leafCol2, tiltAngle, tiltDir, 0, leafMat);
    } else if (zone.style === "golden") {
      m.addFrustum(t.x, 0, t.z, 0.50 * s, 0.38 * s, 2.9 * s, 8, trunkCol, tiltAngle, tiltDir, 0, MAT.GOLD);
      m.addFrustum(t.x, 2.4 * s, t.z, 1.82 * s, 1.28 * s, 1.8 * s, 8, leafCol, tiltAngle, tiltDir, 0, MAT.GOLD);
      m.addFrustum(t.x, 4.0 * s, t.z, 1.30 * s, 0.02, 1.6 * s, 8, leafCol2, tiltAngle, tiltDir, 0, MAT.GOLD);
    } else {
      // Autumn Maple with side branch & layered irregular clusters
      m.addFrustum(t.x, 0, t.z, 0.42 * s, 0.30 * s, 2.3 * s, 7, trunkCol, tiltAngle, tiltDir, 0, trunkMat);
      if (quality !== "lite" && t.state === "alive") {
        const bx = t.x + Math.cos(t.branchRot) * 0.65 * s;
        const bz = t.z + Math.sin(t.branchRot) * 0.65 * s;
        m.addBox(bx, 1.85 * s, bz, 0.20 * s, 0.20 * s, 0.95 * s, trunkCol, t.branchRot, 0.5, trunkMat);
      }
      m.addFrustum(t.x, 1.9 * s, t.z, 1.72 * s, 1.18 * s, 1.55 * s, 7, leafCol, tiltAngle, tiltDir, 0, leafMat);
      m.addFrustum(t.x, 3.25 * s, t.z, 1.24 * s, 0.30 * s, 1.25 * s, 7, leafCol2, tiltAngle, tiltDir, 0, leafMat);
    }
  }

  _buildLumberjack(world) {
    const m = this.mesh;
    const sh = this.shadows;
    const p = world.player;
    const state = world.state;
    const yaw = p.yaw;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const toWorld = (lx, ly, lz) => [p.x + lx * cy + lz * sy, ly + p.y, p.z - lx * sy + lz * cy];

    sh.addDisc(p.x, p.z, 0.95, 0.30, 10);

    const walk = p.speed > 0.1 ? Math.sin(p.walkPhase) * 0.45 : 0;
    const bob = p.speed > 0.1 ? Math.abs(Math.sin(p.walkPhase)) * 0.08 : 0;

    const lLeg = toWorld(-0.20, 0.42 + bob, walk * 0.35);
    const rLeg = toWorld(0.20, 0.42 + bob, -walk * 0.35);
    m.addBox(...lLeg, 0.28, 0.62, 0.28, [0.18, 0.34, 0.64], yaw);
    m.addBox(...rLeg, 0.28, 0.62, 0.28, [0.18, 0.34, 0.64], yaw);
    const bootCol = state.bootsLevel >= 5 ? [1.0, 0.84, 0.18] : [0.28, 0.18, 0.12];
    m.addBox(lLeg[0], 0.12 + p.y, lLeg[2], 0.30, 0.24, 0.38, bootCol, yaw);
    m.addBox(rLeg[0], 0.12 + p.y, rLeg[2], 0.30, 0.24, 0.38, bootCol, yaw);

    // Flannel torso
    m.addBox(...toWorld(0, 1.15 + bob, 0), 0.72, 0.88, 0.44, [0.88, 0.18, 0.18], yaw, 0, MAT.FLANNEL);
    m.addBox(...toWorld(0, 1.88 + bob, 0), 0.54, 0.54, 0.54, [0.98, 0.82, 0.68], yaw);
    m.addBox(...toWorld(0, 2.20 + bob, -0.02), 0.58, 0.24, 0.58, [0.92, 0.20, 0.18], yaw);
    m.addBox(...toWorld(0, 2.38 + bob, -0.04), 0.22, 0.18, 0.22, [0.98, 0.96, 0.92], yaw);

    if (state.billionReached || state.prestigeCount > 0) {
      m.addBox(...toWorld(0, 2.54 + bob, 0), 0.56, 0.18, 0.56, [1.0, 0.86, 0.16], yaw, 0, MAT.GOLD);
      m.addBox(...toWorld(-0.20, 2.70 + bob, 0.20), 0.14, 0.22, 0.14, [1.0, 0.92, 0.30], yaw, 0, MAT.GOLD);
      m.addBox(...toWorld(0.20, 2.70 + bob, 0.20), 0.14, 0.22, 0.14, [1.0, 0.92, 0.30], yaw, 0, MAT.GOLD);
      m.addBox(...toWorld(0, 2.74 + bob, 0.20), 0.14, 0.28, 0.14, [0.22, 0.96, 1.0], yaw, 0, MAT.CRYSTAL);
    }

    m.addBox(...toWorld(-0.48, 1.15 + bob, -walk * 0.28), 0.24, 0.68, 0.24, [0.88, 0.18, 0.18], yaw, 0, MAT.FLANNEL);

    const swingAng = p.swinging ? Math.sin(p.swingProgress * Math.PI) * 1.35 : 0;
    const armZ = 0.12 + Math.sin(swingAng) * 0.35;
    const armY = 1.18 + bob + Math.cos(swingAng) * 0.14;
    m.addBox(...toWorld(0.48, armY, armZ), 0.24, 0.68, 0.24, [0.88, 0.18, 0.18], yaw, -swingAng * 0.8, MAT.FLANNEL);

    const axe = getAxe(state);
    const toolPos = toWorld(0.54, armY + 0.05, armZ + 0.50);
    m.addBox(...toolPos, 0.12, 0.12, 1.05, axe.handleColor, yaw, -swingAng, MAT.BARK);
    const headPos = toWorld(0.54, armY + 0.12 - Math.sin(swingAng) * 0.32, armZ + 0.92);
    m.addBox(...headPos, 0.18, 0.52, 0.42, axe.headColor, yaw, -swingAng, MAT.METAL);

    const bagCount = state.bag.length;
    if (bagCount > 0) {
      const visibleLogs = Math.min(24, bagCount);
      for (let i = 0; i < visibleLogs; i++) {
        const layer = Math.floor(i / 3);
        const colIdx = (i % 3) - 1;
        const item = state.bag[bagCount - 1 - i] || state.bag[0];
        const col = item.golden ? [1.0, 0.86, 0.18] : ZONES[item.zoneId].logColor;
        const lp = toWorld(colIdx * 0.30, 1.15 + bob + layer * 0.26, -0.52);
        m.addBox(...lp, 0.26, 0.24, 0.72, col, yaw, 0, item.golden ? MAT.GOLD : MAT.BARK);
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
    m.addBox(...toW(0, 0.90, 0), 0.56, 0.68, 0.34, h.shirtColor, h.yaw, 0, MAT.FLANNEL);
    m.addBox(...toW(0, 1.48, 0), 0.44, 0.44, 0.44, [0.98, 0.82, 0.68], h.yaw);
    m.addBox(...toW(0, 1.74, 0), 0.54, 0.16, 0.54, h.shirtColor, h.yaw); // brimmed hat

    const swing = h.state === "chop" ? Math.sin(h.swingProgress * Math.PI) * 1.1 : 0;
    m.addBox(...toW(0.40, 0.92, 0.32), 0.08, 0.08, 0.75, [0.48, 0.30, 0.16], h.yaw, -swing, MAT.BARK);
    m.addBox(...toW(0.40, 0.98, 0.62), 0.10, 0.32, 0.24, [0.86, 0.90, 0.94], h.yaw, -swing, MAT.METAL);

    if (h.carrying > 0) {
      for (let i = 0; i < h.carrying; i++) {
        m.addBox(...toW(0, 0.95 + i * 0.22, -0.40), 0.58, 0.20, 0.22, [0.64, 0.42, 0.20], h.yaw, 0, MAT.BARK);
      }
    }
  }

  _buildTruck(truck, tier) {
    const m = this.mesh;
    const sh = this.shadows;
    const cy = Math.cos(truck.yaw), sy = Math.sin(truck.yaw);
    const toW = (lx, ly, lz) => [truck.x + lx * cy + lz * sy, ly, truck.z - lx * sy + lz * cy];
    sh.addDisc(truck.x, truck.z, 2.8, 0.28, 10);

    const cabCol = tier >= 5 ? [1.0, 0.84, 0.18] : tier >= 3 ? [0.16, 0.56, 0.94] : [0.92, 0.22, 0.16];
    const cabMat = tier >= 5 ? MAT.GOLD : MAT.METAL;
    m.addBox(...toW(0, 0.65, 0), 2.1, 0.42, 4.8, [0.22, 0.24, 0.28], truck.yaw, 0, MAT.METAL);
    m.addBox(...toW(0, 1.48, 1.45), 1.95, 1.35, 1.65, cabCol, truck.yaw, 0, cabMat);
    m.addBox(...toW(0, 1.62, 2.28), 1.65, 0.62, 0.12, [0.68, 0.92, 1.0], truck.yaw, 0, MAT.CRYSTAL);
    // Headlights!
    m.addBox(...toW(-0.68, 1.02, 2.30), 0.30, 0.22, 0.10, [1.0, 0.96, 0.60], truck.yaw, 0, MAT.GOLD);
    m.addBox(...toW(0.68, 1.02, 2.30), 0.30, 0.22, 0.10, [1.0, 0.96, 0.60], truck.yaw, 0, MAT.GOLD);
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.45, 1.45]) {
        m.addBox(...toW(wx, 0.48, wz), 0.36, 0.88, 0.88, [0.14, 0.15, 0.18], truck.yaw, truck.wheelSpin, MAT.METAL);
      }
    }
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        m.addBox(...toW(col * 0.54, 1.15 + row * 0.48, -0.85), 0.46, 0.46, 2.8, [0.64, 0.40, 0.18], truck.yaw, 0, MAT.BARK);
      }
    }
  }

  _buildDrone(drone) {
    const m = this.mesh;
    const sh = this.shadows;
    sh.addDisc(drone.x, drone.z, 0.7, 0.18, 8);
    m.addBox(drone.x, drone.y, drone.z, 0.92, 0.32, 0.92, [1.0, 0.86, 0.20], drone.rotorSpin * 0.1, 0, MAT.GOLD);
    m.addBox(drone.x, drone.y + 0.18, drone.z, 0.44, 0.24, 0.44, [0.22, 0.96, 1.0], 0, 0, MAT.CRYSTAL);
    for (const rx of [-0.65, 0.65]) {
      for (const rz of [-0.65, 0.65]) {
        m.addBox(drone.x + rx, drone.y + 0.14, drone.z + rz, 0.64, 0.06, 0.12, [0.95, 0.96, 1.0], drone.rotorSpin, 0, MAT.METAL);
      }
    }
    if (drone.beamTarget) {
      const tx = drone.beamTarget.x, ty = drone.beamTarget.y, tz = drone.beamTarget.z;
      const mx = (drone.x + tx) * 0.5, my = (drone.y + ty) * 0.5, mz = (drone.z + tz) * 0.5;
      const dx = tx - drone.x, dy = ty - drone.y, dz = tz - drone.z;
      const len = Math.hypot(dx, dy, dz);
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.asin(Math.max(-1, Math.min(1, dy / Math.max(0.01, len))));
      m.addBox(mx, my, mz, 0.16, 0.16, len, [1.0, 0.94, 0.34], yaw, pitch, MAT.GOLD);
    }
  }

  /**
   * Dedicated First-Person Held Tool + Flannel Arm rendered in camera view space
   * (bottom-right viewport, depth-cleared so it NEVER clips into trees or walls!)
   */
  _buildFirstPersonViewModel(world) {
    const m = this.vmMesh;
    m.reset();
    const p = world.player;
    const axe = getAxe(world.state);
    const t = world.time;

    const swayX = p.speed > 0.1 ? Math.cos(p.walkPhase * 0.6) * 0.035 : Math.sin(t * 1.8) * 0.008;
    const swayY = p.speed > 0.1 ? Math.abs(Math.sin(p.walkPhase * 0.6)) * 0.035 : Math.cos(t * 1.6) * 0.008;
    const swing = p.swinging ? Math.sin(p.swingProgress * Math.PI) : 0;

    // Anchor in camera view space (+X right, +Y up, -Z forward) — dramatic 3/4 profile so blades & bars shine!
    const bx = 0.54 + swayX - swing * 0.18;
    const by = -0.40 - swayY - swing * 0.14;
    const bz = -0.96 - swing * 0.18;
    const pitch = -0.10 - swing * 0.95;
    const yaw = 0.48 + swing * 0.25;

    // Helper placing a local part relative to hand anchor
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const place = (lx, ly, lz, sx, syz, sz, col, mat = MAT.PLAIN, extraPitch = 0) => {
      const y1 = ly * cp - lz * sp;
      const z1 = ly * sp + lz * cp;
      const x2 = lx * cy + z1 * sy;
      const z2 = -lx * sy + z1 * cy;
      m.addBox(bx + x2, by + y1, bz + z2, sx, syz, sz, col, yaw, pitch + extraPitch, mat, mat);
    };

    // Lumberjack Flannel Sleeve + Hand!
    place(0.06, -0.24, 0.34, 0.22, 0.22, 0.52, [0.90, 0.18, 0.18], MAT.FLANNEL);
    place(0.02, -0.10, 0.06, 0.16, 0.16, 0.18, [0.98, 0.82, 0.68], MAT.PLAIN);

    // Uniquely modeled 8 tool tiers!
    const style = axe.style;
    if (style === "hatchet") {
      // 1. Wood Hatchet: handle + leather wrap + beveled wooden/stone head
      place(0, 0.18, -0.04, 0.075, 0.68, 0.085, axe.handleColor, MAT.BARK);
      place(0, -0.04, -0.04, 0.09, 0.14, 0.10, [0.34, 0.20, 0.10], MAT.BARK);
      place(0, 0.44, -0.18, 0.08, 0.22, 0.34, axe.headColor, MAT.PLANKS);
      place(0, 0.44, -0.34, 0.04, 0.24, 0.08, [0.84, 0.72, 0.54], MAT.PLANKS);
    } else if (style === "iron_axe") {
      // 2. Iron Axe: curved hickory handle + riveted steel blade
      place(0, 0.20, -0.04, 0.075, 0.74, 0.09, axe.handleColor, MAT.BARK);
      place(0, -0.15, -0.04, 0.095, 0.07, 0.105, [0.68, 0.72, 0.76], MAT.METAL);
      place(0, 0.46, -0.20, 0.075, 0.28, 0.38, axe.headColor, MAT.METAL);
      place(0, 0.46, -0.38, 0.035, 0.30, 0.08, [0.96, 0.98, 1.0], MAT.METAL);
    } else if (style === "steel_axe") {
      // 3. Steel Lumber Axe: red comfort grip + wide polished steel blade
      place(0, 0.22, -0.04, 0.08, 0.80, 0.09, [0.58, 0.40, 0.24], MAT.BARK);
      place(0, -0.02, -0.04, 0.098, 0.26, 0.105, axe.handleColor, MAT.PLAIN);
      place(0, 0.50, -0.22, 0.08, 0.34, 0.44, axe.headColor, MAT.METAL);
      place(0, 0.50, -0.43, 0.035, 0.36, 0.08, [1.0, 1.0, 1.0], MAT.METAL);
    } else if (style === "double_axe") {
      // 4. Double-Bit Axe: symmetrical twin golden blades + brass collar!
      place(0, 0.22, -0.04, 0.08, 0.82, 0.09, axe.handleColor, MAT.BARK);
      place(0, 0.36, -0.04, 0.11, 0.10, 0.12, [1.0, 0.84, 0.20], MAT.GOLD);
      place(0, 0.52, -0.24, 0.075, 0.34, 0.36, axe.headColor, MAT.GOLD);
      place(0, 0.52, 0.16, 0.075, 0.34, 0.36, axe.headColor, MAT.GOLD);
    } else if (style === "chainsaw") {
      // 5. Gas Chainsaw: orange engine body, top handle, guide bar, spinning chain teeth!
      const vib = Math.sin(t * 55) * 0.008;
      place(vib, 0.06, -0.18, 0.26, 0.26, 0.46, axe.headColor, MAT.METAL);
      place(vib, 0.22, -0.12, 0.28, 0.06, 0.24, [0.18, 0.20, 0.24], MAT.METAL);
      place(vib, 0.06, -0.66, 0.06, 0.16, 0.68, [0.78, 0.82, 0.86], MAT.METAL);
      // Animated spinning chain teeth
      for (let i = 0; i < 4; i++) {
        const tz = -0.38 - ((i * 0.16 + (t * 2.2) % 0.16));
        place(vib, 0.15, tz, 0.08, 0.05, 0.07, [0.22, 0.24, 0.28], MAT.METAL);
      }
    } else if (style === "laser") {
      // 6. Laser Cutter: sleek housing, glowing cyan lens, pulsing beam!
      place(0, 0.06, -0.20, 0.20, 0.22, 0.50, axe.handleColor, MAT.METAL);
      place(0, 0.08, -0.48, 0.18, 0.18, 0.12, axe.headColor, MAT.CRYSTAL);
      const beamLen = p.swinging ? 1.25 : 0.42;
      place(0, 0.08, -0.52 - beamLen * 0.5, 0.07, 0.07, beamLen, [0.24, 0.98, 1.0], MAT.CRYSTAL);
    } else if (style === "harvester") {
      // 7. Plasma Harvester: twin violet/cyan prongs + arcing energy core!
      place(0, 0.08, -0.18, 0.22, 0.22, 0.46, axe.handleColor, MAT.METAL);
      place(-0.11, 0.08, -0.64, 0.06, 0.10, 0.60, [0.76, 0.36, 1.0], MAT.CRYSTAL);
      place(0.11, 0.08, -0.64, 0.06, 0.10, 0.60, [0.22, 0.96, 1.0], MAT.CRYSTAL);
      const pulse = 0.06 + Math.abs(Math.sin(t * 14)) * 0.05;
      place(0, 0.08, -0.78, 0.20, pulse, pulse, [0.85, 0.96, 1.0], MAT.CRYSTAL);
    } else {
      // 8. Cosmic Plasma Saw: starlit dark-purple core, neon gold/magenta blade, orbiting plasma sparks!
      place(0, 0.08, -0.20, 0.24, 0.26, 0.50, axe.handleColor, MAT.METAL);
      place(0, 0.08, -0.68, 0.07, 0.22, 0.72, [1.0, 0.34, 0.86], MAT.CRYSTAL);
      place(0, 0.08, -0.68, 0.10, 0.08, 0.76, [1.0, 0.88, 0.22], MAT.GOLD);
      const ox = Math.cos(t * 9) * 0.18;
      const oy = Math.sin(t * 9) * 0.18;
      place(ox, 0.08 + oy, -0.72, 0.07, 0.07, 0.07, [1.0, 0.92, 0.34], MAT.GOLD);
      place(-ox, 0.08 - oy, -0.55, 0.07, 0.07, 0.07, [0.30, 0.96, 1.0], MAT.CRYSTAL);
    }
  }

  _drawMeshBatch(batch, vbo, vpMatrix, camPos, useFog) {
    const gl = this.gl;
    if (batch.vertCount === 0) return;

    gl.useProgram(this.mainProg);
    gl.uniformMatrix4fv(this.mainLoc.uVP, false, vpMatrix);
    gl.uniform3fv(this.mainLoc.uCamPos, camPos);
    gl.uniform1f(this.mainLoc.uUseFog, useFog ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.mainLoc.uAtlas, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const sub = batch.data.subarray(0, batch.vertCount * 11);
    gl.bufferData(gl.ARRAY_BUFFER, sub, gl.DYNAMIC_DRAW);

    const stride = 11 * 4;
    gl.enableVertexAttribArray(this.mainLoc.aPos);
    gl.vertexAttribPointer(this.mainLoc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.mainLoc.aNorm);
    gl.vertexAttribPointer(this.mainLoc.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(this.mainLoc.aCol);
    gl.vertexAttribPointer(this.mainLoc.aCol, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(this.mainLoc.aUv);
    gl.vertexAttribPointer(this.mainLoc.aUv, 2, gl.FLOAT, false, stride, 36);
    gl.drawArrays(gl.TRIANGLES, 0, batch.vertCount);
  }

  render(world, started = false) {
    const gl = this.gl;
    world.state._startedFlag = started;
    this._buildWorldGeometry(world);

    gl.clearColor(0.55, 0.84, 1.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky Gradient + Sun Halo
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.enableVertexAttribArray(this.skyLoc.aPos);
    gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Main Textured 3D World
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);
    this._drawMeshBatch(this.mesh, this.mainVbo, this.vpMatrix, this.camEye, true);

    // 3. Soft Ground Contact Shadows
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

    // 4. First-Person Held Tool + Flannel Arm (dedicated depth-cleared pass — never clips!)
    if (started && this.cameraMode === "first") {
      this._buildFirstPersonViewModel(world);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      this._drawMeshBatch(this.vmMesh, this.vmVbo, this.vmProj, [0, 0, 0], false);
    }

    const err = gl.getError();
    if (err !== gl.NO_ERROR) this.glErrors++;
  }
}
