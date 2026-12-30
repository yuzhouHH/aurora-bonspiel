// Aurora Bonspiel — curling physics and rules.
// Sheet coordinates are in metres-ish units: x runs from the hack (left)
// toward the house (right), z is lateral, 0 on the centre line. The sheet
// is a little wider and shorter than a real one so a whole end fits a
// desktop screen, but the house keeps its true proportions.

export const SHEET = {
  length: 26,          // drawn sheet, x in [0, 26]
  halfWidth: 4.0,      // z in [-4, 4]
  hackX: 1.2,
  hogX: 17.4,          // far hog line
  teeX: 22.6,          // centre of the house
  backX: 24.45,        // back line
  houseR: 1.83,        // 12-foot ring radius
  stoneR: 0.40,
};

export const TEAMS = [
  { id: 0, name: "Aurora", short: "AUR", color: "#14b8a6", dark: "#0f766e", light: "#5eead4" },
  { id: 1, name: "Ember", short: "EMB", color: "#f0563a", dark: "#c2410c", light: "#fdba74" },
];

const FRICTION = 0.92;        // deceleration of a sliding stone, units/s^2
const SWEEP_FRICTION = 0.76;  // sweeping cuts friction to this fraction
const CURL = 0.052;           // lateral acceleration from rotation
const SWEEP_CURL = 0.52;      // sweeping also straightens the stone
const RESTITUTION = 0.93;     // stone-on-stone bounciness
const STOP_SPEED = 0.035;

// The ice report: conditions change from end to end, the way a real sheet
// speeds up as it is played on and frosts over late at night. Friction and
// curl multipliers feed every simulation, so the aim ghost, Skip's advice
// and Ember's solver all read the same ice the stone will slide on.
export const ICE_CONDITIONS = [
  { id: "standard", name: "Standard ice", friction: 1.0, curl: 1.0,
    note: "true weight, honest curl" },
  { id: "keen", name: "Keen ice", friction: 0.87, curl: 1.18,
    note: "runs fast — ease off the weight, late break" },
  { id: "heavy", name: "Heavy ice", friction: 1.15, curl: 0.8,
    note: "slow and straight — throw it harder" },
  { id: "frosty", name: "Frosty ice", friction: 1.05, curl: 1.32,
    note: "grabby frost — big curl, sweep early" },
];
let ice = ICE_CONDITIONS[0];
export function setIce(condition) {
  ice = typeof condition === "string"
    ? ICE_CONDITIONS.find((c) => c.id === condition) || ICE_CONDITIONS[0]
    : condition;
  return ice;
}
export function getIce() { return ice; }
// Deterministic rotation so a match's ice story is the same every run:
// a fair first end, then the sheet changes character.
export function iceForEnd(end) {
  const order = ["standard", "keen", "standard", "heavy",
    "keen", "frosty", "heavy", "keen", "frosty", "standard", "keen"];
  return ICE_CONDITIONS.find((c) => c.id === order[(end - 1) % order.length]);
}

export function makeStone(team, x, z) {
  return { team, x, z, vx: 0, vz: 0, rot: 0, moving: false, out: false, id: Math.random() };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function distToTee(s) {
  return Math.hypot(s.x - SHEET.teeX, s.z);
}

export function inHouse(s) {
  return !s.out && distToTee(s) - SHEET.stoneR <= SHEET.houseR;
}

export function inFreeGuardZone(s) {
  return !s.out && s.x > SHEET.hogX && s.x < SHEET.teeX && !inHouse(s)
    && Math.abs(s.z) < SHEET.halfWidth;
}

// Stones currently counting, closest first.
export function countingStones(stones) {
  return stones.filter(inHouse).sort((a, b) => distToTee(a) - distToTee(b));
}

// Who scores if the end stopped now: { team, points } or null for a blank.
export function scoreEnd(stones) {
  const counting = countingStones(stones);
  if (!counting.length) return null;
  const team = counting[0].team;
  let points = 0;
  for (const s of counting) {
    if (s.team !== team) break;
    points++;
  }
  return { team, points };
}

// Launch a stone from the hack. angle is radians off the centre line
// (positive aims toward +z), power is launch speed, curlDir is -1/+1 and
// curlAmt 0..1 is how much rotation the thrower put on it.
export function launch(stone, angle, power, curlDir, curlAmt) {
  stone.x = SHEET.hackX;
  stone.z = 0;
  stone.vx = Math.cos(angle) * power;
  stone.vz = Math.sin(angle) * power;
  stone.curlDir = curlDir;
  stone.curlAmt = curlAmt;
  stone.moving = true;
  stone.out = false;
  stone.touched = false;
  stone.sweeping = false;
}

// Advance every stone by dt seconds. `sweeping` says the thrower's team is
// brushing in front of the delivered stone. Returns collision events
// ({x, z, strength}) so the caller can play sounds and spark particles.
export function stepStones(stones, dt, sweeping) {
  const events = [];
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed <= STOP_SPEED) {
      s.vx = 0; s.vz = 0; s.moving = false;
      continue;
    }
    const isDelivered = s.curlDir !== undefined && s.delivered;
    const brush = sweeping && isDelivered;
    const decel = FRICTION * ice.friction * (brush ? SWEEP_FRICTION : 1);
    // Curl grows as the stone slows: the classic late break.
    if (isDelivered && s.curlAmt > 0) {
      const slowFactor = Math.min(1.8, Math.max(0.35, 2.15 - speed * 0.24));
      const lat = s.curlDir * CURL * ice.curl * s.curlAmt * slowFactor
        * (brush ? SWEEP_CURL : 1);
      const px = -s.vz / speed, pz = s.vx / speed; // left of travel
      s.vx += px * lat * dt;
      s.vz += pz * lat * dt;
    }
    const newSpeed = Math.max(0, speed - decel * dt);
    const k = speed > 0 ? newSpeed / speed : 0;
    s.vx *= k; s.vz *= k;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.rot += (s.curlDir || 1) * dt * (0.6 + speed * 0.25);
    if (Math.abs(s.z) > SHEET.halfWidth + 0.15 || s.x - SHEET.stoneR > SHEET.backX + 0.4
        || s.x < -0.5) {
      s.out = true; s.moving = false; s.vx = 0; s.vz = 0;
    }
  }
  // Collisions: equal masses, exchange the normal component of velocity.
  const live = stones.filter((s) => !s.out);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      const minD = SHEET.stoneR * 2;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      const overlap = (minD - d) / 2;
      a.x -= nx * overlap; a.z -= nz * overlap;
      b.x += nx * overlap; b.z += nz * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel <= 0) continue;
      const impulse = (rel * (1 + RESTITUTION)) / 2;
      a.vx -= impulse * nx; a.vz -= impulse * nz;
      b.vx += impulse * nx; b.vz += impulse * nz;
      a.moving = b.moving = true;
      a.touched = b.touched = true;
      // A struck stone keeps a little of the striker's rotation.
      if (b.curlDir === undefined) { b.curlDir = a.curlDir; b.curlAmt = (a.curlAmt || 0) * 0.4; }
      events.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, strength: rel });
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

// Simulate a whole throw on a copy of the stones. Returns the final stones,
// the delivered stone's path (for aim ghosts) and whether it made contact.
export function simulateThrow(stones, team, angle, power, curlDir, curlAmt, sweepPlan) {
  const sim = cloneStones(stones);
  for (const s of sim) s.delivered = false;
  const thrown = makeStone(team, SHEET.hackX, 0);
  thrown.delivered = true;
  launch(thrown, angle, power, curlDir, curlAmt);
  sim.push(thrown);
  const path = [{ x: thrown.x, z: thrown.z }];
  let contact = false;
  let t = 0;
  const dt = 1 / 120;
  while (anyMoving(sim) && t < 30) {
    const sweeping = sweepPlan ? sweepPlan(thrown, t) : false;
    const events = stepStones(sim, dt, sweeping);
    if (events.length) contact = true;
    t += dt;
    if (path.length < 400 && Math.round(t / dt) % 6 === 0) {
      path.push({ x: thrown.x, z: thrown.z });
    }
  }
  path.push({ x: thrown.x, z: thrown.z });
  return { stones: sim, thrown, path, contact, time: t };
}

// After a throw settles, apply the housekeeping rules to the real stones:
// hog-line violations and stones past the back/side lines come off, and the
// free-guard-zone rule restores guards removed too early.
// `before` is a snapshot from before the throw, `thrownCount` how many
// stones have been delivered this end including this one.
export function settleThrow(stones, thrown, before, thrownCount) {
  const notes = [];
  // Free guard zone: before the sixth stone of the end, an opponent guard
  // in the zone may not be removed from play.
  if (thrownCount <= 5) {
    const removedGuard = before.some((b) => {
      if (b.team === thrown.team || !inFreeGuardZone(b)) return false;
      const now = stones.find((s) => s.id === b.id);
      return !now || now.out;
    });
    if (removedGuard) {
      for (const s of stones) {
        const b = before.find((x) => x.id === s.id);
        if (b) { s.x = b.x; s.z = b.z; s.out = b.out; }
        s.vx = 0; s.vz = 0; s.moving = false;
      }
      thrown.out = true;
      notes.push("free-guard");
      return notes;
    }
  }
  for (const s of stones) {
    if (s.out) continue;
    if (Math.abs(s.z) > SHEET.halfWidth || s.x - SHEET.stoneR > SHEET.backX) {
      s.out = true;
      notes.push(s === thrown ? "thrown-out" : "knocked-out");
    }
  }
  // Hog line: the delivered stone must cross it (touching counts) unless
  // it struck another stone on the way.
  if (!thrown.out && !thrown.touched && thrown.x + SHEET.stoneR < SHEET.hogX) {
    thrown.out = true;
    notes.push("hog");
  }
  return notes;
}

// Launch speed whose stone, unswept and uncurled, stops at distance d.
export function speedForDistance(d) {
  return Math.sqrt(2 * FRICTION * ice.friction * Math.max(0, d));
}
