// Timber Billionaire — Game Data, Balance & Formatting

export const BILLION = 1_000_000_000;
export const GOLDEN_TREE_CHANCE = 0.08;
export const GOLDEN_LOG_MULT = 5;
export const SAVE_KEY = "timber_billionaire_save_v1";

export function formatMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n < 1_000) return "$" + Math.floor(n).toLocaleString("en-US");
  if (n < 1_000_000) {
    const v = n / 1_000;
    return "$" + (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + "K";
  }
  if (n < 1_000_000_000) {
    const v = n / 1_000_000;
    return "$" + (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + "M";
  }
  if (n < 1_000_000_000_000) {
    const v = n / 1_000_000_000;
    return "$" + (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + "B";
  }
  return "$" + (n / 1_000_000_000_000).toFixed(2) + "T";
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins < 60) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return `${hrs}h ${remM}m`;
}

export const MILESTONES = [
  { label: "$1K", value: 1_000 },
  { label: "$100K", value: 100_000 },
  { label: "$1M", value: 1_000_000 },
  { label: "$100M", value: 100_000_000 },
  { label: "$1B", value: BILLION }
];

// 5 Unlockable 3D Forest Zones
export const ZONES = [
  {
    id: 0,
    name: "Sunny Pine Grove",
    shortName: "Pine Grove",
    cost: 0,
    baseLogValue: 6,
    treeHp: 3,
    logsPerTree: 2,
    regrowTime: 6.0,
    treeCount: 28,
    style: "pine",
    bounds: { minX: -22, maxX: 22, minZ: 4, maxZ: 26 },
    groundColor: [0.36, 0.78, 0.28],
    trunkColor: [0.46, 0.30, 0.16],
    leafColors: [
      [0.16, 0.58, 0.22],
      [0.24, 0.68, 0.26],
      [0.12, 0.50, 0.20]
    ],
    logColor: [0.58, 0.38, 0.20],
    gate: null,
    spawnPoint: { x: 0, z: 8 }
  },
  {
    id: 1,
    name: "Autumn Maple Woods",
    shortName: "Maple Woods",
    cost: 1_000,
    baseLogValue: 45,
    treeHp: 10,
    logsPerTree: 3,
    regrowTime: 6.5,
    treeCount: 26,
    style: "maple",
    bounds: { minX: 26, maxX: 54, minZ: -4, maxZ: 26 },
    groundColor: [0.76, 0.64, 0.24],
    trunkColor: [0.38, 0.23, 0.14],
    leafColors: [
      [0.92, 0.38, 0.10],
      [0.96, 0.62, 0.12],
      [0.84, 0.18, 0.12]
    ],
    logColor: [0.68, 0.36, 0.16],
    gate: { x: 24, z: 12, axis: "x", dir: 1, color: [0.85, 0.42, 0.14] },
    spawnPoint: { x: 30, z: 12 }
  },
  {
    id: 2,
    name: "Birch Ridge",
    shortName: "Birch Ridge",
    cost: 25_000,
    baseLogValue: 350,
    treeHp: 32,
    logsPerTree: 3,
    regrowTime: 6.5,
    treeCount: 26,
    style: "birch",
    bounds: { minX: -54, maxX: -26, minZ: -4, maxZ: 26 },
    groundColor: [0.24, 0.72, 0.47],
    trunkColor: [0.92, 0.91, 0.87],
    leafColors: [
      [0.45, 0.84, 0.32],
      [0.62, 0.88, 0.30],
      [0.32, 0.76, 0.42]
    ],
    logColor: [0.88, 0.85, 0.78],
    gate: { x: -24, z: 12, axis: "x", dir: -1, color: [0.32, 0.78, 0.52] },
    spawnPoint: { x: -30, z: 12 }
  },
  {
    id: 3,
    name: "Crystal Redwood Valley",
    shortName: "Crystal Valley",
    cost: 500_000,
    baseLogValue: 5_000,
    treeHp: 110,
    logsPerTree: 4,
    regrowTime: 7.0,
    treeCount: 26,
    style: "redwood",
    bounds: { minX: -24, maxX: 24, minZ: 30, maxZ: 56 },
    groundColor: [0.18, 0.56, 0.52],
    trunkColor: [0.52, 0.20, 0.14],
    leafColors: [
      [0.10, 0.52, 0.46],
      [0.16, 0.66, 0.58],
      [0.14, 0.78, 0.74]
    ],
    logColor: [0.64, 0.26, 0.18],
    gate: { x: 0, z: 28, axis: "z", dir: 1, color: [0.14, 0.84, 0.82] },
    spawnPoint: { x: 0, z: 34 }
  },
  {
    id: 4,
    name: "Golden Billionaire Forest",
    shortName: "Golden Forest",
    cost: 15_000_000,
    baseLogValue: 150_000,
    treeHp: 380,
    logsPerTree: 5,
    regrowTime: 7.0,
    treeCount: 28,
    style: "golden",
    bounds: { minX: -26, maxX: 26, minZ: 60, maxZ: 88 },
    groundColor: [0.94, 0.90, 0.78],
    trunkColor: [0.82, 0.62, 0.18],
    leafColors: [
      [1.00, 0.84, 0.18],
      [0.98, 0.72, 0.12],
      [1.00, 0.93, 0.46]
    ],
    logColor: [0.98, 0.80, 0.20],
    gate: { x: 0, z: 58, axis: "z", dir: 1, color: [1.00, 0.82, 0.16] },
    spawnPoint: { x: 0, z: 64 }
  }
];

// 8 Detailed Axes / Saws (each uniquely modeled in 1st-person & 3rd-person!)
export const AXES = [
  { id: 0, name: "Wood Hatchet", cost: 0, damage: 1, swingTime: 0.40, headColor: [0.68, 0.48, 0.28], handleColor: [0.48, 0.30, 0.16], style: "hatchet" },
  { id: 1, name: "Iron Axe", cost: 65, damage: 2.5, swingTime: 0.36, headColor: [0.78, 0.82, 0.86], handleColor: [0.54, 0.34, 0.18], style: "iron_axe" },
  { id: 2, name: "Steel Lumber Axe", cost: 480, damage: 6, swingTime: 0.32, headColor: [0.86, 0.90, 0.96], handleColor: [0.82, 0.18, 0.16], style: "steel_axe" },
  { id: 3, name: "Double-Bit Axe", cost: 3_800, damage: 16, swingTime: 0.28, headColor: [0.98, 0.82, 0.24], handleColor: [0.42, 0.24, 0.14], style: "double_axe" },
  { id: 4, name: "Gas Chainsaw", cost: 30_000, damage: 45, swingTime: 0.24, headColor: [0.96, 0.36, 0.10], handleColor: [0.18, 0.20, 0.24], style: "chainsaw" },
  { id: 5, name: "Laser Cutter", cost: 260_000, damage: 135, swingTime: 0.19, headColor: [0.16, 0.94, 1.00], handleColor: [0.24, 0.28, 0.36], style: "laser" },
  { id: 6, name: "Plasma Harvester", cost: 2_800_000, damage: 420, swingTime: 0.15, headColor: [0.68, 0.32, 1.00], handleColor: [0.18, 0.22, 0.32], style: "harvester" },
  { id: 7, name: "Cosmic Plasma Saw", cost: 28_000_000, damage: 1200, swingTime: 0.12, headColor: [1.00, 0.34, 0.86], handleColor: [0.16, 0.12, 0.30], style: "cosmic_saw" }
];

// Backpack Capacity
export const BAGS = [
  { level: 0, name: "Starter Satchel", capacity: 10, cost: 0 },
  { level: 1, name: "Timber Pack", capacity: 22, cost: 50 },
  { level: 2, name: "Forester Pack", capacity: 50, cost: 350 },
  { level: 3, name: "Lumber Rack", capacity: 120, cost: 2_400 },
  { level: 4, name: "Mega Hauler", capacity: 300, cost: 18_000 },
  { level: 5, name: "Titan Stacker", capacity: 800, cost: 150_000 },
  { level: 6, name: "Skyline Pack", capacity: 2_500, cost: 1_500_000 },
  { level: 7, name: "Billionaire Vault", capacity: 10_000, cost: 15_000_000 }
];

// Speed Boots
export const BOOTS = [
  { level: 0, name: "Work Boots", mult: 1.0, cost: 0 },
  { level: 1, name: "Trail Runners", mult: 1.25, cost: 80 },
  { level: 2, name: "Swift Boots", mult: 1.50, cost: 600 },
  { level: 3, name: "Turbo Striders", mult: 1.75, cost: 4_800 },
  { level: 4, name: "Rocket Boots", mult: 2.05, cost: 40_000 },
  { level: 5, name: "Hyper Treads", mult: 2.35, cost: 380_000 },
  { level: 6, name: "Golden Dashers", mult: 2.60, cost: 3_800_000 }
];

// Sawmill Value Multiplier (also visually upgrades the 3D Sawmill!)
export const MILLS = [
  { level: 0, name: "Starter Mill", mult: 1.0, cost: 0 },
  { level: 1, name: "Sharp Buzzsaw", mult: 1.4, cost: 150 },
  { level: 2, name: "Covered Awning", mult: 2.0, cost: 1_200 },
  { level: 3, name: "Twin Blades", mult: 2.9, cost: 9_000 },
  { level: 4, name: "Turbo Conveyor", mult: 4.2, cost: 65_000 },
  { level: 5, name: "Master Lumber Mill", mult: 6.2, cost: 450_000 },
  { level: 6, name: "Golden Mill Trim", mult: 9.0, cost: 3_200_000 },
  { level: 7, name: "Crystal Processing", mult: 13.5, cost: 22_000_000 },
  { level: 8, name: "Billionaire Beacon", mult: 20.0, cost: 95_000_000 },
  { level: 9, name: "Royal Mega-Mill", mult: 30.0, cost: 280_000_000 }
];

// Woodcutter Helpers (0..6 visible 3D lumberjack buddies!)
export const HELPER_COSTS = [240, 2_200, 18_000, 160_000, 1_600_000, 16_000_000];
export const HELPER_LOGS_PER_SEC = 0.35; // per helper, scaled by highest unlocked zone & mill

// Log Tractor / Truck (0..5 tiers)
export const TRUCK_TIERS = [
  { level: 0, name: "None", cost: 0, logsPerSec: 0 },
  { level: 1, name: "Red Log Tractor", cost: 1_600, logsPerSec: 0.75 },
  { level: 2, name: "Heavy Timber Truck", cost: 24_000, logsPerSec: 1.6 },
  { level: 3, name: "Turbo Hauler", cost: 340_000, logsPerSec: 3.0 },
  { level: 4, name: "Mega Logging Rig", cost: 4_800_000, logsPerSec: 5.2 },
  { level: 5, name: "Golden Express Rig", cost: 45_000_000, logsPerSec: 8.5 }
];

// Golden Harvest Drone (0..4 tiers)
export const DRONE_TIERS = [
  { level: 0, name: "None", cost: 0, logsPerSec: 0, zapDpsMult: 0 },
  { level: 1, name: "Scout Drone", cost: 12_000, logsPerSec: 0.9, zapDpsMult: 0.6 },
  { level: 2, name: "Twin-Beam Drone", cost: 220_000, logsPerSec: 2.0, zapDpsMult: 1.0 },
  { level: 3, name: "Hyper Harvest Drone", cost: 3_500_000, logsPerSec: 3.8, zapDpsMult: 1.6 },
  { level: 4, name: "Golden Star Drone", cost: 38_000_000, logsPerSec: 6.5, zapDpsMult: 2.5 }
];

// Auto-Seller Beam (late-game upgrade)
export const AUTO_SELLER_COST = 2_000_000;

export const SAWMILL_POS = { x: 0, z: -7 };
export const SELL_PAD_POS = { x: 0, z: -2.4, radius: 3.2 };
export const UPGRADE_PAD_POS = { x: 6.8, z: -2.4, radius: 2.5 };
export const BASE_MOVE_SPEED = 9.2;
