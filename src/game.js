// Timber Billionaire v2 — Main Game Controller (First-Person Default, Smooth Mouse Look, Detailed World)

import { SoundEngine } from "./audio.js";
import { applyMouseLook, getCameraBasis, getCameraRelativeMove } from "./camera.js";
import {
  AUTO_SELLER_COST,
  AXES,
  BAGS,
  BILLION,
  BOOTS,
  DRONE_TIERS,
  formatMoney,
  formatTime,
  HELPER_COSTS,
  MILLS,
  SAVE_KEY,
  SELL_PAD_POS,
  TRUCK_TIERS,
  UPGRADE_PAD_POS,
  ZONES
} from "./data.js";
import {
  applyPrestige,
  buyUpgrade,
  canAfford,
  createInitialState,
  deserializeState,
  getAxe,
  getBagCapacity,
  getBagValue,
  getLogSellValue,
  getPassiveIncomePerSec,
  hasAnyAffordableUpgrade,
  serializeState
} from "./economy.js";
import { Renderer3D } from "./renderer.js";
import { GameWorld } from "./world.js";

const canvas = document.getElementById("game-canvas");
const worldLabelsEl = document.getElementById("world-labels");
const confettiCanvas = document.getElementById("confetti-canvas");
const hudEl = document.getElementById("hud");
const titleScreenEl = document.getElementById("title-screen");
const shopModalEl = document.getElementById("shop-modal");
const pauseModalEl = document.getElementById("pause-modal");
const billionModalEl = document.getElementById("billion-modal");
const touchStickEl = document.getElementById("touch-stick");
const touchKnobEl = document.getElementById("touch-knob");
const contextBarEl = document.getElementById("context-bar");
const contextBtnEl = document.getElementById("btn-context");

const fpCrosshairWrapEl = document.getElementById("fp-crosshair-wrap");
const fpCrosshairEl = document.getElementById("fp-crosshair");
const fpTargetEl = document.getElementById("fp-target");
const fpTargetNameEl = document.getElementById("fp-target-name");
const fpTargetFillEl = document.getElementById("fp-target-fill");
const fpTargetValEl = document.getElementById("fp-target-val");

const hudCashEl = document.getElementById("hud-cash");
const hudRateEl = document.getElementById("hud-rate");
const hudBagEl = document.getElementById("hud-bag");
const hudBagPillEl = document.getElementById("hud-bag-pill");
const hudPrestigeEl = document.getElementById("hud-prestige");
const hudGoalTextEl = document.getElementById("hud-goal-text");
const hudGoalFillEl = document.getElementById("hud-goal-fill");
const shopDotEl = document.getElementById("shop-dot");
const shopCashEl = document.getElementById("shop-cash");
const shopListEl = document.getElementById("shop-list");

const sound = new SoundEngine();
const renderer = new Renderer3D(canvas);

function loadSavedState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { state: deserializeState(raw), hasSave: true };
  } catch {
    // ignore storage errors
  }
  return { state: createInitialState(), hasSave: false };
}

const loaded = loadSavedState();
let state = loaded.state;
let hasSave = loaded.hasSave;
let started = false;
let paused = false;
let shopOpen = false;
let activeShopTab = "tools";
let resetConfirm = false;
let contextAction = null;

const floatingPops = [];
const confettiPieces = [];
let confettiActive = false;

function spawnFloatText(wx, wy, wz, text, golden = false) {
  const el = document.createElement("div");
  el.className = "float-pop" + (golden ? " golden" : "");
  el.textContent = text;
  worldLabelsEl.appendChild(el);
  floatingPops.push({ el, wx, wy, wz, age: 0, maxAge: 1.15 });
}

function handleWorldEvent(type, payload) {
  if (type === "chop") {
    sound.playChop();
  } else if (type === "treeFall") {
    sound.playTreeFall(payload.golden);
    if (payload.golden) {
      spawnFloatText(payload.tree.x, 2.8, payload.tree.z, "✨ GOLDEN 5×!", true);
    }
  } else if (type === "pickup") {
    sound.playPickup(payload.golden);
  } else if (type === "sell") {
    sound.playSell(payload.soldCount);
    spawnFloatText(payload.x, payload.y + 1.1, payload.z, "+" + formatMoney(payload.earned), payload.earned >= 10000);
    saveNow();
  } else if (type === "autoSell") {
    sound.playSell(1);
    spawnFloatText(payload.x, payload.y, payload.z, "+" + formatMoney(payload.earned), payload.golden);
  } else if (type === "enterUpgradePad") {
    if (started && !shopOpen && !paused) openShop();
  } else if (type === "billion") {
    triggerBillionCelebration();
  }
}

let world = new GameWorld(state, handleWorldEvent);
sound.setMuted(state.settings.muted);
renderer.setQuality(state.settings.quality);
renderer.setCameraMode(state.settings.cameraMode || "first");

if (hasSave && (state.lifetimeEarned > 0 || state.stats.treesChopped > 0)) {
  document.getElementById("btn-continue").classList.remove("hidden");
}

function saveNow() {
  try {
    localStorage.setItem(SAVE_KEY, serializeState(state));
  } catch {
    // ignore
  }
}

// Persistent world badges
const padSellEl = document.createElement("div");
padSellEl.className = "world-badge badge-sell";
padSellEl.textContent = "💰 SELL PAD";
worldLabelsEl.appendChild(padSellEl);

const padUpgEl = document.createElement("div");
padUpgEl.className = "world-badge badge-upgrade";
padUpgEl.textContent = "🛒 UPGRADES";
worldLabelsEl.appendChild(padUpgEl);

const gateEls = {};
for (let i = 1; i < ZONES.length; i++) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "world-badge badge-gate";
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    attemptBuy("zone:" + i);
  });
  worldLabelsEl.appendChild(el);
  gateEls[i] = el;
}

const treeHpPool = [];

// Input state
const keys = new Set();
let touchVec = { x: 0, z: 0 };
let stickActive = false;
let stickPointerId = null;
let leftMouseHeld = false;
let rightDragActive = false;
let lastMouseX = null;
let lastMouseY = null;
let touchLookId = null;
let touchLookLastX = 0;
let touchLookLastY = 0;

function isTouchDevice() {
  return "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 720;
}

function updateTouchStickVisibility() {
  if (started && !shopOpen && !paused && isTouchDevice()) {
    touchStickEl.classList.remove("hidden");
  } else {
    touchStickEl.classList.add("hidden");
  }
}

function updateCrosshairVisibility() {
  const show = started && !shopOpen && !paused && renderer.cameraMode === "first";
  fpCrosshairWrapEl.classList.toggle("hidden", !show);
}

function applyLookDelta(dx, dy) {
  const next = applyMouseLook(
    renderer.fpYaw,
    renderer.fpPitch,
    dx,
    dy,
    state.settings.mouseSensitivity ?? 1.0,
    Boolean(state.settings.invertY)
  );
  renderer.fpYaw = next.yaw;
  renderer.fpPitch = next.pitch;
}

function toggleCameraMode() {
  const nextMode = renderer.cameraMode === "first" ? "third" : "first";
  state.settings.cameraMode = nextMode;
  renderer.setCameraMode(nextMode);
  if (nextMode === "third" && document.pointerLockElement === canvas) {
    document.exitPointerLock?.();
  }
  syncSettingsButtons();
  updateCrosshairVisibility();
  saveNow();
}

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (!started) return;
  if (k === "v") {
    toggleCameraMode();
  } else if (k === "u") {
    if (shopOpen) closeShop();
    else openShop();
  } else if (k === "escape" || k === "p") {
    if (shopOpen) closeShop();
    else if (paused) closePause();
    else openPause();
  } else if (k === "+" || k === "=") {
    renderer.zoom(-2.5);
  } else if (k === "-" || k === "_") {
    renderer.zoom(2.5);
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener("pointerdown", (e) => {
  if (!started || shopOpen || paused) return;
  sound.unlock();

  if (e.pointerType === "touch") {
    touchLookId = e.pointerId;
    touchLookLastX = e.clientX;
    touchLookLastY = e.clientY;
    return;
  }

  if (e.button === 2) {
    rightDragActive = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    return;
  }

  if (renderer.cameraMode === "first") {
    leftMouseHeld = true;
    // Request Pointer Lock smoothly if supported & not already locked
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch {}
    }
  } else {
    // 3rd-person click-to-walk & chop
    const hit = renderer.screenToGround(e.clientX, e.clientY);
    if (!hit) return;
    const tree = world.findTreeAtPoint(hit.x, hit.z, 2.8);
    if (tree) world.setMoveTarget(tree.x, tree.z, tree.id);
    else world.setMoveTarget(hit.x, hit.z, null);
  }
});

window.addEventListener("pointermove", (e) => {
  if (!started || shopOpen || paused) return;

  if (e.pointerType === "touch") {
    if (e.pointerId === touchLookId) {
      const dx = e.clientX - touchLookLastX;
      const dy = e.clientY - touchLookLastY;
      touchLookLastX = e.clientX;
      touchLookLastY = e.clientY;
      applyLookDelta(dx * 1.4, dy * 1.4);
    }
    return;
  }

  if (renderer.cameraMode === "first") {
    if (document.pointerLockElement === canvas) {
      applyLookDelta(e.movementX || 0, e.movementY || 0);
    } else if (e.target === canvas) {
      // Instant no-drag hover mouse look when unlocked!
      if (lastMouseX !== null && lastMouseY !== null) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        if (Math.abs(dx) < 160 && Math.abs(dy) < 160) {
          applyLookDelta(dx, dy);
        }
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  } else if (rightDragActive) {
    const dx = e.clientX - (lastMouseX ?? e.clientX);
    lastMouseX = e.clientX;
    renderer.orbit(dx * 0.008);
  }
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerType === "touch" && e.pointerId === touchLookId) {
    touchLookId = null;
  }
  if (e.button === 0) leftMouseHeld = false;
  if (e.button === 2) rightDragActive = false;
});

canvas.addEventListener("pointerleave", () => {
  lastMouseX = null;
  lastMouseY = null;
});

canvas.addEventListener("wheel", (e) => {
  if (!started || shopOpen || paused) return;
  if (renderer.cameraMode === "third") {
    renderer.zoom(e.deltaY > 0 ? 1.8 : -1.8);
  }
}, { passive: true });

// Virtual Thumbstick
touchStickEl.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  sound.unlock();
  stickActive = true;
  stickPointerId = e.pointerId;
  touchStickEl.setPointerCapture(e.pointerId);
  updateStickFromEvent(e);
});

touchStickEl.addEventListener("pointermove", (e) => {
  if (!stickActive || e.pointerId !== stickPointerId) return;
  updateStickFromEvent(e);
});

function endStick() {
  stickActive = false;
  stickPointerId = null;
  touchVec = { x: 0, z: 0 };
  touchKnobEl.style.transform = "translate(0px, 0px)";
}

touchStickEl.addEventListener("pointerup", endStick);
touchStickEl.addEventListener("pointercancel", endStick);

function updateStickFromEvent(e) {
  const rect = touchStickEl.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = rect.width * 0.36;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > maxR) {
    dx = (dx / d) * maxR;
    dy = (dy / d) * maxR;
  }
  touchKnobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  // Up on stick = forward (+1), right on stick = right (+1)
  touchVec = { x: dx / maxR, z: -dy / maxR };
}

// Shop & Upgrades
function attemptBuy(kind) {
  const res = buyUpgrade(state, kind);
  if (!res.ok) return false;
  if (kind.startsWith("zone:")) {
    sound.playUnlock();
    const zIdx = Number(kind.slice(5));
    spawnFloatText(world.player.x, 3.0, world.player.z, "🔓 " + ZONES[zIdx].shortName + "!", true);
  } else {
    sound.playBuy();
  }
  world.syncHelpers();
  saveNow();
  renderShop();
  updateHud();
  return true;
}

function openShop(tab = activeShopTab) {
  activeShopTab = tab;
  shopOpen = true;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  shopModalEl.classList.remove("hidden");
  updateTouchStickVisibility();
  updateCrosshairVisibility();
  renderShop();
}

function closeShop() {
  shopOpen = false;
  lastMouseX = null;
  lastMouseY = null;
  shopModalEl.classList.add("hidden");
  updateTouchStickVisibility();
  updateCrosshairVisibility();
}

function renderShop() {
  shopCashEl.textContent = formatMoney(state.cash);
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === activeShopTab);
  });

  const items = [];
  if (activeShopTab === "tools") {
    const nextAxe = AXES[state.axeLevel + 1];
    const curAxe = getAxe(state);
    items.push({
      title: `🪓 ${curAxe.name} (Tier ${state.axeLevel + 1}/${AXES.length})`,
      desc: nextAxe ? `Next: ${nextAxe.name} — ${nextAxe.damage} dmg/hit, faster swing!` : "Maxed Cosmic Plasma Saw!",
      kind: "axe",
      cost: nextAxe ? nextAxe.cost : null
    });

    const curBag = BAGS[state.bagLevel];
    const nextBag = BAGS[state.bagLevel + 1];
    items.push({
      title: `🎒 ${curBag.name} (${curBag.capacity} logs)`,
      desc: nextBag ? `Next: ${nextBag.name} — carry ${nextBag.capacity.toLocaleString()} logs!` : "Maxed Billionaire Vault!",
      kind: "bag",
      cost: nextBag ? nextBag.cost : null
    });

    const curBoots = BOOTS[state.bootsLevel];
    const nextBoots = BOOTS[state.bootsLevel + 1];
    items.push({
      title: `👟 ${curBoots.name} (${curBoots.mult.toFixed(2)}× speed)`,
      desc: nextBoots ? `Next: ${nextBoots.name} — ${nextBoots.mult.toFixed(2)}× run speed!` : "Maxed Golden Dashers!",
      kind: "boots",
      cost: nextBoots ? nextBoots.cost : null
    });
  } else if (activeShopTab === "helpers") {
    const nextHelperCost = state.helperCount < HELPER_COSTS.length ? HELPER_COSTS[state.helperCount] : null;
    items.push({
      title: `🧑‍🌾 Woodcutter Helpers (${state.helperCount}/${HELPER_COSTS.length})`,
      desc: "3D flannel buddies chop trees & haul logs to your sawmill for steady $/sec!",
      kind: "helper",
      cost: nextHelperCost
    });

    const curTruck = TRUCK_TIERS[state.truckLevel];
    const nextTruck = TRUCK_TIERS[state.truckLevel + 1];
    items.push({
      title: `🚜 Log Truck (${curTruck.name})`,
      desc: nextTruck ? `Next: ${nextTruck.name} — drives forest loop hauling massive log loads!` : "Maxed Golden Express Rig!",
      kind: "truck",
      cost: nextTruck ? nextTruck.cost : null
    });

    const curDrone = DRONE_TIERS[state.droneLevel];
    const nextDrone = DRONE_TIERS[state.droneLevel + 1];
    items.push({
      title: `🛸 Golden Harvest Drone (${curDrone.name})`,
      desc: nextDrone ? `Next: ${nextDrone.name} — hovers near you zapping trees with golden beams!` : "Maxed Golden Star Drone!",
      kind: "drone",
      cost: nextDrone ? nextDrone.cost : null
    });

    items.push({
      title: `⚡ Auto-Seller Beam (${state.autoSellerOwned ? "OWNED" : "Locked"})`,
      desc: "Teleports chopped logs straight into the Sawmill automatically!",
      kind: "autoSell",
      cost: state.autoSellerOwned ? null : AUTO_SELLER_COST
    });
  } else if (activeShopTab === "mill") {
    const curMill = MILLS[state.millLevel];
    const nextMill = MILLS[state.millLevel + 1];
    items.push({
      title: `⚙️ ${curMill.name} (${curMill.mult}× Log Value)`,
      desc: nextMill
        ? `Next: ${nextMill.name} — ${nextMill.mult}× cash on every log + upgrades your 3D Sawmill!`
        : "Maxed Royal Mega-Mill (30× Log Value)!",
      kind: "mill",
      cost: nextMill ? nextMill.cost : null
    });
  } else if (activeShopTab === "zones") {
    for (const z of ZONES) {
      const unlocked = state.unlockedZones[z.id];
      items.push({
        title: `🌲 ${z.name}`,
        desc: `Base ${formatMoney(z.baseLogValue)}/log • ${z.logsPerTree} logs/tree • ${unlocked ? "Unlocked" : "Locked"}`,
        kind: "zone:" + z.id,
        cost: unlocked ? null : z.cost,
        warpZoneId: unlocked ? z.id : null
      });
    }
  }

  shopListEl.innerHTML = "";
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "shop-item";
    const info = document.createElement("div");
    info.className = "shop-item-info";
    const t = document.createElement("div");
    t.className = "shop-item-title";
    t.textContent = item.title;
    const d = document.createElement("div");
    d.className = "shop-item-desc";
    d.textContent = item.desc;
    info.append(t, d);

    const btn = document.createElement("button");
    btn.type = "button";
    if (item.warpZoneId !== undefined && item.warpZoneId !== null) {
      btn.className = "buy-btn warp-btn";
      btn.textContent = "Go Here";
      btn.addEventListener("click", () => {
        world.teleportToZone(item.warpZoneId);
        closeShop();
      });
    } else if (item.cost === null) {
      btn.className = "buy-btn maxed";
      btn.textContent = "MAX";
    } else {
      const afford = canAfford(state, item.kind);
      btn.className = "buy-btn" + (afford ? "" : " disabled");
      btn.textContent = "+Buy " + formatMoney(item.cost);
      btn.disabled = !afford;
      btn.addEventListener("click", () => attemptBuy(item.kind));
    }

    row.append(info, btn);
    shopListEl.appendChild(row);
  }
}

function computeGoalPercent(cash) {
  if (cash <= 0) return 0;
  if (cash >= BILLION) return 100;
  const logMin = 1.5;
  const logMax = 9.0;
  const pct = ((Math.log10(Math.max(1, cash)) - logMin) / (logMax - logMin)) * 100;
  return Math.max(1, Math.min(99.5, pct));
}

function updateHud() {
  hudCashEl.textContent = formatMoney(state.cash);
  const rate = getPassiveIncomePerSec(state);
  hudRateEl.textContent = "+" + formatMoney(rate) + "/s";
  const cap = getBagCapacity(state);
  hudBagEl.textContent = `${state.bag.length}/${cap}`;
  hudBagPillEl.classList.toggle("full", state.bag.length >= cap && !(state.autoSellerOwned && state.autoSellerEnabled));

  if (state.prestigeMult > 1) {
    hudPrestigeEl.textContent = `${state.prestigeMult}×`;
    hudPrestigeEl.classList.remove("hidden");
  } else {
    hudPrestigeEl.classList.add("hidden");
  }

  hudGoalTextEl.textContent = `${formatMoney(state.cash)} / $1.00B`;
  hudGoalFillEl.style.width = computeGoalPercent(state.cash).toFixed(1) + "%";
  shopDotEl.classList.toggle("hidden", !hasAnyAffordableUpgrade(state));

  const bagVal = getBagValue(state);
  if (world.player.nearGateZoneId !== null) {
    const z = ZONES[world.player.nearGateZoneId];
    const ok = canAfford(state, "zone:" + z.id);
    contextBtnEl.textContent = ok
      ? `🔓 Unlock ${z.shortName} (${formatMoney(z.cost)})`
      : `🔒 ${z.shortName} — Need ${formatMoney(z.cost)}`;
    contextAction = () => attemptBuy("zone:" + z.id);
    contextBarEl.classList.remove("hidden");
  } else if (state.bag.length > 0 && (world.player.onSellPad || Math.hypot(world.player.x - SELL_PAD_POS.x, world.player.z - SELL_PAD_POS.z) < 8.5)) {
    contextBtnEl.textContent = `💰 Sell ${state.bag.length} Logs (+${formatMoney(bagVal)})`;
    contextAction = () => world.triggerSell();
    contextBarEl.classList.remove("hidden");
  } else if (state.bag.length >= cap && !(state.autoSellerOwned && state.autoSellerEnabled)) {
    contextBtnEl.textContent = `🪵 Bag Full! Return to Sawmill (+${formatMoney(bagVal)})`;
    contextAction = () => {
      world.player.x = 0;
      world.player.z = 0.2;
      world.player.moveTarget = null;
    };
    contextBarEl.classList.remove("hidden");
  } else {
    contextAction = null;
    contextBarEl.classList.add("hidden");
  }
}

function updateCrosshairTarget(aimedTree) {
  if (renderer.cameraMode !== "first" || !started || shopOpen || paused) return;
  if (aimedTree) {
    fpCrosshairEl.classList.add("targeted");
    fpTargetEl.classList.remove("hidden");
    const zone = ZONES[aimedTree.zoneId];
    const label = aimedTree.golden ? `✨ Golden ${zone.shortName} Tree` : `${zone.shortName} Tree`;
    fpTargetNameEl.textContent = label;
    fpTargetFillEl.style.width = Math.max(0, Math.min(100, (aimedTree.hp / aimedTree.maxHp) * 100)).toFixed(0) + "%";
    const val = getLogSellValue(state, aimedTree.zoneId, aimedTree.golden);
    fpTargetValEl.textContent = `${formatMoney(val)}/log • ${zone.logsPerTree} logs`;
  } else {
    fpCrosshairEl.classList.remove("targeted");
    fpTargetEl.classList.add("hidden");
  }
}

function updateWorldLabels(dt) {
  const showWorldLabels = started && !shopOpen && !paused;
  worldLabelsEl.classList.toggle("hidden", !showWorldLabels);
  if (!showWorldLabels) return;

  const hudSafeTop = window.innerWidth <= 720 ? 115 : 80;
  const placeBadge = (el, wx, wy, wz) => {
    const p = renderer.projectToScreen(wx, wy, wz);
    if (!p.visible || p.y < hudSafeTop || p.x < 56 || p.x > renderer.width - 56) {
      el.style.display = "none";
      return;
    }
    el.style.display = "block";
    el.style.left = p.x.toFixed(1) + "px";
    el.style.top = p.y.toFixed(1) + "px";
  };

  placeBadge(padSellEl, SELL_PAD_POS.x, 1.4, SELL_PAD_POS.z);
  placeBadge(padUpgEl, UPGRADE_PAD_POS.x, 1.4, UPGRADE_PAD_POS.z);

  for (let i = 1; i < ZONES.length; i++) {
    const el = gateEls[i];
    const z = ZONES[i];
    if (state.unlockedZones[i] || !z.gate) {
      el.style.display = "none";
      continue;
    }
    const afford = canAfford(state, "zone:" + i);
    el.classList.toggle("affordable", afford);
    el.textContent = `🔒 ${z.shortName} • ${formatMoney(z.cost)}`;
    placeBadge(el, z.gate.x, 5.2, z.gate.z);
  }

  let hpIdx = 0;
  for (let i = 0; i < world.trees.length; i++) {
    const t = world.trees[i];
    if (t.state !== "alive" || t.hp >= t.maxHp) continue;
    const p = renderer.projectToScreen(t.x, 4.4 * t.scale, t.z);
    if (!p.visible || p.y < hudSafeTop) continue;
    let bar = treeHpPool[hpIdx];
    if (!bar) {
      const wrap = document.createElement("div");
      wrap.className = "tree-hp";
      const fill = document.createElement("div");
      fill.className = "tree-hp-fill";
      wrap.appendChild(fill);
      worldLabelsEl.appendChild(wrap);
      bar = { wrap, fill };
      treeHpPool.push(bar);
    }
    bar.wrap.style.display = "block";
    bar.wrap.style.left = p.x.toFixed(1) + "px";
    bar.wrap.style.top = p.y.toFixed(1) + "px";
    bar.fill.style.width = Math.max(0, Math.min(100, (t.hp / t.maxHp) * 100)).toFixed(0) + "%";
    hpIdx++;
  }
  for (let i = hpIdx; i < treeHpPool.length; i++) {
    treeHpPool[i].wrap.style.display = "none";
  }

  for (let i = floatingPops.length - 1; i >= 0; i--) {
    const fp = floatingPops[i];
    fp.age += dt;
    if (fp.age >= fp.maxAge) {
      fp.el.remove();
      floatingPops.splice(i, 1);
      continue;
    }
    const p = renderer.projectToScreen(fp.wx, fp.wy + fp.age * 2.2, fp.wz);
    if (!p.visible) {
      fp.el.style.display = "none";
      continue;
    }
    fp.el.style.display = "block";
    fp.el.style.left = p.x.toFixed(1) + "px";
    fp.el.style.top = p.y.toFixed(1) + "px";
    fp.el.style.opacity = String(Math.max(0, 1 - fp.age / fp.maxAge));
  }
}

function triggerBillionCelebration() {
  if (state.billionCelebrated) return;
  state.billionCelebrated = true;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  saveNow();
  sound.playBillionFanfare();
  startConfetti();
  const statsEl = document.getElementById("billion-stats");
  statsEl.innerHTML = `
    <div class="stat-box"><div class="stat-label">Trees Chopped</div><div class="stat-val">${state.stats.treesChopped.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-label">Logs Sold</div><div class="stat-val">${state.stats.logsSold.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-label">Golden Trees</div><div class="stat-val">${state.stats.goldenTreesChopped.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-label">Time Played</div><div class="stat-val">${formatTime(state.stats.playTimeSec)}</div></div>
  `;
  billionModalEl.classList.remove("hidden");
}

function startConfetti() {
  confettiActive = true;
  confettiCanvas.classList.remove("hidden");
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
  confettiPieces.length = 0;
  const cols = ["#facc15", "#4ade80", "#38bdf8", "#f472b6", "#fb923c", "#ffffff"];
  for (let i = 0; i < 120; i++) {
    confettiPieces.push({
      x: Math.random() * confettiCanvas.width,
      y: -Math.random() * confettiCanvas.height * 0.6,
      vx: (Math.random() - 0.5) * 140,
      vy: 120 + Math.random() * 200,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 8,
      w: 8 + Math.random() * 8,
      h: 5 + Math.random() * 6,
      color: cols[i % cols.length]
    });
  }
}

function updateConfetti(dt) {
  if (!confettiActive) return;
  const ctx = confettiCanvas.getContext("2d");
  ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  for (let i = 0; i < confettiPieces.length; i++) {
    const c = confettiPieces[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    if (c.y > confettiCanvas.height + 20) {
      c.y = -15;
      c.x = Math.random() * confettiCanvas.width;
    }
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }
}

function syncSettingsButtons() {
  const qLabel = state.settings.quality.charAt(0).toUpperCase() + state.settings.quality.slice(1);
  const camLabel = renderer.cameraMode === "first" ? "1st Person" : "3rd Person";
  document.getElementById("btn-cam").textContent = camLabel;
  document.getElementById("btn-pause-cam").textContent = camLabel;
  document.getElementById("btn-quality").textContent = qLabel;
  document.getElementById("btn-pause-quality").textContent = qLabel;
  document.getElementById("btn-sound").textContent = state.settings.muted ? "🔇" : "🔊";
  document.getElementById("btn-pause-sound").textContent = state.settings.muted ? "OFF" : "ON";
  document.getElementById("btn-autochop").textContent = state.settings.autoChop ? "ON" : "OFF";
  document.getElementById("btn-invert-y").textContent = state.settings.invertY ? "ON" : "OFF";
  const sens = Number(state.settings.mouseSensitivity ?? 1.0);
  document.getElementById("input-sens").value = String(sens);
  document.getElementById("sens-val").textContent = sens.toFixed(1) + "×";
}

function cycleQuality() {
  const order = ["lite", "balanced", "high"];
  const idx = (order.indexOf(state.settings.quality) + 1) % order.length;
  state.settings.quality = order[idx];
  renderer.setQuality(state.settings.quality);
  syncSettingsButtons();
  saveNow();
}

function toggleSound() {
  state.settings.muted = !state.settings.muted;
  sound.setMuted(state.settings.muted);
  syncSettingsButtons();
  saveNow();
}

function openPause() {
  paused = true;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  resetConfirm = false;
  document.getElementById("btn-reset-save").textContent = "🗑️ Reset Save";
  pauseModalEl.classList.remove("hidden");
  updateTouchStickVisibility();
  updateCrosshairVisibility();
}

function closePause() {
  paused = false;
  lastMouseX = null;
  lastMouseY = null;
  pauseModalEl.classList.add("hidden");
  updateTouchStickVisibility();
  updateCrosshairVisibility();
}

function startGame(fresh = false) {
  sound.unlock();
  if (fresh) {
    state = createInitialState();
    world = new GameWorld(state, handleWorldEvent);
    renderer.setCameraMode("first");
    renderer.fpYaw = 0;
    renderer.fpPitch = -0.06;
    saveNow();
  }
  started = true;
  titleScreenEl.classList.add("hidden");
  hudEl.classList.remove("hidden");
  syncSettingsButtons();
  updateHud();
  updateTouchStickVisibility();
  updateCrosshairVisibility();
}

// Wire Buttons
document.getElementById("btn-play").addEventListener("click", () => startGame(hasSave ? false : true));
document.getElementById("btn-continue").addEventListener("click", () => startGame(false));
document.getElementById("btn-cam").addEventListener("click", toggleCameraMode);
document.getElementById("btn-pause-cam").addEventListener("click", toggleCameraMode);
document.getElementById("btn-shop").addEventListener("click", () => (shopOpen ? closeShop() : openShop()));
document.getElementById("btn-close-shop").addEventListener("click", closeShop);
document.getElementById("btn-sound").addEventListener("click", toggleSound);
document.getElementById("btn-pause-sound").addEventListener("click", toggleSound);
document.getElementById("btn-quality").addEventListener("click", cycleQuality);
document.getElementById("btn-pause-quality").addEventListener("click", cycleQuality);
document.getElementById("btn-menu").addEventListener("click", openPause);
document.getElementById("btn-close-pause").addEventListener("click", closePause);
document.getElementById("btn-resume").addEventListener("click", closePause);
document.getElementById("btn-invert-y").addEventListener("click", () => {
  state.settings.invertY = !state.settings.invertY;
  syncSettingsButtons();
  saveNow();
});
document.getElementById("input-sens").addEventListener("input", (e) => {
  state.settings.mouseSensitivity = Number(e.target.value) || 1.0;
  syncSettingsButtons();
  saveNow();
});
document.getElementById("btn-autochop").addEventListener("click", () => {
  state.settings.autoChop = !state.settings.autoChop;
  syncSettingsButtons();
  saveNow();
});
document.getElementById("btn-warp-mill").addEventListener("click", () => {
  world.player.x = 0;
  world.player.z = 2.0;
  world.player.moveTarget = null;
  renderer.fpYaw = 0;
  closePause();
});
document.getElementById("btn-reset-save").addEventListener("click", () => {
  if (!resetConfirm) {
    resetConfirm = true;
    document.getElementById("btn-reset-save").textContent = "⚠️ Tap Again to Reset Everything";
    return;
  }
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  state = createInitialState();
  world = new GameWorld(state, handleWorldEvent);
  renderer.setCameraMode("first");
  renderer.fpYaw = 0;
  renderer.fpPitch = -0.06;
  confettiActive = false;
  confettiCanvas.classList.add("hidden");
  closePause();
  syncSettingsButtons();
  updateHud();
});

contextBtnEl.addEventListener("click", () => {
  if (contextAction) contextAction();
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeShopTab = btn.dataset.tab;
    renderShop();
  });
});

document.getElementById("btn-keep-playing").addEventListener("click", () => {
  billionModalEl.classList.add("hidden");
  confettiActive = false;
  confettiCanvas.classList.add("hidden");
});

document.getElementById("btn-prestige").addEventListener("click", () => {
  const res = applyPrestige(state);
  if (!res.ok) return;
  state = res.state;
  world = new GameWorld(state, handleWorldEvent);
  billionModalEl.classList.add("hidden");
  confettiActive = false;
  confettiCanvas.classList.add("hidden");
  saveNow();
  updateHud();
  sound.playUnlock();
  spawnFloatText(world.player.x, 3.0, world.player.z, `✨ PRESTIGE ${state.prestigeMult}× CASH!`, true);
});

window.addEventListener("resize", () => {
  renderer.resize();
  if (confettiActive) {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  updateTouchStickVisibility();
});

// Main Loop & FPS tracking
let lastTime = performance.now();
let saveTimer = 0;
let hudTimer = 0;
let fpsFrames = 0;
let fpsLast = performance.now();
let currentFps = 60;

function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  fpsFrames++;
  if (now - fpsLast >= 500) {
    currentFps = Math.round((fpsFrames * 1000) / (now - fpsLast));
    fpsFrames = 0;
    fpsLast = now;
  }

  let aimedTree = null;
  if (started && !paused) {
    if (keys.has("q")) renderer.orbit(-dt * 1.9);
    if (keys.has("e")) renderer.orbit(dt * 1.9);

    let forwardInput = touchVec.z;
    let rightInput = touchVec.x;
    if (keys.has("w") || keys.has("arrowup")) forwardInput += 1;
    if (keys.has("s") || keys.has("arrowdown")) forwardInput -= 1;
    if (keys.has("d") || keys.has("arrowright")) rightInput += 1;
    if (keys.has("a") || keys.has("arrowleft")) rightInput -= 1;

    const mv = getCameraRelativeMove(renderer.fpYaw, forwardInput, rightInput);
    const isFP = renderer.cameraMode === "first";
    if (isFP) {
      const eye = [world.player.x, 1.88 + world.player.y, world.player.z];
      const basis = getCameraBasis(renderer.fpYaw, renderer.fpPitch);
      aimedTree = world.findAimedTree(eye, basis.forward, 6.4);
    }

    world.step(dt, {
      moveX: mv.x,
      moveZ: mv.z,
      jump: keys.has(" "),
      chop: leftMouseHeld,
      firstPerson: isFP,
      aimedTreeId: aimedTree ? aimedTree.id : null
    });

    updateCrosshairTarget(aimedTree);

    hudTimer += dt;
    if (hudTimer >= 0.12) {
      hudTimer = 0;
      updateHud();
    }
    saveTimer += dt;
    if (saveTimer >= 5.0) {
      saveTimer = 0;
      saveNow();
    }
  } else {
    world.time += dt;
    world.sawSpin += dt * 4.0;
    world.conveyorOffset = (world.conveyorOffset + dt * 1.5) % 1.0;
    for (const c of world.clouds) {
      c.x += c.speed * dt;
      if (c.x > 80) c.x = -80;
    }
  }

  renderer.updateCamera(world, dt, !started);
  renderer.render(world, started);
  updateWorldLabels(dt);
  updateConfetti(dt);

  requestAnimationFrame(tick);
}

syncSettingsButtons();
renderer.resize();
requestAnimationFrame(tick);

// Clean test & verification hook
window.__TIMBER_GAME__ = {
  getStats: () => ({
    fps: currentFps,
    glErrors: renderer.glErrors,
    vertCount: renderer.mesh.vertCount,
    vmVertCount: renderer.vmMesh.vertCount,
    cash: state.cash,
    bagCount: state.bag.length,
    bagCap: getBagCapacity(state),
    started,
    shopOpen,
    cameraMode: renderer.cameraMode,
    quality: state.settings.quality,
    billionReached: state.billionReached
  }),
  getCamera: () => ({
    mode: renderer.cameraMode,
    yaw: renderer.fpYaw,
    pitch: renderer.fpPitch,
    eye: [...renderer.camEye],
    forward: [...getCameraBasis(renderer.fpYaw, renderer.fpPitch).forward],
    right: [...getCameraBasis(renderer.fpYaw, renderer.fpPitch).right]
  }),
  applyMouseDelta: (dx, dy) => applyLookDelta(dx, dy),
  setLook: (yaw, pitch) => {
    renderer.fpYaw = yaw;
    renderer.fpPitch = pitch;
    renderer.updateCamera(world, 0.016, false);
  },
  setCameraMode: (mode) => {
    state.settings.cameraMode = mode;
    renderer.setCameraMode(mode);
    syncSettingsButtons();
    updateCrosshairVisibility();
  },
  setQuality: (q) => {
    state.settings.quality = q;
    renderer.setQuality(q);
    syncSettingsButtons();
  },
  getState: () => state,
  getWorld: () => world,
  startGame: (fresh = true) => startGame(fresh),
  openShop: (tab = "tools") => openShop(tab),
  closeShop: () => closeShop(),
  triggerSell: () => world.triggerSell(),
  triggerBillion: () => {
    state.cash = BILLION;
    state.billionReached = true;
    state.billionCelebrated = false;
    updateHud();
    triggerBillionCelebration();
  },
  spawnFloat: (x, y, z, text, golden) => spawnFloatText(x, y, z, text, golden)
};
