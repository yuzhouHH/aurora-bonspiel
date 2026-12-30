// Aurora Bonspiel — the Ember skip. She reads the house, picks a shot the
// way a club skip would (guard, draw, freeze, takeout, blank), then solves
// the delivery by simulating candidate throws against the real physics and
// keeping the one whose resting position she likes best. Difficulty is the
// size of the error she adds to her own solution.

import {
  SHEET, TEAMS, simulateThrow, scoreEnd, countingStones, distToTee,
  inHouse, inFreeGuardZone, speedForDistance,
} from "./physics.js";

export const DIFFICULTIES = [
  { id: "club", name: "Club", angleErr: 0.0062, powerErr: 0.16, blurb: "a friendly Tuesday-night skip" },
  { id: "pro", name: "Pro", angleErr: 0.0034, powerErr: 0.09, blurb: "plays the percentages, rarely misses" },
  { id: "champion", name: "Champion", angleErr: 0.0016, powerErr: 0.045, blurb: "a bonspiel finalist; bring your best" },
];

// How much a resting position is worth to `team`. Points that would count
// right now dominate; guards, shot stone and buried stones add flavour.
export function evaluate(stones, team) {
  const live = stones.filter((s) => !s.out);
  const score = scoreEnd(live);
  let value = 0;
  if (score) value += (score.team === team ? 1 : -1) * (6 + score.points * 4.5);
  const counting = countingStones(live);
  if (counting.length) {
    const shot = counting[0];
    value += shot.team === team ? 2.2 : -2.2;
    // A shot stone tucked behind a guard is hard to remove.
    const guarded = live.some((g) => g.team === shot.team && inFreeGuardZone(g)
      && Math.abs(g.z - shot.z) < 0.55 && g.x < shot.x);
    if (guarded) value += shot.team === team ? 1.6 : -1.6;
  }
  for (const s of live) {
    const d = distToTee(s);
    const sign = s.team === team ? 1 : -1;
    if (inHouse(s)) value += sign * Math.max(0, 2.4 - d * 0.9);
    else if (inFreeGuardZone(s)) {
      // Centre guards protect the button; corner guards set up a deuce.
      value += sign * (Math.abs(s.z) < 0.5 ? 1.15 : 0.8);
    }
  }
  return value;
}

function gaussian(rng) {
  let u = 0, v = 0;
  while (!u) u = rng();
  while (!v) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Candidate deliveries aimed near a target point. For each curl direction
// we try a fan of angles and weights around the honest draw weight, plus
// takeout weights when asked, and keep the best resting position.
function solveFor(stones, team, target, opts = {}) {
  const dx = target.x - SHEET.hackX;
  const baseAngle = Math.atan2(target.z, dx);
  const drawSpeed = speedForDistance(Math.hypot(dx, target.z));
  const speeds = opts.takeout
    ? [drawSpeed + 1.1, drawSpeed + 1.7, drawSpeed + 2.4, drawSpeed + 3.2]
    : [drawSpeed - 0.55, drawSpeed - 0.3, drawSpeed - 0.12, drawSpeed,
       drawSpeed + 0.12, drawSpeed + 0.3, drawSpeed + 0.55];
  let best = null;
  for (const curlDir of [1, -1]) {
    for (let ai = -6; ai <= 6; ai++) {
      const angle = baseAngle + ai * 0.0035 - curlDir * 0.016;
      for (const power of speeds) {
        const sim = simulateThrow(stones, team, angle, power, curlDir, 0.75);
        let value = evaluate(sim.stones, team);
        if (opts.prefer) value += opts.prefer(sim);
        if (!best || value > best.value) {
          best = { angle, power, curlDir, curlAmt: 0.75, value, sim };
        }
      }
    }
  }
  return best;
}

// Decide Ember's shot. ctx: { stones, team, hammer, stonesLeft (including
// this one), thrownCount, end, endsTotal, score: [a, b], difficulty, rng }
export function chooseShot(ctx) {
  const { stones, team, hammer, stonesLeft, end, endsTotal, score } = ctx;
  const rng = ctx.rng || Math.random;
  const live = stones.filter((s) => !s.out);
  const counting = countingStones(live);
  const oppCounting = counting.filter((s) => s.team !== team);
  const myCounting = counting.filter((s) => s.team === team);
  const shotStone = counting[0] || null;
  const lastStone = stonesLeft === 1;
  const lateGame = end >= endsTotal - 1;
  const trailing = score[team] < score[1 - team];

  const plans = [];
  const addPlan = (kind, target, opts, label) => plans.push({ kind, target, opts, label });

  if (shotStone && shotStone.team !== team) {
    // Opponent sits shot: hit it, freeze to it, or out-draw it.
    addPlan("takeout", { x: shotStone.x, z: shotStone.z }, { takeout: true },
      "Takeout on the shot stone");
    addPlan("freeze", { x: shotStone.x - 0.85, z: shotStone.z }, {},
      "Freeze to the shot stone");
    if (hammer && lastStone) {
      addPlan("draw", { x: SHEET.teeX, z: 0 }, {}, "Draw for the point");
    }
  }
  if (!counting.length || (shotStone && shotStone.team === team)) {
    if (hammer && !lastStone && stonesLeft > 2) {
      // With hammer, set up a deuce behind a corner guard.
      addPlan("guard", { x: SHEET.hogX + 1.5, z: 1.15 }, {}, "Corner guard");
      addPlan("guard", { x: SHEET.hogX + 1.5, z: -1.15 }, {}, "Corner guard");
    }
    if (!hammer && stonesLeft > 2) {
      // Without hammer, steal one behind a centre guard.
      addPlan("guard", { x: SHEET.hogX + 1.7, z: 0 }, {}, "Centre guard");
    }
    addPlan("draw", { x: SHEET.teeX, z: 0 }, {}, "Draw to the button");
    addPlan("draw", { x: SHEET.teeX + 0.7, z: 0.55 }, {}, "Draw to the four-foot");
    addPlan("draw", { x: SHEET.teeX + 0.7, z: -0.55 }, {}, "Draw to the four-foot");
  }
  if (hammer && lastStone && myCounting.length && !oppCounting.length
      && !lateGame && !trailing) {
    // Blank the end to keep hammer rather than take a single.
    addPlan("blank", { x: SHEET.teeX + 3.4, z: 0 }, { takeout: true },
      "Blank the end, keep the hammer");
  }
  if (oppCounting.length >= 2 && stonesLeft <= 3) {
    // Damage control: clear the house.
    addPlan("clear", { x: oppCounting[0].x, z: oppCounting[0].z },
      { takeout: true }, "Clear the house");
  }

  let best = null;
  for (const plan of plans) {
    const solved = solveFor(stones, team, plan.target, plan.opts);
    // A blank is only worth it if it really blanks.
    let value = solved.value;
    // Club personalities: Midnight hunts the hit, Glacier plays the
    // percentages behind guards. Style bends plan choice, never physics.
    if (ctx.style === "aggressive"
        && (plan.kind === "takeout" || plan.kind === "clear")) value += 1.3;
    if (ctx.style === "patient"
        && (plan.kind === "guard" || plan.kind === "draw"
          || plan.kind === "freeze")) value += 1.0;
    if (ctx.style === "patient" && plan.kind === "takeout" && !lastStone) {
      value -= 0.7;
    }
    if (plan.kind === "blank") {
      const after = scoreEnd(solved.sim.stones.filter((s) => !s.out));
      value = after ? -50 : 7.5;
    }
    if (!best || value > best.value) best = { ...solved, value, label: plan.label, kind: plan.kind };
  }

  const diff = DIFFICULTIES.find((d) => d.id === ctx.difficulty) || DIFFICULTIES[1];
  return {
    angle: best.angle + gaussian(rng) * diff.angleErr,
    power: Math.max(3.5, best.power + gaussian(rng) * diff.powerErr),
    curlDir: best.curlDir,
    curlAmt: best.curlAmt,
    label: best.label,
    kind: best.kind,
    teamName: TEAMS[team].name,
  };
}
