// Timber Billionaire v2 — Procedural 512x512 WebGL1 Texture Atlas (16 Tactile Materials)

export const MAT = {
  PLAIN: 0,
  GRASS: 1,
  BARK: 2,
  BIRCH_BARK: 3,
  WOOD_RINGS: 4,
  LEAVES: 5,
  PLANKS: 6,
  SHINGLES: 7,
  STONE_PATH: 8,
  BRICK: 9,
  METAL: 10,
  CRYSTAL: 11,
  GOLD: 12,
  FLANNEL: 13,
  WATER: 14,
  MARBLE: 15
};

const ATLAS_SIZE = 512;
const TILE = 128;
const GRID = 4;

export function getTileUV(matId) {
  const id = (matId | 0) & 15;
  const col = id % GRID;
  const row = Math.floor(id / GRID);
  const pad = 2.5 / ATLAS_SIZE; // prevent mipmap seam bleeding
  const u0 = col / GRID + pad;
  const v0 = row / GRID + pad;
  const u1 = (col + 1) / GRID - pad;
  const v1 = (row + 1) / GRID - pad;
  return [u0, v0, u1, v1];
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createProceduralAtlasTexture(gl) {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext("2d");

  const drawTile = (id, fn) => {
    const ox = (id % GRID) * TILE;
    const oy = Math.floor(id / GRID) * TILE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, TILE, TILE);
    ctx.clip();
    ctx.translate(ox, oy);
    fn(ctx, seeded(1000 + id * 7919));
    ctx.restore();
  };

  // 0: PLAIN — subtle tactile matte noise
  drawTile(MAT.PLAIN, (c, rng) => {
    c.fillStyle = "#f4f4f4";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 260; i++) {
      const v = 228 + Math.floor(rng() * 26);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(rng() * TILE, rng() * TILE, 4, 4);
    }
  });

  // 1: GRASS — lush grass blades & sunlit speckles (tinted by vertex color)
  drawTile(MAT.GRASS, (c, rng) => {
    c.fillStyle = "#dcdcdc";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 360; i++) {
      const v = 195 + Math.floor(rng() * 60);
      c.fillStyle = `rgb(${v},${Math.min(255, v + 8)},${v})`;
      const x = rng() * TILE;
      const y = rng() * TILE;
      c.fillRect(x, y, 2 + rng() * 3, 5 + rng() * 7);
    }
  });

  // 2: BARK — vertical dark & light wood bark grooves
  drawTile(MAT.BARK, (c, rng) => {
    c.fillStyle = "#d4d4d4";
    c.fillRect(0, 0, TILE, TILE);
    for (let x = 0; x < TILE; x += 6) {
      const shade = 155 + Math.floor(rng() * 85);
      c.fillStyle = `rgb(${shade},${shade},${shade})`;
      c.fillRect(x, 0, 4 + rng() * 3, TILE);
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = rng() < 0.5 ? "rgba(60,40,20,0.28)" : "rgba(255,255,255,0.16)";
      c.fillRect(rng() * TILE, rng() * TILE, 3, 14 + rng() * 24);
    }
  });

  // 3: BIRCH_BARK — crisp white bark with dark horizontal lenticels
  drawTile(MAT.BIRCH_BARK, (c, rng) => {
    c.fillStyle = "#f7f6f2";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 42; i++) {
      c.fillStyle = i % 3 === 0 ? "#2e3136" : "#6c6f75";
      c.fillRect(rng() * (TILE - 16), rng() * TILE, 10 + rng() * 22, 2 + rng() * 3);
    }
  });

  // 4: WOOD_RINGS — concentric tree stump growth rings!
  drawTile(MAT.WOOD_RINGS, (c, rng) => {
    c.fillStyle = "#e8cfa2";
    c.fillRect(0, 0, TILE, TILE);
    const cx = TILE / 2, cy = TILE / 2;
    for (let r = 58; r >= 6; r -= 7) {
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.strokeStyle = r % 14 === 0 ? "#8a5a2b" : "#b88246";
      c.lineWidth = 2.6;
      c.stroke();
    }
    // Outer bark rim
    c.beginPath();
    c.arc(cx, cy, 60, 0, Math.PI * 2);
    c.strokeStyle = "#5c3a1e";
    c.lineWidth = 7;
    c.stroke();
    // Subtle radial wood crack
    c.strokeStyle = "rgba(80,45,18,0.45)";
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = rng() * Math.PI * 2;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      c.stroke();
    }
  });

  // 5: LEAVES — dappled leafy foliage cluster texture
  drawTile(MAT.LEAVES, (c, rng) => {
    c.fillStyle = "#d8d8d8";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 240; i++) {
      const v = 180 + Math.floor(rng() * 75);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.beginPath();
      c.arc(rng() * TILE, rng() * TILE, 4 + rng() * 7, 0, Math.PI * 2);
      c.fill();
    }
  });

  // 6: PLANKS — sawmill horizontal timber planks with seams & nail dots
  drawTile(MAT.PLANKS, (c, rng) => {
    c.fillStyle = "#e2e2e2";
    c.fillRect(0, 0, TILE, TILE);
    const rows = 4;
    const h = TILE / rows;
    for (let r = 0; r < rows; r++) {
      const v = 210 + Math.floor(rng() * 35);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(0, r * h, TILE, h - 2);
      c.fillStyle = "#8a8a8a";
      c.fillRect(0, (r + 1) * h - 2, TILE, 2);
      // Nail heads
      c.fillStyle = "#555";
      c.fillRect(8, r * h + h * 0.5 - 2, 4, 4);
      c.fillRect(TILE - 12, r * h + h * 0.5 - 2, 4, 4);
    }
  });

  // 7: SHINGLES — overlapping roof shingles
  drawTile(MAT.SHINGLES, (c, rng) => {
    c.fillStyle = "#d6d6d6";
    c.fillRect(0, 0, TILE, TILE);
    const rows = 6;
    const cols = 4;
    const rh = TILE / rows;
    const cw = TILE / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const v = 195 + Math.floor(rng() * 55);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(col * cw + shift + 1, r * rh + 1, cw - 2, rh - 3);
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.fillRect(col * cw + shift, (r + 1) * rh - 2, cw, 2);
      }
    }
  });

  // 8: STONE_PATH — warm trail pebbles & cobblestones
  drawTile(MAT.STONE_PATH, (c, rng) => {
    c.fillStyle = "#d6d0c4";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 65; i++) {
      const v = 185 + Math.floor(rng() * 65);
      c.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      c.beginPath();
      c.ellipse(rng() * TILE, rng() * TILE, 5 + rng() * 9, 4 + rng() * 6, rng() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
  });

  // 9: BRICK — sawmill chimney red bricks & mortar
  drawTile(MAT.BRICK, (c, rng) => {
    c.fillStyle = "#c8c2b8";
    c.fillRect(0, 0, TILE, TILE);
    const rows = 6;
    const rh = TILE / rows;
    const bw = 42;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let x = -bw; x < TILE + bw; x += bw) {
        const v = 190 + Math.floor(rng() * 55);
        c.fillStyle = `rgb(${v},${v - 10},${v - 10})`;
        c.fillRect(x + shift + 2, r * rh + 2, bw - 4, rh - 4);
      }
    }
  });

  // 10: METAL — brushed metal streaks & bevel rivets
  drawTile(MAT.METAL, (c, rng) => {
    const grad = c.createLinearGradient(0, 0, TILE, TILE);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.5, "#cccccc");
    grad.addColorStop(1, "#f2f2f2");
    c.fillStyle = grad;
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 80; i++) {
      c.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.08)";
      c.fillRect(0, rng() * TILE, TILE, 2);
    }
  });

  // 11: CRYSTAL — glowing geometric facets
  drawTile(MAT.CRYSTAL, (c, rng) => {
    c.fillStyle = "#d4ffff";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 28; i++) {
      const v = 190 + Math.floor(rng() * 65);
      c.fillStyle = `rgba(${v},255,255,0.55)`;
      c.beginPath();
      const x = rng() * TILE, y = rng() * TILE;
      c.moveTo(x, y);
      c.lineTo(x + 24, y - 18);
      c.lineTo(x + 36, y + 20);
      c.closePath();
      c.fill();
    }
  });

  // 12: GOLD — glittering golden diamond flecks
  drawTile(MAT.GOLD, (c, rng) => {
    const grad = c.createLinearGradient(0, 0, TILE, TILE);
    grad.addColorStop(0, "#fff8d0");
    grad.addColorStop(0.5, "#e8d27c");
    grad.addColorStop(1, "#fffbeb");
    c.fillStyle = grad;
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 75; i++) {
      c.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.65)" : "rgba(180,130,20,0.25)";
      const s = 3 + rng() * 5;
      c.fillRect(rng() * TILE, rng() * TILE, s, s);
    }
  });

  // 13: FLANNEL — classic lumberjack plaid!
  drawTile(MAT.FLANNEL, (c) => {
    c.fillStyle = "#f2f2f2";
    c.fillRect(0, 0, TILE, TILE);
    c.fillStyle = "rgba(40,18,18,0.42)";
    for (let i = 0; i < TILE; i += 32) {
      c.fillRect(i, 0, 12, TILE);
      c.fillRect(0, i, TILE, 12);
    }
    c.fillStyle = "rgba(255,255,255,0.22)";
    for (let i = 16; i < TILE; i += 32) {
      c.fillRect(i, 0, 4, TILE);
      c.fillRect(0, i, TILE, 4);
    }
  });

  // 14: WATER — shimmering blue water ripples
  drawTile(MAT.WATER, (c, rng) => {
    c.fillStyle = "#bfeaff";
    c.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 48; i++) {
      c.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.45)" : "rgba(30,110,190,0.25)";
      c.fillRect(rng() * TILE, rng() * TILE, 16 + rng() * 24, 3);
    }
  });

  // 15: MARBLE — white-and-gold veined marble for Golden Forest
  drawTile(MAT.MARBLE, (c, rng) => {
    c.fillStyle = "#faf6ea";
    c.fillRect(0, 0, TILE, TILE);
    c.strokeStyle = "rgba(218,175,55,0.38)";
    c.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      c.beginPath();
      c.moveTo(rng() * TILE, 0);
      c.bezierCurveTo(rng() * TILE, 40, rng() * TILE, 88, rng() * TILE, TILE);
      c.stroke();
    }
  });

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
