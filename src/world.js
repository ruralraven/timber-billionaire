// Timber Billionaire — 3D World Simulation (Trees, Helpers, Truck, Drone, Logs, Particles)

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

function isOnRoadOrHub(x, z) {
  // Sawmill & hub plaza
  if (Math.abs(x) < 11.5 && z > -13 && z < 4.5) return true;
  // Main north-south avenue (Pine -> Crystal -> Golden)
  if (Math.abs(x) < 3.4 && z > -4 && z < 90) return true;
  // Main east-west road (Birch <-> Pine <-> Maple)
  if (Math.abs(z - 12) < 3.2 && x > -55 && x < 55) return true;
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
      z: state.playerPos?.z ?? 4.5,
      yaw: 0,
      speed: 0,
      walkPhase: 0,
      swingProgress: 0, // 0..1 when swinging
      swinging: false,
      chopCooldown: 0,
      targetTreeId: null,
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
      while (placed < zone.treeCount && attempts < 900) {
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
          scale: 0.88 + this.rng() * 0.28,
          variant: Math.floor(this.rng() * 3),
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
    // Glowing crystals in Crystal Redwood Valley (zone 3)
    for (let i = 0; i < 16; i++) {
      const x = -22 + this.rng() * 44;
      const z = 31 + this.rng() * 24;
      if (Math.abs(x) < 4) continue;
      this.props.push({ type: "crystal", x, z, scale: 0.7 + this.rng() * 0.8, rot: this.rng() * Math.PI });
    }
    // Golden marble pillars in Golden Billionaire Forest (zone 4)
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 63 + Math.floor(i / 2) * 7;
      this.props.push({ type: "pillar", x: side * 5.2, z, scale: 1.0, rot: 0 });
    }
    // Cheerful rocks & flowers around Pine Grove
    for (let i = 0; i < 24; i++) {
      const x = -24 + this.rng() * 48;
      const z = 2 + this.rng() * 24;
      if (isOnRoadOrHub(x, z)) continue;
      this.props.push({
        type: i % 3 === 0 ? "rock" : "flower",
        x,
        z,
        scale: 0.7 + this.rng() * 0.6,
        rot: this.rng() * Math.PI * 2,
        colorIdx: i % 3
      });
    }
  }

  _initClouds() {
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      this.clouds.push({
        x: -70 + this.rng() * 140,
        y: 26 + this.rng() * 10,
        z: -20 + this.rng() * 120,
        scale: 2.8 + this.rng() * 2.6,
        speed: 0.7 + this.rng() * 0.9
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
        state: "seek", // "seek" | "chop" | "return"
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

  _clampPlayerToUnlocked(nx, nz) {
    // Global outer world bounds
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

    // Keep inside cross-shaped map footprint when far south/east/west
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
    const maxP = quality === "lite" ? 80 : quality === "high" ? 260 : 160;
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
    tree.shake = 0.24;
    const zone = ZONES[tree.zoneId];
    const chipColor = tree.golden ? [1.0, 0.86, 0.22] : zone.logColor;
    this._spawnParticles(tree.x, 1.4, tree.z, chipColor, source === "player" ? 7 : 3, 4.2);

    if (source === "player") {
      this.onEvent("chop", { tree, damage });
    }

    if (tree.hp <= 0) {
      tree.hp = 0;
      tree.state = "falling";
      tree.fallProgress = 0;
      tree.fallAngle = Math.atan2(tree.z - this.player.z, tree.x - this.player.x);
      this.state.stats.treesChopped += 1;
      if (tree.golden) this.state.stats.goldenTreesChopped += 1;

      // Spawn bouncing 3D logs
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
      this._spawnParticles(tree.x, 2.0, tree.z, tree.golden ? [1, 0.9, 0.2] : zone.leafColors[0], 10, 4.8);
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
      this._spawnParticles(SELL_PAD_POS.x, 1.3, SELL_PAD_POS.z, [1.0, 0.86, 0.18], 16, 5.2);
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

    // 1. Player movement
    const moveSpeed = getMoveSpeed(this.state);
    let ix = Number(input.moveX) || 0;
    let iz = Number(input.moveZ) || 0;
    const mag = Math.hypot(ix, iz);

    if (mag > 0.08) {
      // Manual movement cancels click-to-move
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
      this.player.yaw = Math.atan2(ix, iz);
      this.player.walkPhase += clampedDt * moveSpeed * 1.25;
      this.player.speed = moveSpeed;

      // Running dust puffs when wearing upgraded boots
      this.player.dustTimer -= clampedDt;
      if (this.player.dustTimer <= 0 && (this.state.bootsLevel > 0 || this.rng() < 0.4)) {
        this.player.dustTimer = 0.22;
        this._spawnParticles(this.player.x, 0.15, this.player.z, [0.92, 0.90, 0.80], 2, 1.5);
      }
    } else {
      this.player.speed = 0;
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

    // Nearby locked gate check
    this.player.nearGateZoneId = null;
    for (let i = 1; i < ZONES.length; i++) {
      if (this.state.unlockedZones[i]) continue;
      const g = ZONES[i].gate;
      if (g && Math.hypot(this.player.x - g.x, this.player.z - g.z) < 5.5) {
        this.player.nearGateZoneId = i;
        break;
      }
    }

    // 3. Auto-chop & manual chop
    this.player.chopCooldown = Math.max(0, this.player.chopCooldown - clampedDt);
    const axe = getAxe(this.state);
    if (this.player.swinging) {
      this.player.swingProgress += clampedDt / axe.swingTime;
      if (this.player.swingProgress >= 1) {
        this.player.swinging = false;
        this.player.swingProgress = 0;
      }
    }

    const wantChop = Boolean(input.chop) || this.state.settings.autoChop !== false;
    if (wantChop && this.player.chopCooldown <= 0) {
      let target = null;
      if (this.player.targetTreeId) {
        const t = this.trees.find((tr) => tr.id === this.player.targetTreeId);
        if (t && t.state === "alive" && Math.hypot(t.x - this.player.x, t.z - this.player.z) < 3.6) {
          target = t;
        }
      }
      if (!target) {
        let bestD2 = 3.5 * 3.5;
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
        this.player.yaw = Math.atan2(target.x - this.player.x, target.z - this.player.z);
        this.player.swinging = true;
        this.player.swingProgress = 0;
        this.player.chopCooldown = axe.swingTime;
        this.damageTree(target, axe.damage, "player");
      }
    }

    // 4. Update trees (shake, falling, regrow, golden sparkles)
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
            t.sparkleTimer = 0.75 + this.rng() * 0.6;
            this._spawnParticles(t.x + (this.rng() - 0.5) * 1.6, 2.2 + this.rng() * 1.6, t.z + (this.rng() - 0.5) * 1.6, [1.0, 0.90, 0.25], 1, 1.4);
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

    // 5. Update dropped 3D logs (bounce + magnetize to backpack!)
    const bagCap = getBagCapacity(this.state);
    const hasSpace = this.state.bag.length < bagCap || (this.state.autoSellerOwned && this.state.autoSellerEnabled);
    for (let i = this.droppedLogs.length - 1; i >= 0; i--) {
      const log = this.droppedLogs[i];
      log.age += clampedDt;
      log.rot += clampedDt * 2.4;
      // Gravity & ground bounce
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

      // Magnetize toward player
      const dx = this.player.x - log.x;
      const dz = this.player.z - log.z;
      const d = Math.hypot(dx, dz);
      if (hasSpace && log.age > 0.16 && d < 7.5) {
        const pull = 14 + (7.5 - d) * 2.2;
        log.x += (dx / Math.max(0.1, d)) * pull * clampedDt;
        log.z += (dz / Math.max(0.1, d)) * pull * clampedDt;
        log.y += (1.5 - log.y) * 6 * clampedDt;
      }

      if (hasSpace && log.age > 0.18 && d < 1.35) {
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

    // 6. Update flying sell logs
    for (let i = this.flyingLogs.length - 1; i >= 0; i--) {
      const fl = this.flyingLogs[i];
      fl.t += clampedDt / fl.duration;
      if (fl.t >= 1) {
        this.flyingLogs.splice(i, 1);
      }
    }

    // 7. Update 3D Woodcutter Helpers
    this._updateHelpers(clampedDt);

    // 8. Update 3D Log Tractor / Truck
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
      // Pass near Sawmill at angle ~ 3*PI/2
      const depositAng = Math.PI * 1.5;
      if (prevAngle < depositAng && this.truck.angle >= depositAng) {
        this.truck.depositFlash = 0.8;
        this._spawnParticles(SAWMILL_POS.x, 1.8, SAWMILL_POS.z + 3, [1, 0.86, 0.2], 8, 3.8);
      }
    }

    // 9. Update 3D Golden Harvest Drone
    if (this.state.droneLevel > 0) {
      const orbitAng = this.time * 1.8;
      const desiredX = this.player.x + Math.cos(orbitAng) * 2.6;
      const desiredZ = this.player.z + Math.sin(orbitAng) * 2.6;
      this.drone.x += (desiredX - this.drone.x) * Math.min(1, clampedDt * 4);
      this.drone.z += (desiredZ - this.drone.z) * Math.min(1, clampedDt * 4);
      this.drone.y = 3.8 + Math.sin(this.time * 3.5) * 0.28;
      this.drone.rotorSpin += clampedDt * 24;
      this.drone.zapTimer -= clampedDt;
      // Zap nearest living tree within 9 units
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

    // 10. Passive income from Helpers, Truck, Drone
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

    // 11. Update particles & clouds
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
      if (c.x > 75) c.x = -75;
    }
  }

  _updateHelpers(dt) {
    const hSpeed = 6.8 + this.state.bootsLevel * 0.45;
    for (let i = 0; i < this.helpers.length; i++) {
      const h = this.helpers[i];
      if (h.state === "seek") {
        let target = this.trees.find((t) => t.id === h.targetTreeId && t.state === "alive");
        if (!target) {
          // Pick a living tree in unlocked zones (preferring closer/higher zones)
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
