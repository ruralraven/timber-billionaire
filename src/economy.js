// Timber Billionaire — Economy, Upgrades, Prestige & Save/Load

import {
  AXES,
  AUTO_SELLER_COST,
  BAGS,
  BASE_MOVE_SPEED,
  BILLION,
  BOOTS,
  DRONE_TIERS,
  GOLDEN_LOG_MULT,
  HELPER_COSTS,
  HELPER_LOGS_PER_SEC,
  MILLS,
  TRUCK_TIERS,
  ZONES
} from "./data.js";

export function createInitialState() {
  return {
    cash: 0,
    lifetimeEarned: 0,
    prestigeCount: 0,
    prestigeMult: 1,
    billionReached: false,
    billionCelebrated: false,
    axeLevel: 0,
    bagLevel: 0,
    bootsLevel: 0,
    millLevel: 0,
    helperCount: 0,
    truckLevel: 0,
    droneLevel: 0,
    autoSellerOwned: false,
    autoSellerEnabled: true,
    unlockedZones: [true, false, false, false, false],
    bag: [], // array of { zoneId, golden }
    stats: {
      treesChopped: 0,
      logsSold: 0,
      goldenTreesChopped: 0,
      playTimeSec: 0
    },
    settings: {
      autoChop: true,
      muted: false,
      quality: "balanced", // "lite" | "balanced" | "high"
      cameraMode: "first", // "first" | "third"
      mouseSensitivity: 1.0,
      invertY: false
    },
    playerPos: { x: 0, z: 4.5 }
  };
}

export function getAxe(state) {
  return AXES[Math.min(AXES.length - 1, Math.max(0, state.axeLevel | 0))];
}

export function getBagCapacity(state) {
  return BAGS[Math.min(BAGS.length - 1, Math.max(0, state.bagLevel | 0))].capacity;
}

export function getMoveSpeed(state) {
  const b = BOOTS[Math.min(BOOTS.length - 1, Math.max(0, state.bootsLevel | 0))];
  return BASE_MOVE_SPEED * b.mult;
}

export function getMillMultiplier(state) {
  return MILLS[Math.min(MILLS.length - 1, Math.max(0, state.millLevel | 0))].mult;
}

export function getHighestUnlockedZone(state) {
  let highest = 0;
  for (let i = 0; i < ZONES.length; i++) {
    if (state.unlockedZones[i]) highest = i;
  }
  return ZONES[highest];
}

export function getLogSellValue(state, zoneId, golden = false) {
  const zone = ZONES[Math.min(ZONES.length - 1, Math.max(0, zoneId | 0))];
  const millMult = getMillMultiplier(state);
  const prestigeMult = Math.max(1, Number(state.prestigeMult) || 1);
  const goldMult = golden ? GOLDEN_LOG_MULT : 1;
  return Math.round(zone.baseLogValue * millMult * prestigeMult * goldMult);
}

export function getBagValue(state) {
  let total = 0;
  for (let i = 0; i < state.bag.length; i++) {
    const item = state.bag[i];
    total += getLogSellValue(state, item.zoneId, item.golden);
  }
  return total;
}

export function getPassiveIncomePerSec(state) {
  const bestZone = getHighestUnlockedZone(state);
  const avgGoldMult = 1 + 0.08 * (GOLDEN_LOG_MULT - 1); // ~1.32x average with rare golden trees
  const perLog = bestZone.baseLogValue * getMillMultiplier(state) * Math.max(1, state.prestigeMult) * avgGoldMult;
  const helperRate = (state.helperCount || 0) * HELPER_LOGS_PER_SEC;
  const truckRate = TRUCK_TIERS[Math.min(TRUCK_TIERS.length - 1, state.truckLevel || 0)].logsPerSec;
  const droneRate = DRONE_TIERS[Math.min(DRONE_TIERS.length - 1, state.droneLevel || 0)].logsPerSec;
  const totalRate = helperRate + truckRate + droneRate;
  const income = totalRate * perLog;
  return Number.isFinite(income) ? income : 0;
}

export function awardCash(state, amount) {
  const val = Number(amount);
  if (!Number.isFinite(val) || val <= 0) return false;
  state.cash += val;
  state.lifetimeEarned += val;
  if (!state.billionReached && state.cash >= BILLION) {
    state.billionReached = true;
    return true; // newly reached billionaire!
  }
  return false;
}

export function addLogToBag(state, zoneId, golden = false, count = 1) {
  const added = { bagged: 0, autoSold: 0, autoEarned: 0, newlyBillion: false };
  const cap = getBagCapacity(state);
  for (let i = 0; i < count; i++) {
    if (state.autoSellerOwned && state.autoSellerEnabled) {
      const earned = getLogSellValue(state, zoneId, golden);
      const hitB = awardCash(state, earned);
      state.stats.logsSold += 1;
      added.autoSold += 1;
      added.autoEarned += earned;
      if (hitB) added.newlyBillion = true;
    } else if (state.bag.length < cap) {
      state.bag.push({ zoneId, golden: !!golden });
      added.bagged += 1;
    }
  }
  return added;
}

export function sellAllLogs(state) {
  if (!state.bag.length) {
    return { soldCount: 0, earned: 0, newlyBillion: false };
  }
  const soldCount = state.bag.length;
  const earned = getBagValue(state);
  state.bag.length = 0;
  state.stats.logsSold += soldCount;
  const newlyBillion = awardCash(state, earned);
  return { soldCount, earned, newlyBillion };
}

export function getUpgradeCost(state, kind) {
  if (kind === "axe") {
    return state.axeLevel + 1 < AXES.length ? AXES[state.axeLevel + 1].cost : null;
  }
  if (kind === "bag") {
    return state.bagLevel + 1 < BAGS.length ? BAGS[state.bagLevel + 1].cost : null;
  }
  if (kind === "boots") {
    return state.bootsLevel + 1 < BOOTS.length ? BOOTS[state.bootsLevel + 1].cost : null;
  }
  if (kind === "mill") {
    return state.millLevel + 1 < MILLS.length ? MILLS[state.millLevel + 1].cost : null;
  }
  if (kind === "helper") {
    return state.helperCount < HELPER_COSTS.length ? HELPER_COSTS[state.helperCount] : null;
  }
  if (kind === "truck") {
    return state.truckLevel + 1 < TRUCK_TIERS.length ? TRUCK_TIERS[state.truckLevel + 1].cost : null;
  }
  if (kind === "drone") {
    return state.droneLevel + 1 < DRONE_TIERS.length ? DRONE_TIERS[state.droneLevel + 1].cost : null;
  }
  if (kind === "autoSell") {
    return state.autoSellerOwned ? null : AUTO_SELLER_COST;
  }
  if (kind.startsWith("zone:")) {
    const idx = Number(kind.slice(5));
    if (!Number.isInteger(idx) || idx < 0 || idx >= ZONES.length) return null;
    if (state.unlockedZones[idx]) return null;
    return ZONES[idx].cost;
  }
  return null;
}

export function canAfford(state, kind) {
  const cost = getUpgradeCost(state, kind);
  return cost !== null && state.cash >= cost;
}

export function hasAnyAffordableUpgrade(state) {
  const kinds = ["axe", "bag", "boots", "mill", "helper", "truck", "drone", "autoSell", "zone:1", "zone:2", "zone:3", "zone:4"];
  for (const k of kinds) {
    if (canAfford(state, k)) return true;
  }
  return false;
}

export function buyUpgrade(state, kind) {
  const cost = getUpgradeCost(state, kind);
  if (cost === null || state.cash < cost) {
    return { ok: false, reason: cost === null ? "maxed" : "insufficient_funds", cost };
  }
  state.cash = Math.max(0, state.cash - cost);
  if (kind === "axe") state.axeLevel += 1;
  else if (kind === "bag") state.bagLevel += 1;
  else if (kind === "boots") state.bootsLevel += 1;
  else if (kind === "mill") state.millLevel += 1;
  else if (kind === "helper") state.helperCount += 1;
  else if (kind === "truck") state.truckLevel += 1;
  else if (kind === "drone") state.droneLevel += 1;
  else if (kind === "autoSell") {
    state.autoSellerOwned = true;
    state.autoSellerEnabled = true;
  } else if (kind.startsWith("zone:")) {
    const idx = Number(kind.slice(5));
    state.unlockedZones[idx] = true;
  }
  return { ok: true, kind, cost };
}

export function applyPrestige(state) {
  if (!state.billionReached && state.cash < BILLION) {
    return { ok: false, reason: "need_billion" };
  }
  const nextCount = (state.prestigeCount || 0) + 1;
  const nextMult = Math.pow(2, nextCount);
  const fresh = createInitialState();
  fresh.prestigeCount = nextCount;
  fresh.prestigeMult = nextMult;
  fresh.lifetimeEarned = state.lifetimeEarned;
  fresh.stats = { ...state.stats };
  fresh.settings = { ...state.settings };
  return { ok: true, state: fresh };
}

export function serializeState(state) {
  return JSON.stringify({
    v: 1,
    cash: state.cash,
    lifetimeEarned: state.lifetimeEarned,
    prestigeCount: state.prestigeCount,
    prestigeMult: state.prestigeMult,
    billionReached: state.billionReached,
    billionCelebrated: state.billionCelebrated,
    axeLevel: state.axeLevel,
    bagLevel: state.bagLevel,
    bootsLevel: state.bootsLevel,
    millLevel: state.millLevel,
    helperCount: state.helperCount,
    truckLevel: state.truckLevel,
    droneLevel: state.droneLevel,
    autoSellerOwned: state.autoSellerOwned,
    autoSellerEnabled: state.autoSellerEnabled,
    unlockedZones: state.unlockedZones,
    bag: state.bag.slice(0, getBagCapacity(state)),
    stats: state.stats,
    settings: state.settings,
    playerPos: state.playerPos
  });
}

function clampInt(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function safeNum(val, min = 0, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < min) return fallback;
  return n;
}

export function deserializeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== "string") return base;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return base;
    base.cash = safeNum(parsed.cash, 0, 0);
    base.lifetimeEarned = Math.max(base.cash, safeNum(parsed.lifetimeEarned, 0, 0));
    base.prestigeCount = clampInt(parsed.prestigeCount, 0, 100, 0);
    base.prestigeMult = Math.max(1, Math.pow(2, base.prestigeCount));
    base.billionReached = Boolean(parsed.billionReached || base.cash >= BILLION);
    base.billionCelebrated = Boolean(parsed.billionCelebrated);
    base.axeLevel = clampInt(parsed.axeLevel, 0, AXES.length - 1, 0);
    base.bagLevel = clampInt(parsed.bagLevel, 0, BAGS.length - 1, 0);
    base.bootsLevel = clampInt(parsed.bootsLevel, 0, BOOTS.length - 1, 0);
    base.millLevel = clampInt(parsed.millLevel, 0, MILLS.length - 1, 0);
    base.helperCount = clampInt(parsed.helperCount, 0, HELPER_COSTS.length, 0);
    base.truckLevel = clampInt(parsed.truckLevel, 0, TRUCK_TIERS.length - 1, 0);
    base.droneLevel = clampInt(parsed.droneLevel, 0, DRONE_TIERS.length - 1, 0);
    base.autoSellerOwned = Boolean(parsed.autoSellerOwned);
    base.autoSellerEnabled = parsed.autoSellerEnabled !== false;
    if (Array.isArray(parsed.unlockedZones)) {
      base.unlockedZones = ZONES.map((_, i) => i === 0 ? true : Boolean(parsed.unlockedZones[i]));
    }
    const cap = getBagCapacity(base);
    if (Array.isArray(parsed.bag)) {
      base.bag = parsed.bag.slice(0, cap).map((item) => ({
        zoneId: clampInt(item?.zoneId, 0, ZONES.length - 1, 0),
        golden: Boolean(item?.golden)
      }));
    }
    if (parsed.stats && typeof parsed.stats === "object") {
      base.stats.treesChopped = clampInt(parsed.stats.treesChopped, 0, 1e9, 0);
      base.stats.logsSold = clampInt(parsed.stats.logsSold, 0, 1e9, 0);
      base.stats.goldenTreesChopped = clampInt(parsed.stats.goldenTreesChopped, 0, 1e9, 0);
      base.stats.playTimeSec = safeNum(parsed.stats.playTimeSec, 0, 0);
    }
    if (parsed.settings && typeof parsed.settings === "object") {
      base.settings.autoChop = parsed.settings.autoChop !== false;
      base.settings.muted = Boolean(parsed.settings.muted);
      if (["lite", "balanced", "high"].includes(parsed.settings.quality)) {
        base.settings.quality = parsed.settings.quality;
      }
      if (parsed.settings.cameraMode === "first" || parsed.settings.cameraMode === "third") {
        base.settings.cameraMode = parsed.settings.cameraMode;
      }
      const sens = Number(parsed.settings.mouseSensitivity);
      if (Number.isFinite(sens)) {
        base.settings.mouseSensitivity = Math.max(0.25, Math.min(2.5, sens));
      }
      base.settings.invertY = Boolean(parsed.settings.invertY);
    }
    if (parsed.playerPos && typeof parsed.playerPos === "object") {
      const px = Number(parsed.playerPos.x);
      const pz = Number(parsed.playerPos.z);
      if (Number.isFinite(px) && Number.isFinite(pz)) {
        base.playerPos = {
          x: Math.max(-54, Math.min(54, px)),
          z: Math.max(-10, Math.min(88, pz))
        };
      }
    }
    return base;
  } catch {
    return base;
  }
}
