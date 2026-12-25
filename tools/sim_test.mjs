// Timber Billionaire — Comprehensive Unit & Economy Pacing Simulation Test

import assert from "node:assert/strict";
import {
  AXES,
  BAGS,
  BILLION,
  BOOTS,
  DRONE_TIERS,
  formatMoney,
  HELPER_COSTS,
  MILLS,
  TRUCK_TIERS,
  ZONES
} from "../src/data.js";
import {
  addLogToBag,
  applyPrestige,
  awardCash,
  buyUpgrade,
  canAfford,
  createInitialState,
  deserializeState,
  getAxe,
  getBagCapacity,
  getHighestUnlockedZone,
  getLogSellValue,
  getPassiveIncomePerSec,
  sellAllLogs,
  serializeState
} from "../src/economy.js";
import { GameWorld } from "../src/world.js";
import { applyMouseLook, getCameraBasis, getCameraRelativeMove } from "../src/camera.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  ✓ " + name);
}

console.log("Running Timber Billionaire sim_test.mjs...");

// 1. Money formatting
test("formatMoney formats $0, $950, $12.4K, $3.85M, $1.00B cleanly", () => {
  assert.equal(formatMoney(0), "$0");
  assert.equal(formatMoney(-50), "$0");
  assert.equal(formatMoney(NaN), "$0");
  assert.equal(formatMoney(950), "$950");
  assert.equal(formatMoney(12400), "$12.4K");
  assert.equal(formatMoney(3_850_000), "$3.85M");
  assert.equal(formatMoney(BILLION), "$1.00B");
});

// 2. Chopping, golden 5x value, backpack cap, selling, prestige
test("Tree chopping, golden 5x logs, backpack cap & selling math", () => {
  const s = createInitialState();
  assert.equal(getAxe(s).damage, 1);
  assert.equal(getBagCapacity(s), 10);
  assert.equal(getLogSellValue(s, 0, false), 6);
  assert.equal(getLogSellValue(s, 0, true), 30);

  // Fill backpack beyond cap — must cap at 10
  const added = addLogToBag(s, 0, false, 15);
  assert.equal(added.bagged, 10);
  assert.equal(s.bag.length, 10);

  const sold = sellAllLogs(s);
  assert.equal(sold.soldCount, 10);
  assert.equal(sold.earned, 60);
  assert.equal(s.cash, 60);
  assert.equal(s.bag.length, 0);

  // Golden log value check
  addLogToBag(s, 0, true, 1);
  const gSold = sellAllLogs(s);
  assert.equal(gSold.earned, 30);
});

// 3. Upgrade purchases & rejection when unaffordable
test("Upgrade purchases deduct exact cost and reject when unaffordable", () => {
  const s = createInitialState();
  s.cash = 50;
  assert.equal(canAfford(s, "axe"), false);
  const fail = buyUpgrade(s, "axe");
  assert.equal(fail.ok, false);
  assert.equal(s.cash, 50);

  s.cash = 65;
  assert.equal(canAfford(s, "axe"), true);
  const ok = buyUpgrade(s, "axe");
  assert.equal(ok.ok, true);
  assert.equal(s.axeLevel, 1);
  assert.equal(s.cash, 0);
  assert.equal(getAxe(s).name, "Iron Axe");
});

// 4. All 5 zones unlock & passive income sanity
test("All 5 forest zones unlock and passive income is finite & positive", () => {
  const s = createInitialState();
  s.cash = 100_000_000;
  for (let i = 1; i < ZONES.length; i++) {
    const res = buyUpgrade(s, "zone:" + i);
    assert.equal(res.ok, true);
    assert.equal(s.unlockedZones[i], true);
  }
  assert.equal(getHighestUnlockedZone(s).id, 4);

  assert.equal(buyUpgrade(s, "helper").ok, true);
  assert.equal(buyUpgrade(s, "truck").ok, true);
  assert.equal(buyUpgrade(s, "drone").ok, true);
  const pps = getPassiveIncomePerSec(s);
  assert.ok(Number.isFinite(pps) && pps > 0, "Passive income should be positive finite");
});

// 5. Prestige doubles multiplier
test("Prestige requires $1B and grants 2x forever cash multiplier", () => {
  const s = createInitialState();
  assert.equal(applyPrestige(s).ok, false);
  awardCash(s, BILLION);
  assert.equal(s.billionReached, true);
  const p = applyPrestige(s);
  assert.equal(p.ok, true);
  assert.equal(p.state.prestigeCount, 1);
  assert.equal(p.state.prestigeMult, 2);
  assert.equal(getLogSellValue(p.state, 0, false), 12);
});

// 6. Save/load round-trip & malformed JSON fallback
test("Save/load round-trip preserves state and handles malformed saves safely", () => {
  const s = createInitialState();
  s.cash = 123456;
  s.axeLevel = 3;
  s.unlockedZones[1] = true;
  addLogToBag(s, 1, true, 2);
  const raw = serializeState(s);
  const restored = deserializeState(raw);
  assert.equal(restored.cash, 123456);
  assert.equal(restored.axeLevel, 3);
  assert.equal(restored.unlockedZones[1], true);
  assert.equal(restored.bag.length, 2);
  assert.equal(restored.bag[0].golden, true);

  // Malformed save fallback
  const bad1 = deserializeState("{not valid json!!!");
  assert.equal(bad1.cash, 0);
  const bad2 = deserializeState(JSON.stringify({ cash: "NaN", axeLevel: 999, unlockedZones: "nope" }));
  assert.equal(bad2.cash, 0);
  assert.equal(bad2.axeLevel, AXES.length - 1);
  assert.equal(bad2.unlockedZones[0], true);
});

// 7. World simulation sanity (chopping, tree fall, regrow, helpers, truck, drone)
test("GameWorld steps cleanly with helpers, truck, drone, and zero NaN", () => {
  const s = createInitialState();
  s.cash = 100_000;
  buyUpgrade(s, "helper");
  buyUpgrade(s, "truck");
  buyUpgrade(s, "drone");
  const w = new GameWorld(s);
  // Find first living tree in zone 0 and move player right next to it
  const tree = w.trees.find((t) => t.zoneId === 0 && t.state === "alive");
  assert.ok(tree, "Zone 0 must have trees");
  w.player.x = tree.x - 1.5;
  w.player.z = tree.z;
  for (let i = 0; i < 120; i++) {
    w.step(0.05, { chop: true });
  }
  assert.ok(s.stats.treesChopped >= 1, "Player should chop at least 1 tree");
  assert.ok(Number.isFinite(w.player.x) && Number.isFinite(w.player.z));
  assert.ok(Number.isFinite(s.cash));
});

// 8. Full Economy Pacing Simulation ($0 -> $1,000,000,000)
let simMinutes = 0;
let simUpgradesBought = 0;
test("Economy pacing simulation reaches $1,000,000,000 smoothly in ~8-20 minutes of active play", () => {
  const s = createInitialState();
  let tSec = 0;
  const dt = 0.5; // 0.5s simulation ticks
  let chopAccum = 0;
  let maxSimSec = 35 * 60; // 35 min ceiling

  const upgradeOrder = () => {
    const candidates = ["zone:1", "zone:2", "zone:3", "zone:4", "axe", "mill", "bag", "helper", "truck", "drone", "autoSell", "boots"];
    let best = null;
    let bestCost = Infinity;
    for (const k of candidates) {
      if (canAfford(s, k)) {
        // Prioritize unlocking new zones immediately when affordable!
        if (k.startsWith("zone:")) return k;
        if (k === "autoSell") return k;
        const c = k === "axe" ? AXES[s.axeLevel + 1].cost
          : k === "mill" ? MILLS[s.millLevel + 1].cost
          : k === "bag" ? BAGS[s.bagLevel + 1].cost
          : k === "boots" ? BOOTS[s.bootsLevel + 1].cost
          : k === "helper" ? HELPER_COSTS[s.helperCount]
          : k === "truck" ? TRUCK_TIERS[s.truckLevel + 1].cost
          : DRONE_TIERS[s.droneLevel + 1].cost;
        if (c < bestCost) {
          bestCost = c;
          best = k;
        }
      }
    }
    return best;
  };

  while (s.cash < BILLION && tSec < maxSimSec) {
    tSec += dt;
    // Active chopping in highest unlocked zone
    const zone = getHighestUnlockedZone(s);
    const axe = getAxe(s);
    const hitsNeeded = Math.ceil(zone.treeHp / axe.damage);
    const timePerTree = hitsNeeded * axe.swingTime + 0.85; // includes walking to next tree
    chopAccum += dt / timePerTree;
    while (chopAccum >= 1) {
      chopAccum -= 1;
      const isGold = (s.stats.treesChopped % 12) === 0;
      s.stats.treesChopped += 1;
      addLogToBag(s, zone.id, isGold, zone.logsPerTree);
    }

    // Sell when bag is >= 70% full (with realistic run-back overhead factored in)
    if (s.bag.length >= Math.max(4, Math.floor(getBagCapacity(s) * 0.7))) {
      sellAllLogs(s);
      tSec += 2.2 / BOOTS[s.bootsLevel].mult;
    }

    // Passive income
    const pps = getPassiveIncomePerSec(s);
    if (pps > 0) awardCash(s, pps * dt);

    // Buy upgrades as they become affordable
    let nextUpg = upgradeOrder();
    while (nextUpg && s.cash < BILLION) {
      buyUpgrade(s, nextUpg);
      simUpgradesBought++;
      nextUpg = upgradeOrder();
    }
  }

  simMinutes = tSec / 60;
  console.log(`    -> Reached ${formatMoney(s.cash)} in ${simMinutes.toFixed(1)} simulated minutes (${simUpgradesBought} upgrades, ${s.stats.treesChopped} trees chopped, passive ${formatMoney(getPassiveIncomePerSec(s))}/s)`);
  assert.ok(s.cash >= BILLION, "Simulated player must reach $1B");
  assert.ok(simMinutes >= 5 && simMinutes <= 25, `Expected 5-25 min active climb, got ${simMinutes.toFixed(1)}m`);
});


// 9. First-person camera basis & non-inverted mouse look (UP/DOWN/RIGHT/LEFT)
test("First-person camera basis & mouse look UP/DOWN/RIGHT/LEFT are never inverted", () => {
  const yaw0 = 0.25;
  const pitch0 = 0.0;
  const b0 = getCameraBasis(yaw0, pitch0);

  // RIGHT (dx > 0): dot(dForward, oldRight) > 0
  const rState = applyMouseLook(yaw0, pitch0, 40, 0, 1.0, false);
  const bR = getCameraBasis(rState.yaw, rState.pitch);
  const dotRight = (bR.forward[0] - b0.forward[0]) * b0.right[0] + (bR.forward[2] - b0.forward[2]) * b0.right[2];
  assert.ok(dotRight > 0, "Mouse RIGHT must turn RIGHT (dot > 0)");

  // LEFT (dx < 0): dot(dForward, oldRight) < 0
  const lState = applyMouseLook(yaw0, pitch0, -40, 0, 1.0, false);
  const bL = getCameraBasis(lState.yaw, lState.pitch);
  const dotLeft = (bL.forward[0] - b0.forward[0]) * b0.right[0] + (bL.forward[2] - b0.forward[2]) * b0.right[2];
  assert.ok(dotLeft < 0, "Mouse LEFT must turn LEFT (dot < 0)");

  // UP (dy < 0 in screen coords): pitch increases, forward.y increases
  const uState = applyMouseLook(yaw0, pitch0, 0, -40, 1.0, false);
  assert.ok(uState.pitch > pitch0, "Mouse UP must increase pitch");
  assert.ok(getCameraBasis(uState.yaw, uState.pitch).forward[1] > b0.forward[1]);

  // DOWN (dy > 0 in screen coords): pitch decreases, forward.y decreases
  const dState = applyMouseLook(yaw0, pitch0, 0, 40, 1.0, false);
  assert.ok(dState.pitch < pitch0, "Mouse DOWN must decrease pitch");
  assert.ok(getCameraBasis(dState.yaw, dState.pitch).forward[1] < b0.forward[1]);

  // Invert Y flips vertical direction cleanly
  const invU = applyMouseLook(yaw0, pitch0, 0, -40, 1.0, true);
  assert.ok(invU.pitch < pitch0, "Invert Y flips vertical look");
});

// 10. Camera-relative WASD movement & 1st/3rd person settings persistence
test("Camera-relative WASD movement and 1st/3rd person setting round-trip", () => {
  // At yaw = 0, forward is -Z, right is +X
  const fwd = getCameraRelativeMove(0, 1, 0);
  assert.ok(Math.abs(fwd.x) < 1e-6 && fwd.z < -0.99);
  const right = getCameraRelativeMove(0, 0, 1);
  assert.ok(right.x > 0.99 && Math.abs(right.z) < 1e-6);

  // Default cameraMode is "first" and persists when toggled to "third"
  const s = createInitialState();
  assert.equal(s.settings.cameraMode, "first");
  s.settings.cameraMode = "third";
  s.settings.mouseSensitivity = 1.6;
  s.settings.invertY = true;
  const restored = deserializeState(serializeState(s));
  assert.equal(restored.settings.cameraMode, "third");
  assert.equal(restored.settings.mouseSensitivity, 1.6);
  assert.equal(restored.settings.invertY, true);
});

console.log(`ALL ${passed} TESTS PASSED!`);
