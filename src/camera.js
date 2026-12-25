// Timber Billionaire v2 — First-Person & Third-Person Camera Math (Zero Inversion)

export const PITCH_MIN = -1.25;
export const PITCH_MAX = 1.25;

export function clampPitch(pitch) {
  return Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch));
}

/**
 * Right-handed WebGL camera basis:
 * - yaw = 0 looks along -Z, with +X to the right and +Y up.
 * - Increasing yaw turns RIGHT.
 * - Increasing pitch looks UP.
 */
export function getCameraBasis(yaw, pitch) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);

  const forward = [sy * cp, sp, -cy * cp];
  const right = [cy, 0, sy];
  const up = [-sy * sp, cp, cy * sp];
  const flatForward = [sy, 0, -cy];
  return { forward, right, up, flatForward };
}

/**
 * Apply raw mouse/pointer delta (dx right+, dy down+ in screen pixels).
 * - Mouse RIGHT (dx > 0) -> turns RIGHT (yaw increases)
 * - Mouse LEFT  (dx < 0) -> turns LEFT  (yaw decreases)
 * - Mouse UP    (dy < 0) -> looks UP    (pitch increases unless invertY)
 * - Mouse DOWN  (dy > 0) -> looks DOWN  (pitch decreases unless invertY)
 */
export function applyMouseLook(yaw, pitch, dx, dy, sensitivity = 1.0, invertY = false) {
  const scale = 0.0028 * Math.max(0.2, Math.min(3.0, Number(sensitivity) || 1.0));
  const nextYaw = yaw + dx * scale;
  const ySign = invertY ? 1 : -1;
  const nextPitch = clampPitch(pitch + dy * scale * ySign);
  return { yaw: nextYaw, pitch: nextPitch };
}

/**
 * Camera-relative horizontal movement from forwardInput (W=+1, S=-1) and rightInput (D=+1, A=-1).
 */
export function getCameraRelativeMove(yaw, forwardInput, rightInput) {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  let mx = sy * forwardInput + cy * rightInput;
  let mz = -cy * forwardInput + sy * rightInput;
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  return { x: mx, z: mz };
}
