// Timber Billionaire v2 — Rich 3D World Simulation (First-Person Jump, Aiming, Landmarks, Ambient Particles)

import {
  DRONE_TIERS,
  GOLDEN_TREE_CHANCE,
  SAWMILL_POS,
  SELL_PAD_POS,
  UPGRADE_PAD_POS,
  ZONES
} from "./data.js";
import {
  addLogToBag,
  awardCash,
  getAxe,
  getBagCapacity,
  getMoveSpeed,
  getPassiveIncomePerSec,
  sellAllLogs
} from "./economy.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CREEK_BOUNDS = { minX: -16.5, maxX: -10.5, minZ: 5.0, maxZ: 21.0, bridgeZ: 12.0 };

function isOnRoadOrHub(x, z) {
  // Sawmill & hub plaza
  if (Math.abs(x) < 11.5 && z > -13 && z < 4.5) return true;
  // Main north-south avenue (Pine -> Crystal -> Golden)
  if (Math.abs(x) < 3.6 && z > -4 && z < 90) return true;
  // Main east-west road (Birch <-> Pine <-> Maple)
  if (Math.abs(z - 12) < 3.4 && x > -55 && x < 55) return true;
  // Sparkling forest creek & pond
  if (x > CREEK_BOUNDS.minX - 1.2 && x < CREEK_BOUNDS.maxX + 1.2 && z > CREEK_BOUNDS.minZ - 1.2 && z < CREEK_BOUNDS.maxZ + 1.2) {
    return true;
  }
  return false;
}

export class GameWorld {
  constructor(state, onEvent = () => {}) {
    this.state = state;
    this.onEvent = onEvent;
    this.time = 0;
    this.rng = mulberry32(20261225);

    this.player = {
      x: state.playerPos?.x ?? 0,
      y: 0,
      vy: 0,
      onGround: true,
      z: state.playerPos?.z ?? 4.5,
      yaw: 0,
      speed: 0,
      walkPhase: 0,
      swingProgress: 0,
      swinging: false,
      chopCooldown: 0,
      chopPunch: 0, // subtle 1st-person camera impact punch
      targetTreeId: null,
      aimedTreeId: null,
      moveTarget: null,
      dustTimer: 0,
      onSellPad: false,
      onUpgradePad: false,
      nearGateZoneId: null
    };

    this.trees = [];
    this.droppedLogs = [];
    this.flyingLogs = [];
    this.particles = [];
    this.smokePuffs = [];
    this.helpers = [];
    this.clouds = [];
    this.props = [];

    this.truck = {
      angle: 0,
      x: -14,
      z: 0,
      yaw: 0,
      wheelSpin: 0,
      depositFlash: 0
    };

    this.drone = {
      x: 2,
      y: 4.2,
      z: 4,
      rotorSpin: 0,
      beamTarget: null,
      zapTimer: 0
    };

    this.sellBurstCooldown = 0;
    this.passiveAccum = 0;
    this.sawSpin = 0;
    this.conveyorOffset = 0;
    this.smokeTimer = 0;
    this.ambientTimer = 0;

    this._initTrees();
    this._initProps();
    this._initClouds();
    this.syncHelpers();
  }

  _initTrees() {
    this.trees = [];
    let nextId = 1;
    for (const zone of ZONES) {
      let placed = 0;
      let attempts = 0;
      const minSpacing = zone.id === 3 || zone.id === 4 ? 5.2 : 4.4;
      while (placed < zone.treeCount && attempts < 1000) {
        attempts++;
        const x = zone.bounds.minX + 1.8 + this.rng() * (zone.bounds.maxX - zone.bounds.minX - 3.6);
        const z = zone.bounds.minZ + 1.8 + this.rng() * (zone.bounds.maxZ - zone.bounds.minZ - 3.6);
        if (isOnRoadOrHub(x, z)) continue;
        let tooClose = false;
        for (let i = 0; i < this.trees.length; i++) {
          const t = this.trees[i];
          const dx = t.x - x;
          const dz = t.z - z;
          if (dx * dx + dz * dz < minSpacing * minSpacing) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        const golden = (zone.id === 0 && placed === 2) || this.rng() < GOLDEN_TREE_CHANCE;
        this.trees.push({
          id: nextId++,
          zoneId: zone.id,
          x,
          z,
          scale: 0.88 + this.rng() * 0.30,
          variant: Math.floor(this.rng() * 3),
          branchRot: this.rng() * Math.PI * 2,
          hp: zone.treeHp,
          maxHp: zone.treeHp,
          golden,
          state: "alive", // "alive" | "falling" | "stump"
          shake: 0,
          fallProgress: 0,
          fallAngle: this.rng() * Math.PI * 2,
          regrowTimer: 0,
          growScale: 1,
          sparkleTimer: this.rng() * 1.2
        });
        placed++;
      }
    }
  }

  _initProps() {
    this.props = [];

    // 1. Glowing Lantern Posts along Sawmill plaza & main north-south avenue
    const lanternCoords = [
      [-6.5, -1.5], [10.2, -1.5],
      [-3.4, 6.5], [3.4, 6.5],
      [-3.4, 18.5], [3.4, 18.5],
      [-3.4, 34.0], [3.4, 34.0],
      [-3.4, 64.0], [3.4, 64.0]
    ];
    for (const [x, z] of lanternCoords) {
      this.props.push({ type: "lantern", x, z, scale: 1.0, rot: 0, tier: "always" });
    }

    // 2. Wooden Trail Signposts at crossroads
    this.props.push({ type: "signpost", x: 3.6, z: 9.2, scale: 1.0, rot: 0.35, tier: "always" });
    this.props.push({ type: "signpost", x: -3.6, z: 14.8, scale: 1.0, rot: -0.45, tier: "always" });

    // 3. Glowing Crystals in Crystal Redwood Valley (zone 3)
    for (let i = 0; i < 18; i++) {
      const x = -22 + this.rng() * 44;
      const z = 31 + this.rng() * 24;
      if (Math.abs(x) < 4) continue;
      this.props.push({ type: "crystal", x, z, scale: 0.75 + this.rng() * 0.85, rot: this.rng() * Math.PI, tier: "always" });
    }

    // 4. Golden Marble Pillars in Golden Billionaire Forest (zone 4)
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 63 + Math.floor(i / 2) * 7;
      this.props.push({ type: "pillar", x: side * 5.2, z, scale: 1.0, rot: 0, tier: "always" });
    }

    // 5. Fallen Mossy Logs
    const logSpots = [
      [8.5, 6.2, 0.4], [-6.8, 17.8, -0.7], [15.5, 19.2, 1.1],
      [33.5, 6.0, 0.5], [-34.0, 18.5, -0.3]
    ];
    for (const [x, z, rot] of logSpots) {
      this.props.push({ type: "fallen_log", x, z, scale: 1.0, rot, tier: "balanced" });
    }

    // 6. Mossy Boulders, Red/White Spotted Mushrooms, Wildflowers & Grass Tufts
    for (let i = 0; i < 85; i++) {
      const x = -50 + this.rng() * 100;
      const z = -2 + this.rng() * 86;
      if (isOnRoadOrHub(x, z)) continue;
      if (z > 28 && Math.abs(x) > 24) continue;
      if (Math.abs(x) > 24 && (z < -2 || z > 25)) continue;

      const r = this.rng();
      let type = "grass";
      let tier = "high";
      if (r < 0.16) {
        type = "rock";
        tier = "balanced";
      } else if (r < 0.34) {
        type = "mushroom";
        tier = "balanced";
      } else if (r < 0.62) {
        type = "flower";
        tier = "balanced";
      }
      this.props.push({
        type,
        x,
        z,
        scale: 0.72 + this.rng() * 0.65,
        rot: this.rng() * Math.PI * 2,
        colorIdx: i % 4,
        tier
      });
    }
  }

  _initClouds() {
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      this.clouds.push({
        x: -75 + this.rng() * 150,
        y: 28 + this.rng() * 11,
        z: -25 + this.rng() * 130,
        scale: 3.0 + this.rng() * 2.8,
        speed: 0.65 + this.rng() * 0.85
      });
    }
  }

  syncHelpers() {
    const targetCount = this.state.helperCount || 0;
    const shirtColors = [
      [0.18, 0.56, 0.88],
      [0.24, 0.74, 0.34],
      [0.92, 0.52, 0.14],
      [0.68, 0.32, 0.86],
      [0.92, 0.24, 0.44],
      [0.96, 0.78, 0.14]
    ];
    while (this.helpers.length < targetCount) {
      const idx = this.helpers.length;
      this.helpers.push({
        id: idx,
        x: -5 + (idx % 3) * 5,
        z: 1.5 + Math.floor(idx / 3) * 2.5,
        yaw: 0,
        walkPhase: idx * 1.1,
        state: "seek",
        targetTreeId: null,
        chopTimer: 0,
        swingProgress: 0,
        carrying: 0,
        shirtColor: shirtColors[idx % shirtColors.length]
      });
    }
    if (this.helpers.length > targetCount) {
      this.helpers.length = targetCount;
    }
  }

  setMoveTarget(x, z, treeId = null) {
    this.player.moveTarget = { x, z };
    this.player.targetTreeId = treeId;
  }

  teleportToZone(zoneId) {
    if (!this.state.unlockedZones[zoneId]) return false;
    const zone = ZONES[zoneId];
    if (!zone) return false;
    this.player.x = zone.spawnPoint.x;
    this.player.z = zone.spawnPoint.z;
    this.player.y = 0;
    this.player.vy = 0;
    this.player.onGround = true;
    this.player.moveTarget = null;
    this.player.targetTreeId = null;
    this.state.playerPos = { x: this.player.x, z: this.player.z };
    this._spawnParticles(this.player.x, 1.0, this.player.z, [1, 0.9, 0.3], 12, 3.5);
    return true;
  }

  findTreeAtPoint(x, z, maxRadius = 2.6) {
    let best = null;
    let bestD2 = maxRadius * maxRadius;
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      if (t.state !== "alive" || !this.state.unlockedZones[t.zoneId]) continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = t;
      }
    }
    return best;
  }

  /**
   * Find the unlocked living tree aimed at by a first-person ray (eye + forward * t) within maxDist.
   */
  findAimedTree(eye, forward, maxDist = 6.2) {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      if (t.state !== "alive" || !this.state.unlockedZones[t.zoneId]) continue;
      // Check horizontal ray proximity to trunk/canopy cylinder centered at (t.x, 1.8, t.z)
      const vx = t.x - eye[0];
      const vy = 1.6 * t.scale - eye[1];
      const vz = t.z - eye[2];
      const proj = vx * forward[0] + vy * forward[1] + vz * forward[2];
      if (proj < 0.4 || proj > maxDist) continue;
      const px = eye[0] + forward[0] * proj - t.x;
      const py = eye[1] + forward[1] * proj - 1.6 * t.scale;
      const pz = eye[2] + forward[2] * proj - t.z;
      const horizDist = Math.hypot(px, pz);
      if (horizDist <= 1.25 * t.scale && Math.abs(py) <= 2.4 * t.scale) {
        const score = proj + horizDist * 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }
    }
    return best;
  }

  _clampPlayerToUnlocked(nx, nz) {
    let x = Math.max(-55, Math.min(55, nx));
    let z = Math.max(-9.5, Math.min(89, nz));

    // Keep outside Sawmill building solid core
    if (Math.abs(x - SAWMILL_POS.x) < 4.6 && z < -4.2 && z > -10.5) {
      z = -4.2;
    }

    // Locked zone barriers
    if (!this.state.unlockedZones[1] && x > 22.8) x = 22.8;
    if (!this.state.unlockedZones[2] && x < -22.8) x = -22.8;
    if (!this.state.unlockedZones[3] && z > 26.8) z = 26.8;
    if (!this.state.unlockedZones[4] && z > 56.8) z = 56.8;

    if (z > 27.5) {
      x = Math.max(-25.5, Math.min(25.5, x));
    }
    if (Math.abs(x) > 24.5) {
      z = Math.max(-4.5, Math.min(26.5, z));
    }
    return { x, z };
  }

  _spawnParticles(x, y, z, color, count, speed = 4.0) {
    const quality = this.state.settings?.quality || "balanced";
    const maxP = quality === "lite" ? 80 : quality === "high" ? 280 : 170;
    const scaleCount = quality === "lite" ? Math.max(2, Math.ceil(count * 0.5)) : count;
    for (let i = 0; i < scaleCount; i++) {
      if (this.particles.length >= maxP) this.particles.shift();
      const ang = this.rng() * Math.PI * 2;
      const spd = (0.35 + this.rng() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: 1.8 + this.rng() * speed * 0.9,
        vz: Math.sin(ang) * spd,
        color,
        size: 0.12 + this.rng() * 0.14,
        life: 0.45 + this.rng() * 0.45,
        maxLife: 0.9
      });
    }
  }

  damageTree(tree, damage, source = "player") {
    if (!tree || tree.state !== "alive") return false;
    tree.hp -= damage;
    tree.shake = 0.25;
    const zone = ZONES[tree.zoneId];
    const chipColor = tree.golden ? [1.0, 0.86, 0.22] : zone.logColor;
    this._spawnParticles(tree.x, 1.5, tree.z, chipColor, source === "player" ? 9 : 3, 4.5);

    // Extra glowing sparks for Chainsaw / Laser / Plasma tools!
    if (source === "player" && this.state.axeLevel >= 4) {
      const axe = getAxe(this.state);
      this._spawnParticles(tree.x, 1.6, tree.z, axe.headColor, 5, 5.4);
    }

    if (source === "player") {
      this.player.chopPunch = 1.0;
      this.onEvent("chop", { tree, damage });
    }

    if (tree.hp <= 0) {
      tree.hp = 0;
      tree.state = "falling";
      tree.fallProgress = 0;
      tree.fallAngle = Math.atan2(tree.z - this.player.z, tree.x - this.player.x);
      this.state.stats.treesChopped += 1;
      if (tree.golden) this.state.stats.goldenTreesChopped += 1;

      const count = zone.logsPerTree;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + this.rng() * 0.6;
        this.droppedLogs.push({
          x: tree.x,
          y: 1.2,
          z: tree.z,
          vx: Math.cos(ang) * (2.2 + this.rng() * 1.4),
          vy: 3.4 + this.rng() * 1.8,
          vz: Math.sin(ang) * (2.2 + this.rng() * 1.4),
          rot: this.rng() * Math.PI,
          zoneId: tree.zoneId,
          golden: tree.golden,
          age: 0
        });
      }
      // Sawdust & leaf burst
      this._spawnParticles(tree.x, 0.6, tree.z, [0.92, 0.80, 0.56], 8, 3.2);
      this._spawnParticles(tree.x, 2.2, tree.z, tree.golden ? [1, 0.9, 0.2] : zone.leafColors[0], 10, 4.8);
      this.onEvent("treeFall", { tree, golden: tree.golden, count });
      return true;
    }
    return false;
  }

  triggerSell() {
    if (!this.state.bag.length) return { soldCount: 0, earned: 0, newlyBillion: false };
    const bagSnapshot = this.state.bag.slice(0, Math.min(18, this.state.bag.length));
    const res = sellAllLogs(this.state);
    if (res.soldCount > 0) {
      for (let i = 0; i < bagSnapshot.length; i++) {
        const item = bagSnapshot[i];
        this.flyingLogs.push({
          startX: this.player.x,
          startY: 1.8 + (i % 6) * 0.22,
          startZ: this.player.z,
          endX: SAWMILL_POS.x + (i % 3 - 1) * 0.4,
          endY: 1.3,
          endZ: SAWMILL_POS.z + 2.2,
          t: -i * 0.035,
          duration: 0.42,
          zoneId: item.zoneId,
          golden: item.golden
        });
      }
      // Buzzsaw sparks + golden coin particles!
      this._spawnParticles(SAWMILL_POS.x, 1.5, SAWMILL_POS.z + 1.6, [1.0, 0.92, 0.36], 14, 5.5);
      this._spawnParticles(SELL_PAD_POS.x, 1.3, SELL_PAD_POS.z, [1.0, 0.86, 0.18], 14, 4.8);
      this.onEvent("sell", { ...res, x: this.player.x, y: 2.5, z: this.player.z });
      if (res.newlyBillion) {
        this.onEvent("billion", {});
      }
    }
    return res;
  }

  step(dt, input = {}) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += clampedDt;
    this.state.stats.playTimeSec += clampedDt;
    this.sawSpin += clampedDt * (6.0 + this.state.millLevel * 1.4);
    this.conveyorOffset = (this.conveyorOffset + clampedDt * (1.8 + this.state.millLevel * 0.35)) % 1.0;

    // Decay 1st-person chop punch
    if (this.player.chopPunch > 0) {
      this.player.chopPunch = Math.max(0, this.player.chopPunch - clampedDt * 6.5);
    }

    // 1. Player horizontal movement
    const moveSpeed = getMoveSpeed(this.state);
    let ix = Number(input.moveX) || 0;
    let iz = Number(input.moveZ) || 0;
    const mag = Math.hypot(ix, iz);

    if (mag > 0.08) {
      this.player.moveTarget = null;
      this.player.targetTreeId = null;
      ix /= Math.max(1, mag);
      iz /= Math.max(1, mag);
    } else if (this.player.moveTarget) {
      const dx = this.player.moveTarget.x - this.player.x;
      const dz = this.player.moveTarget.z - this.player.z;
      const d = Math.hypot(dx, dz);
      const stopDist = this.player.targetTreeId ? 2.1 : 0.45;
      if (d > stopDist) {
        ix = dx / d;
        iz = dz / d;
      } else {
        this.player.moveTarget = null;
      }
    }

    const moving = Math.hypot(ix, iz) > 0.05;
    if (moving) {
      const next = this._clampPlayerToUnlocked(
        this.player.x + ix * moveSpeed * clampedDt,
        this.player.z + iz * moveSpeed * clampedDt
      );
      this.player.x = next.x;
      this.player.z = next.z;
      if (!input.firstPerson) {
        this.player.yaw = Math.atan2(ix, iz);
      }
      this.player.walkPhase += clampedDt * moveSpeed * 1.25;
      this.player.speed = moveSpeed;

      this.player.dustTimer -= clampedDt;
      if (this.player.dustTimer <= 0 && this.player.onGround && (this.state.bootsLevel > 0 || this.rng() < 0.35)) {
        this.player.dustTimer = 0.24;
        this._spawnParticles(this.player.x, 0.15, this.player.z, [0.92, 0.90, 0.80], 2, 1.5);
      }
    } else {
      this.player.speed = 0;
    }

    // 1b. Vertical jump physics (Space to jump!)
    if (input.jump && this.player.onGround) {
      this.player.vy = 8.8;
      this.player.onGround = false;
    }
    if (!this.player.onGround || this.player.y > 0) {
      this.player.vy -= 24 * clampedDt;
      this.player.y += this.player.vy * clampedDt;
      if (this.player.y <= 0) {
        this.player.y = 0;
        this.player.vy = 0;
        this.player.onGround = true;
      }
    }

    this.state.playerPos = { x: this.player.x, z: this.player.z };

    // 2. Check pads & locked gates
    const distSell = Math.hypot(this.player.x - SELL_PAD_POS.x, this.player.z - SELL_PAD_POS.z);
    this.player.onSellPad = distSell <= SELL_PAD_POS.radius;
    const distUpg = Math.hypot(this.player.x - UPGRADE_PAD_POS.x, this.player.z - UPGRADE_PAD_POS.z);
    const wasOnUpg = this.player.onUpgradePad;
    this.player.onUpgradePad = distUpg <= UPGRADE_PAD_POS.radius;
    if (this.player.onUpgradePad && !wasOnUpg) {
      this.onEvent("enterUpgradePad", {});
    }

    this.sellBurstCooldown = Math.max(0, this.sellBurstCooldown - clampedDt);
    if (this.player.onSellPad && this.state.bag.length > 0 && this.sellBurstCooldown <= 0) {
      this.triggerSell();
      this.sellBurstCooldown = 0.35;
    }

    this.player.nearGateZoneId = null;
    for (let i = 1; i < ZONES.length; i++) {
      if (this.state.unlockedZones[i]) continue;
      const g = ZONES[i].gate;
      if (g && Math.hypot(this.player.x - g.x, this.player.z - g.z) < 5.5) {
        this.player.nearGateZoneId = i;
        break;
      }
    }

    // 3. Auto-chop & manual chop (prioritizes aimedTreeId in 1st-person!)
    this.player.chopCooldown = Math.max(0, this.player.chopCooldown - clampedDt);
    const axe = getAxe(this.state);
    if (this.player.swinging) {
      this.player.swingProgress += clampedDt / axe.swingTime;
      if (this.player.swingProgress >= 1) {
        this.player.swinging = false;
        this.player.swingProgress = 0;
      }
    }

    const manualChop = Boolean(input.chop);
    const wantChop = manualChop || this.state.settings.autoChop !== false;
    if (wantChop && this.player.chopCooldown <= 0) {
      let target = null;
      if (input.aimedTreeId) {
        const t = this.trees.find((tr) => tr.id === input.aimedTreeId);
        if (t && t.state === "alive" && Math.hypot(t.x - this.player.x, t.z - this.player.z) < 6.2) {
          target = t;
        }
      }
      if (!target && this.player.targetTreeId) {
        const t = this.trees.find((tr) => tr.id === this.player.targetTreeId);
        if (t && t.state === "alive" && Math.hypot(t.x - this.player.x, t.z - this.player.z) < 3.8) {
          target = t;
        }
      }
      if (!target) {
        let bestD2 = 3.8 * 3.8;
        for (let i = 0; i < this.trees.length; i++) {
          const t = this.trees[i];
          if (t.state !== "alive" || !this.state.unlockedZones[t.zoneId]) continue;
          const dx = t.x - this.player.x;
          const dz = t.z - this.player.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            target = t;
          }
        }
      }
      if (target) {
        if (!input.firstPerson) {
          this.player.yaw = Math.atan2(target.x - this.player.x, target.z - this.player.z);
        }
        this.player.swinging = true;
        this.player.swingProgress = 0;
        this.player.chopCooldown = axe.swingTime;
        this.damageTree(target, axe.damage, "player");
      } else if (manualChop) {
        // Air swing animation on manual click in 1st-person!
        this.player.swinging = true;
        this.player.swingProgress = 0;
        this.player.chopCooldown = axe.swingTime;
      }
    }

    // 4. Update trees
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      if (t.shake > 0) t.shake = Math.max(0, t.shake - clampedDt);
      if (t.state === "alive") {
        if (t.growScale < 1) {
          t.growScale = Math.min(1, t.growScale + clampedDt * 2.2);
        }
        if (t.golden && this.state.unlockedZones[t.zoneId]) {
          t.sparkleTimer -= clampedDt;
          if (t.sparkleTimer <= 0) {
            t.sparkleTimer = 0.7 + this.rng() * 0.6;
            this._spawnParticles(t.x + (this.rng() - 0.5) * 1.6, 2.2 + this.rng() * 1.6, t.z + (this.rng() - 0.5) * 1.6, [1.0, 0.92, 0.28], 1, 1.4);
          }
        }
      } else if (t.state === "falling") {
        t.fallProgress += clampedDt / 0.55;
        if (t.fallProgress >= 1) {
          t.state = "stump";
          t.regrowTimer = ZONES[t.zoneId].regrowTime;
        }
      } else if (t.state === "stump") {
        t.regrowTimer -= clampedDt;
        if (t.regrowTimer <= 0) {
          const zDef = ZONES[t.zoneId];
          t.state = "alive";
          t.hp = zDef.treeHp;
          t.maxHp = zDef.treeHp;
          t.growScale = 0.08;
          t.golden = this.rng() < GOLDEN_TREE_CHANCE;
        }
      }
    }

    // 5. Dropped 3D logs
    const bagCap = getBagCapacity(this.state);
    const hasSpace = this.state.bag.length < bagCap || (this.state.autoSellerOwned && this.state.autoSellerEnabled);
    for (let i = this.droppedLogs.length - 1; i >= 0; i--) {
      const log = this.droppedLogs[i];
      log.age += clampedDt;
      log.rot += clampedDt * 2.4;
      log.vy -= 14 * clampedDt;
      log.x += log.vx * clampedDt;
      log.y += log.vy * clampedDt;
      log.z += log.vz * clampedDt;
      if (log.y < 0.3) {
        log.y = 0.3;
        log.vy = Math.abs(log.vy) * 0.32;
        log.vx *= 0.7;
        log.vz *= 0.7;
      }

      const dx = this.player.x - log.x;
      const dz = this.player.z - log.z;
      const d = Math.hypot(dx, dz);
      if (hasSpace && log.age > 0.16 && d < 7.8) {
        const pull = 14 + (7.8 - d) * 2.2;
        log.x += (dx / Math.max(0.1, d)) * pull * clampedDt;
        log.z += (dz / Math.max(0.1, d)) * pull * clampedDt;
        log.y += (1.5 - log.y) * 6 * clampedDt;
      }

      if (hasSpace && log.age > 0.18 && d < 1.45) {
        const res = addLogToBag(this.state, log.zoneId, log.golden, 1);
        this.droppedLogs.splice(i, 1);
        if (res.autoSold > 0) {
          this.flyingLogs.push({
            startX: this.player.x,
            startY: 1.8,
            startZ: this.player.z,
            endX: SAWMILL_POS.x,
            endY: 1.6,
            endZ: SAWMILL_POS.z + 2,
            t: 0,
            duration: 0.35,
            zoneId: log.zoneId,
            golden: log.golden
          });
          this.onEvent("autoSell", { earned: res.autoEarned, golden: log.golden, x: this.player.x, y: 2.5, z: this.player.z });
          if (res.newlyBillion) this.onEvent("billion", {});
        } else if (res.bagged > 0) {
          this.onEvent("pickup", { golden: log.golden, x: this.player.x, y: 2.2, z: this.player.z });
        }
      } else if (log.age > 25) {
        this.droppedLogs.splice(i, 1);
      }
    }

    // 6. Flying sell logs
    for (let i = this.flyingLogs.length - 1; i >= 0; i--) {
      const fl = this.flyingLogs[i];
      fl.t += clampedDt / fl.duration;
      if (fl.t >= 1) this.flyingLogs.splice(i, 1);
    }

    // 7. Helpers
    this._updateHelpers(clampedDt);

    // 8. Log Tractor / Truck
    if (this.state.truckLevel > 0) {
      const prevAngle = this.truck.angle;
      const truckSpeed = 0.34 + this.state.truckLevel * 0.04;
      this.truck.angle = (this.truck.angle + clampedDt * truckSpeed) % (Math.PI * 2);
      const rx = 18.5;
      const rz = 11.5;
      const cx = 0;
      const cz = 9.5;
      const nx = cx + Math.cos(this.truck.angle) * rx;
      const nz = cz + Math.sin(this.truck.angle) * rz;
      this.truck.yaw = Math.atan2(nx - this.truck.x, nz - this.truck.z);
      this.truck.x = nx;
      this.truck.z = nz;
      this.truck.wheelSpin += clampedDt * 8;
      this.truck.depositFlash = Math.max(0, this.truck.depositFlash - clampedDt);
      const depositAng = Math.PI * 1.5;
      if (prevAngle < depositAng && this.truck.angle >= depositAng) {
        this.truck.depositFlash = 0.8;
        this._spawnParticles(SAWMILL_POS.x, 1.8, SAWMILL_POS.z + 3, [1, 0.86, 0.2], 8, 3.8);
      }
    }

    // 9. Golden Harvest Drone
    if (this.state.droneLevel > 0) {
      const orbitAng = this.time * 1.8;
      const desiredX = this.player.x + Math.cos(orbitAng) * 2.8;
      const desiredZ = this.player.z + Math.sin(orbitAng) * 2.8;
      this.drone.x += (desiredX - this.drone.x) * Math.min(1, clampedDt * 4);
      this.drone.z += (desiredZ - this.drone.z) * Math.min(1, clampedDt * 4);
      this.drone.y = 3.8 + Math.sin(this.time * 3.5) * 0.28;
      this.drone.rotorSpin += clampedDt * 24;
      this.drone.zapTimer -= clampedDt;
      let zapTree = null;
      let bestD2 = 81;
      for (let i = 0; i < this.trees.length; i++) {
        const t = this.trees[i];
        if (t.state !== "alive" || !this.state.unlockedZones[t.zoneId]) continue;
        const d2 = (t.x - this.drone.x) ** 2 + (t.z - this.drone.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          zapTree = t;
        }
      }
      this.drone.beamTarget = zapTree ? { x: zapTree.x, y: 1.8, z: zapTree.z } : null;
      if (zapTree && this.drone.zapTimer <= 0) {
        this.drone.zapTimer = 0.35;
        const tier = DRONE_TIERS[this.state.droneLevel];
        const dmg = Math.max(1, getAxe(this.state).damage * tier.zapDpsMult);
        this.damageTree(zapTree, dmg, "drone");
      }
    } else {
      this.drone.beamTarget = null;
    }

    // 10. Passive income
    const passivePerSec = getPassiveIncomePerSec(this.state);
    if (passivePerSec > 0) {
      this.passiveAccum += passivePerSec * clampedDt;
      if (this.passiveAccum >= 1) {
        const whole = Math.floor(this.passiveAccum);
        this.passiveAccum -= whole;
        const newlyBillion = awardCash(this.state, whole);
        if (newlyBillion) this.onEvent("billion", {});
      }
    }

    // 11. Chimney smoke puffs & ambient biome particles
    this.smokeTimer -= clampedDt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.48;
      if (this.smokePuffs.length < 18) {
        this.smokePuffs.push({
          x: SAWMILL_POS.x + 3.2,
          y: 6.1,
          z: SAWMILL_POS.z - 1.6,
          vx: 0.45 + this.rng() * 0.35,
          vy: 1.2 + this.rng() * 0.4,
          vz: (this.rng() - 0.5) * 0.3,
          size: 0.45,
          life: 3.4,
          maxLife: 3.4
        });
      }
    }
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.life -= clampedDt;
      if (sp.life <= 0) {
        this.smokePuffs.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * clampedDt;
      sp.y += sp.vy * clampedDt;
      sp.z += sp.vz * clampedDt;
      sp.size += clampedDt * 0.32;
    }

    const q = this.state.settings?.quality || "balanced";
    this.ambientTimer -= clampedDt;
    if (q !== "lite" && this.ambientTimer <= 0) {
      this.ambientTimer = q === "high" ? 0.18 : 0.32;
      // Autumn leaves in Maple Woods or glowing motes in Crystal/Golden zones
      if (this.player.x > 22) {
        this._spawnParticles(this.player.x + (this.rng() - 0.5) * 14, 5.5, this.player.z + (this.rng() - 0.5) * 14, [0.96, 0.48, 0.12], 1, 0.6);
      } else if (this.player.z > 56) {
        this._spawnParticles(this.player.x + (this.rng() - 0.5) * 14, 3.2, this.player.z + (this.rng() - 0.5) * 14, [1.0, 0.90, 0.25], 1, 0.8);
      } else if (this.player.z > 27) {
        this._spawnParticles(this.player.x + (this.rng() - 0.5) * 14, 3.0, this.player.z + (this.rng() - 0.5) * 14, [0.22, 0.96, 0.96], 1, 0.8);
      }
    }

    // 12. Update particles & clouds
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= clampedDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 10 * clampedDt;
      p.x += p.vx * clampedDt;
      p.y = Math.max(0.08, p.y + p.vy * clampedDt);
      p.z += p.vz * clampedDt;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * clampedDt;
      if (c.x > 80) c.x = -80;
    }
  }

  _updateHelpers(dt) {
    const hSpeed = 6.8 + this.state.bootsLevel * 0.45;
    for (let i = 0; i < this.helpers.length; i++) {
      const h = this.helpers[i];
      if (h.state === "seek") {
        let target = this.trees.find((t) => t.id === h.targetTreeId && t.state === "alive");
        if (!target) {
          const candidates = this.trees.filter((t) => t.state === "alive" && this.state.unlockedZones[t.zoneId]);
          if (candidates.length > 0) {
            target = candidates[(Math.floor(this.time * 7) + i * 5) % candidates.length];
            h.targetTreeId = target.id;
          }
        }
        if (target) {
          const dx = target.x - h.x;
          const dz = target.z - h.z;
          const d = Math.hypot(dx, dz);
          if (d > 2.0) {
            h.x += (dx / d) * hSpeed * dt;
            h.z += (dz / d) * hSpeed * dt;
            h.yaw = Math.atan2(dx, dz);
            h.walkPhase += dt * hSpeed * 1.3;
          } else {
            h.state = "chop";
            h.chopTimer = 1.4;
          }
        }
      } else if (h.state === "chop") {
        h.chopTimer -= dt;
        h.swingProgress = (h.swingProgress + dt * 3.0) % 1.0;
        if (h.chopTimer <= 0) {
          h.carrying = 3;
          h.state = "return";
          h.targetTreeId = null;
        }
      } else if (h.state === "return") {
        const dx = SELL_PAD_POS.x - h.x;
        const dz = SELL_PAD_POS.z - h.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.8) {
          h.x += (dx / d) * hSpeed * dt;
          h.z += (dz / d) * hSpeed * dt;
          h.yaw = Math.atan2(dx, dz);
          h.walkPhase += dt * hSpeed * 1.3;
        } else {
          h.carrying = 0;
          h.state = "seek";
          this._spawnParticles(SELL_PAD_POS.x, 1.0, SELL_PAD_POS.z, [1, 0.85, 0.25], 3, 2.5);
        }
      }
    }
  }
}
