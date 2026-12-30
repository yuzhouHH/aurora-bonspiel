// Aurora Bonspiel — match flow, input, tutorial and screenshot scenes.
// You skip Aurora (teal) against the Ember club (coral): aim with the
// mouse, set the weight, choose the curl, deliver, then sweep — or don't,
// and let the stone break. Eight stones an end, hammer to the last stone.

import {
  SHEET, TEAMS, makeStone, launch, stepStones, anyMoving, simulateThrow,
  settleThrow, scoreEnd, countingStones, cloneStones, setIce, iceForEnd,
} from "./physics.js";
import { chooseShot, DIFFICULTIES, evaluate } from "./ai.js";
import { drawScene, BUTTONS, MENU, W, H, unpx, unpz } from "./render.js";
import * as sfx from "./audio.js";

const COMMENTARY = {
  drawGood: ["Lovely draw, right on the button.", "Weight is perfect — that one sits shot.",
    "The skip nods. Buried and counting."],
  takeout: ["Granite on granite! The house is cleared.", "A proper takeout, rolled to the wing.",
    "That stone is gone — the crowd loved it."],
  guard: ["A guard out front, right where the skip asked.", "Protection in place. Now make them chase."],
  hog: ["Oh no — it never crossed the hog line. Off it comes."],
  freeGuard: ["Free guard zone! That guard was protected; the thrown stone comes off."],
  blank: ["A blank end. Hammer stays where it is."],
  steal: ["A steal! Points without the hammer hurt twice."],
};

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// The bonspiel ladder: three clubs, three skips, one trophy. Each opponent
// recolours team 1, brings her own difficulty and shot-selection style.
export const OPPONENTS = [
  { name: "Ember", short: "EMB", color: "#f0563a", dark: "#c2410c",
    light: "#fdba74", difficulty: "club", style: "patient",
    roundLabel: "Quarter-final", blurb: "the home club, friendly but stubborn" },
  { name: "Glacier", short: "GLA", color: "#8b5cf6", dark: "#6d28d9",
    light: "#c4b5fd", difficulty: "pro", style: "patient",
    roundLabel: "Semi-final", blurb: "plays the percentages behind guards" },
  { name: "Midnight", short: "MID", color: "#eab308", dark: "#a16207",
    light: "#fde68a", difficulty: "champion", style: "aggressive",
    roundLabel: "The Final", blurb: "hunts the takeout; bring your best" },
];
function applyOpponent(opp) {
  Object.assign(TEAMS[1], {
    name: opp.name, short: opp.short, color: opp.color,
    dark: opp.dark, light: opp.light,
  });
}

export function newMatch(endsTotal = 6) {
  return {
    stones: [], score: [0, 0], endScores: [], end: 1, endsTotal,
    hammer: 0, turn: 1, thrownByTeam: [0, 0], thrownCount: 0,
  };
}

function firstThrower(state) { return 1 - state.hammer; }

function startEnd(state) {
  state.stones = [];
  state.thrownByTeam = [0, 0];
  state.thrownCount = 0;
  state.turn = firstThrower(state);
  // The ice report for this end: conditions genuinely change the physics.
  state.ice = setIce(iceForEnd(state.end));
}

export class Game {
  constructor() {
    this.state = newMatch(6);
    this.phase = "menu";
    this.menu = { ends: 6, difficulty: "pro" };
    this.difficultyName = "Pro";
    this.time = 0;
    this.message = "";
    this.commentary = "Welcome to the Frostline Curling Club.";
    this.controlHint = "";
    this.aim = { angle: 0, power: 6.3, curlDir: 1, curlAmt: 0.75,
      target: { x: SHEET.teeX, z: 0 }, path: null, predicted: null,
      prediction: "" };
    this.state.ice = setIce(iceForEnd(3));
    this.lastGrade = null;
    this.stats = { shots: 0, gradePoints: 0, takeouts: 0, shotStones: 0 };
    this.mode = "final";
    this.ladder = null;
    this.replay = null;
    this.lastReplay = null;
    this.preset = "draw";
    this.sweeping = false;
    this.brushTrail = [];
    this.particles = [];
    this.overlay = null;
    this.aiTimer = 0;
    this.aiLabel = "";
    this.aiShot = null;
    this.beforeThrow = null;
    this.thrownStone = null;
    this.tutorial = null;
    this.sweepSoundAt = 0;
    // A pretty house behind the menu.
    this.state.stones = [
      stoneAt(0, SHEET.teeX + 0.25, 0.3), stoneAt(1, SHEET.teeX - 0.55, -0.75),
      stoneAt(0, SHEET.hogX + 1.6, 0.1), stoneAt(1, SHEET.teeX + 0.95, -0.5),
      stoneAt(0, SHEET.teeX - 0.2, 1.05),
    ];
    this.state.score = [4, 3];
    this.state.end = 3;
    this.state.endScores = [[2, 0], [0, 3]];
    this.state.thrownByTeam = [5, 5];
  }

  view() {
    const state = this.phase === "replay" && this.replay && this.replay.frame
      ? { ...this.state, stones: this.replay.frame.stones }
      : this.state;
    return {
      state, phase: this.phase, time: this.time,
      message: this.message, commentary: this.commentary,
      controlHint: this.controlHint, aim: this.aim, preset: this.preset,
      sweeping: this.sweeping, brushTrail: this.brushTrail,
      particles: this.particles, overlay: this.overlay, menu: this.menu,
      difficultyName: this.difficultyName, aiLabel: this.aiLabel,
      ice: this.state.ice, lastGrade: this.lastGrade, stats: this.stats,
      mode: this.mode, ladder: this.ladder,
      replay: this.phase === "replay" ? this.replay : null,
      hasReplay: !!this.lastReplay,
    };
  }

  startMatch(mode = "final") {
    this.mode = mode;
    if (mode === "ladder") {
      this.ladder = { round: 0, results: [],
        roundLabel: OPPONENTS[0].roundLabel };
      this.startLadderMatch();
      return;
    }
    this.ladder = null;
    applyOpponent(OPPONENTS[0]);
    this.beginMatch(this.menu.difficulty);
  }

  startLadderMatch() {
    const opp = OPPONENTS[this.ladder.round];
    this.ladder.roundLabel = opp.roundLabel;
    applyOpponent(opp);
    this.beginMatch(opp.difficulty);
    this.message = `${opp.roundLabel}: Aurora vs ${opp.name} — ${opp.blurb}.`;
  }

  beginMatch(difficultyId) {
    this.state = newMatch(this.menu.ends);
    this.difficultyId = difficultyId;
    this.difficultyName = DIFFICULTIES.find((d) => d.id === difficultyId).name;
    this.tutorial = null;
    this.lastGrade = null;
    this.lastReplay = null;
    this.stats = { shots: 0, gradePoints: 0, takeouts: 0, shotStones: 0 };
    startEnd(this.state);
    this.message = `End 1 — you have the hammer. ${TEAMS[1].name} throws first.`;
    this.commentary = `Ice report: ${this.state.ice.name} — ${this.state.ice.note}.`;
    this.nextTurn();
  }

  nextTurn() {
    const s = this.state;
    s.turn = s.thrownCount % 2 === 0 ? firstThrower(s) : s.hammer;
    this.brushTrail = [];
    this.sweeping = false;
    if (this.tutorial) { this.phase = "aim"; this.refreshGhost(); return; }
    if (s.turn === 0) {
      this.phase = "aim";
      const left = 8 - s.thrownByTeam[0];
      this.message = left === 1
        ? (s.hammer === 0 ? "Last stone — the hammer is yours." : "Your last stone. Make it count.")
        : `Your stone ${9 - left} of 8.`;
      this.applyPreset(this.preset, true);
    } else {
      this.phase = "aiThink";
      this.aiTimer = 1.0;
      this.message = `${TEAMS[1].name}'s skip is reading the house…`;
      this.aiShot = chooseShot({
        stones: s.stones, team: 1, hammer: s.hammer === 1,
        stonesLeft: 8 - s.thrownByTeam[1], thrownCount: s.thrownCount,
        end: s.end, endsTotal: s.endsTotal, score: s.score,
        difficulty: this.difficultyId || this.menu.difficulty,
        style: this.mode === "ladder"
          ? OPPONENTS[this.ladder.round].style : "patient",
      });
      this.aiLabel = this.aiShot.label;
    }
  }

  applyPreset(name, keepAim = false) {
    this.preset = name;
    // Preset weights are quoted for standard ice; scale for tonight's ice.
    const iceScale = Math.sqrt((this.state.ice || { friction: 1 }).friction);
    if (name === "draw") this.aim.power = 6.3 * iceScale;
    if (name === "guard") this.aim.power = 5.55 * iceScale;
    if (name === "takeout") {
      this.aim.power = 8.4 * iceScale;
      const shot = countingStones(this.state.stones).find((st) => st.team === 1);
      if (shot && !keepAim) this.setAimTarget(shot.x, shot.z);
    }
    this.refreshGhost();
  }

  // Skip's advice: run the same shot solver Ember uses, but for Aurora,
  // and set the player's line, weight and curl to the shot it picks. The
  // player can still nudge the aim, change the weight, or ignore it.
  askSkip() {
    if (this.phase !== "aim") return;
    const s = this.state;
    const shot = chooseShot({
      stones: s.stones, team: 0, hammer: s.hammer === 0,
      stonesLeft: 8 - s.thrownByTeam[0], thrownCount: s.thrownCount,
      end: s.end, endsTotal: s.endsTotal, score: s.score,
      difficulty: "champion",
      // Deterministic advice: ai.js adds Box-Muller gaussian error, and
      // with v = 0.25 the cos(2πv) term is 0, so the error vanishes and
      // the player gets the solver's exact line and weight.
      rng: () => 0.25,
    });
    this.aim.angle = shot.angle;
    this.aim.power = shot.power;
    this.aim.curlDir = shot.curlDir;
    this.aim.curlAmt = shot.curlAmt;
    this.preset = "";
    this.refreshGhost();
    // Broom target: the shot stone for a hit, otherwise where the ghost
    // stone comes to rest (clamped onto the sheet for a blank / roll-out).
    const hitTarget = (shot.kind === "takeout" || shot.kind === "clear")
      ? countingStones(s.stones).find((st) => st.team === 1) : null;
    const rest = this.aim.path && this.aim.path[this.aim.path.length - 1];
    const spot = hitTarget || rest || { x: SHEET.teeX, z: 0 };
    this.aim.target = {
      x: Math.max(SHEET.hogX, Math.min(SHEET.backX, spot.x)),
      z: Math.max(-3.6, Math.min(3.6, spot.z)),
    };
    // Kept short: the scorecard commentary line is a single row.
    this.commentary = `Skip's advice: ${shot.label}.`;
  }

  setAimTarget(x, z) {
    this.aim.target = { x, z };
    // Aim a touch wide of the broom; the curl brings it back.
    this.aim.angle = Math.atan2(z, SHEET.teeX - SHEET.hackX)
      - this.aim.curlDir * 0.017;
    this.refreshGhost();
  }

  refreshGhost() {
    if (this.phase !== "aim") return;
    const sim = simulateThrow(this.state.stones, 0, this.aim.angle,
      this.aim.power, this.aim.curlDir, this.aim.curlAmt);
    this.aim.path = sim.path;
    // Predicted outcome: settle the simulated throw under the real rules
    // (hog line, free guard zone) and read who would be sitting what.
    const before = cloneStones(this.state.stones);
    const notes = settleThrow(sim.stones, sim.thrown, before,
      this.state.thrownCount + 1);
    this.aim.predicted = sim.stones;
    const result = scoreEnd(sim.stones);
    this.aim.prediction = notes.includes("hog")
      ? "Predicted: short — hog-line violation"
      : notes.includes("free-guard")
        ? "Predicted: free guard zone — stone removed"
        : result
          ? `Predicted: ${TEAMS[result.team].name} sitting ${result.points}`
            + (sim.contact ? " · contact" : "")
          : "Predicted: blank house" + (sim.contact ? " · contact" : "");
  }

  deliver(team, angle, power, curlDir, curlAmt) {
    const s = this.state;
    this.beforeThrow = cloneStones(s.stones);
    for (const st of s.stones) st.delivered = false;
    const stone = makeStone(team, SHEET.hackX, 0);
    stone.delivered = true;
    launch(stone, angle, power, curlDir, curlAmt);
    s.stones.push(stone);
    this.thrownStone = stone;
    s.thrownByTeam[team]++;
    s.thrownCount++;
    this.phase = "sliding";
    this.brushTrail = [];
    // Record the shot for instant replay (V after it settles).
    this.recording = { frames: [], label: team === 0
      ? "Your stone" : `${TEAMS[1].name}: ${this.aiLabel}`, team };
    this.message = team === 0 ? "Stone away!" : `${TEAMS[1].name}: ${this.aiLabel}`;
    sfx.release();
    sfx.startRumble();
  }

  deliverPlayer() {
    if (this.phase !== "aim") return;
    this.deliver(0, this.aim.angle, this.aim.power, this.aim.curlDir, this.aim.curlAmt);
  }

  startReplay() {
    if (!this.lastReplay || this.phase === "sliding"
        || this.phase === "aiThink" || this.phase === "menu") return;
    this.replayReturn = this.phase;
    this.replay = { ...this.lastReplay, t: 0 };
    this.phase = "replay";
  }

  update(dt) {
    this.time += dt;
    for (const p of this.particles) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt * 1.6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.phase === "replay" && this.replay) {
      this.replay.t += dt * 0.85;   // a touch slower than live
      const frames = this.replay.frames;
      const idx = Math.min(frames.length - 1,
        Math.floor(this.replay.t * 30));
      this.replay.frame = frames[idx];
      this.replay.trail = frames.slice(0, idx + 1)
        .map((f) => f.delivered).filter(Boolean);
      if (idx >= frames.length - 1 && this.replay.t > frames.length / 30 + 0.8) {
        this.phase = this.replayReturn || "aim";
        this.replay = null;
        if (this.phase === "aim") this.refreshGhost();
      }
      return;
    }

    if (this.phase === "aiThink") {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0 && this.aiShot) {
        const shot = this.aiShot;
        this.deliver(1, shot.angle, shot.power, shot.curlDir, shot.curlAmt);
      }
      return;
    }
    if (this.phase !== "sliding") return;

    const stone = this.thrownStone;
    const aiSweep = stone && stone.team === 1 && this.aiShot
      && ["draw", "guard", "freeze"].includes(this.aiShot.kind)
      && stone.x > SHEET.hogX - 3 && stone.x < SHEET.teeX - 1
      && Math.hypot(stone.vx, stone.vz) < 2.4 && !stone.touched;
    const sweeping = stone && stone.team === 0 ? this.sweeping : aiSweep;
    this.sweepingNow = !!sweeping;
    if (sweeping && stone && stone.moving) {
      this.brushTrail.push({ x: stone.x + 0.55, z: stone.z });
      if (this.brushTrail.length > 42) this.brushTrail.shift();
      if (this.time - this.sweepSoundAt > 0.22) {
        sfx.sweepSwish(); this.sweepSoundAt = this.time;
      }
    }
    const sub = 4;
    for (let i = 0; i < sub; i++) {
      const events = stepStones(this.state.stones, dt / sub, sweeping);
      for (const e of events) {
        sfx.clack(e.strength);
        for (let k = 0; k < 7; k++) {
          const a = Math.random() * Math.PI * 2;
          this.particles.push({
            x: e.x, z: e.z, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9,
            r: 2.2, life: 0.55, color: "#e0f2fe",
          });
        }
      }
    }
    if (this.recording) {
      const delivered = this.state.stones.find((st) => st.delivered);
      this.recording.frames.push({
        stones: cloneStones(this.state.stones),
        delivered: delivered ? { x: delivered.x, z: delivered.z } : null,
        sweeping: !!sweeping,
      });
      if (this.recording.frames.length > 900) this.recording.frames.shift();
    }
    const fastest = Math.max(0, ...this.state.stones.map(
      (st) => (st.out ? 0 : Math.hypot(st.vx, st.vz))));
    sfx.setRumble(fastest / 7);
    if (!anyMoving(this.state.stones)) {
      sfx.stopRumble();
      this.settle();
    }
  }

  settle() {
    const s = this.state;
    if (this.recording && this.recording.frames.length > 5) {
      this.lastReplay = this.recording;
    }
    this.recording = null;
    const notes = settleThrow(s.stones, this.thrownStone, this.beforeThrow,
      s.thrownCount);
    // Grade the player's shot by how much it improved Aurora's position,
    // using the same evaluation the AI skip thinks with.
    if (this.thrownStone.team === 0 && !this.tutorial) {
      const delta = evaluate(s.stones, 0) - evaluate(this.beforeThrow, 0);
      const grade = delta >= 6 ? "A+" : delta >= 3.5 ? "A"
        : delta >= 1.5 ? "B" : delta >= 0 ? "C" : "D";
      this.lastGrade = { grade, delta };
      this.stats.shots++;
      this.stats.gradePoints += { "A+": 4.3, A: 4, B: 3, C: 2, D: 1 }[grade];
      if (this.thrownStone.touched && notes.includes("knocked-out")) {
        this.stats.takeouts++;
      }
      const countingNow = countingStones(s.stones);
      if (countingNow[0] === this.thrownStone) this.stats.shotStones++;
    }
    const result = scoreEnd(s.stones);
    const counting = countingStones(s.stones);
    if (notes.includes("hog")) { this.commentary = pick(COMMENTARY.hog); sfx.groan(); }
    else if (notes.includes("free-guard")) {
      this.commentary = pick(COMMENTARY.freeGuard); sfx.groan();
    } else if (this.thrownStone.touched && notes.includes("knocked-out")) {
      this.commentary = pick(COMMENTARY.takeout);
      if (this.thrownStone.team === 0) sfx.cheer();
    } else if (counting[0] && counting[0] === this.thrownStone) {
      this.commentary = pick(COMMENTARY.drawGood);
      if (this.thrownStone.team === 0) sfx.cheer();
    } else if (this.thrownStone.x > SHEET.hogX && this.thrownStone.x < SHEET.teeX - 1.4
        && !this.thrownStone.out) {
      this.commentary = pick(COMMENTARY.guard);
    }
    this.sweeping = false;

    if (this.tutorial) { this.tutorialAdvance(); return; }
    if (s.thrownCount >= 16) { this.endComplete(result); return; }
    this.message = result
      ? `${TEAMS[result.team].name} sitting ${result.points}.`
      : "House is empty.";
    this.nextTurn();
  }

  endComplete(result) {
    const s = this.state;
    const scored = [0, 0];
    if (result) {
      scored[result.team] = result.points;
      s.score[result.team] += result.points;
    }
    s.endScores[s.end - 1] = scored;
    const wasHammer = s.hammer;
    if (result) s.hammer = 1 - result.team;
    const steal = result && result.team !== wasHammer;
    this.phase = "endSummary";
    const title = result
      ? `${TEAMS[result.team].name} scores ${result.points}!`
      : "Blank end";
    const lines = [
      `End ${s.end} of ${s.endsTotal} · Aurora ${s.score[0]} — ${s.score[1]} ${TEAMS[1].name}`,
      result
        ? (steal ? pick(COMMENTARY.steal)
          : `${TEAMS[s.hammer].name} takes the hammer into the next end.`)
        : pick(COMMENTARY.blank),
    ];
    if (s.end >= s.endsTotal && s.score[0] !== s.score[1]) {
      const winner = s.score[0] > s.score[1] ? 0 : 1;
      this.phase = "matchOver";
      const avg = this.stats.shots
        ? (this.stats.gradePoints / this.stats.shots).toFixed(1) : "—";
      const statsLine = `Your shots: grade average ${avg} · `
        + `${this.stats.takeouts} takeouts · ${this.stats.shotStones} shot stones`;
      if (this.mode === "ladder") {
        const opp = OPPONENTS[this.ladder.round];
        this.ladder.results.push(
          `${opp.roundLabel}: Aurora ${s.score[0]}–${s.score[1]} ${opp.name}`);
        if (winner === 0 && this.ladder.round < OPPONENTS.length - 1) {
          const next = OPPONENTS[this.ladder.round + 1];
          this.overlay = {
            title: `${opp.roundLabel} won! 🎉`,
            lines: [...this.ladder.results, statsLine,
              `Next: ${next.roundLabel} vs ${next.name} — ${next.blurb}.`],
            hint: `Click or press SPACE for the ${next.roundLabel.toLowerCase()}`,
          };
          sfx.cheer(true);
        } else if (winner === 0) {
          this.overlay = {
            title: "🏆 Aurora wins the bonspiel!",
            lines: [...this.ladder.results, statsLine,
              "Three clubs beaten under the northern lights. The trophy is yours."],
            hint: "Click or press SPACE for the menu",
          };
          sfx.cheer(true);
        } else {
          this.overlay = {
            title: `${opp.name} ends the run`,
            lines: [...this.ladder.results, statsLine,
              "Shake hands. The ladder will be here tomorrow night."],
            hint: "Click or press SPACE for the menu",
          };
          sfx.groan();
        }
      } else {
        this.overlay = {
          title: winner === 0 ? "🏆 Aurora wins the bonspiel!"
            : `${TEAMS[1].name} takes the final`,
          lines: [...lines, statsLine,
            winner === 0 ? "The Frostline trophy stays home. Sweeping, skipping, done."
              : "A fine final. Shake hands, then run it back."],
          hint: "Click or press SPACE for the menu",
        };
        if (winner === 0) sfx.cheer(true); else sfx.groan();
      }
    } else {
      if (s.end >= s.endsTotal) {
        s.endsTotal++;
        lines.push("Tied! An extra end decides it.");
      }
      this.overlay = { title, lines, hint: "Click or press SPACE for the next end" };
      if (result && result.team === 0) sfx.cheer(result.points >= 3);
    }
    this.message = title;
  }

  advanceOverlay() {
    if (this.phase === "endSummary") {
      this.overlay = null;
      this.state.end++;
      startEnd(this.state);
      this.message = `End ${this.state.end} — ${TEAMS[this.state.hammer].name} has the hammer.`;
      this.commentary = `Ice report: ${this.state.ice.name} — ${this.state.ice.note}.`;
      this.nextTurn();
    } else if (this.phase === "matchOver") {
      this.overlay = null;
      // Ladder: a win before the final advances to the next club.
      if (this.mode === "ladder" && this.state.score[0] > this.state.score[1]
          && this.ladder.round < OPPONENTS.length - 1) {
        this.ladder.round++;
        this.startLadderMatch();
        return;
      }
      this.phase = "menu";
      this.message = "";
      applyOpponent(OPPONENTS[0]);
    }
  }

  // ---- Tutorial: four guided stones, no opponent turns. ----
  startTutorial() {
    this.state = newMatch(6);
    this.state.end = 1;
    this.tutorial = { step: 0 };
    this.tutorialSetup();
  }

  tutorialSetup() {
    const s = this.state;
    const step = this.tutorial.step;
    s.stones = [];
    s.thrownByTeam = [0, 0];
    s.thrownCount = 0;
    s.turn = 0;
    const lessons = [
      { msg: "Lesson 1 · The draw. Aim at the button, weight on 'draw', click to deliver.",
        preset: "draw", stones: [] },
      { msg: "Lesson 2 · Sweeping. Throw, then HOLD space to brush it farther and straighter.",
        preset: "draw", stones: [] },
      { msg: "Lesson 3 · The takeout. Ember sits shot — pick Takeout weight and hit it.",
        preset: "takeout", stones: [stoneAt(1, SHEET.teeX + 0.15, 0.2)] },
      { msg: "Lesson 4 · The guard. Drop a stone in front of the house to protect your shot.",
        preset: "guard",
        stones: [stoneAt(0, SHEET.teeX + 0.2, -0.25), stoneAt(1, SHEET.teeX - 0.9, 0.95)] },
    ];
    const lesson = lessons[step];
    s.stones = lesson.stones;
    this.message = lesson.msg;
    this.commentary = "The coach watches from the boards, broom in hand.";
    this.phase = "aim";
    this.aim.curlDir = 1;
    this.setAimTarget(SHEET.teeX, 0);
    this.applyPreset(lesson.preset);
    if (lesson.preset === "takeout") this.applyPreset("takeout");
  }

  tutorialAdvance() {
    this.tutorial.step++;
    if (this.tutorial.step >= 4) {
      this.tutorial = null;
      this.phase = "matchOver";
      this.overlay = {
        title: "You can curl!",
        lines: ["Draw, sweep, takeout, guard — that's the whole toolbox.",
          "Remember: only the closest stones count, and the hammer throws last."],
        hint: "Click or press SPACE, then play the final",
      };
      sfx.cheer(true);
    } else {
      this.tutorialSetup();
    }
  }
}

function stoneAt(team, x, z) {
  const s = makeStone(team, x, z);
  s.rot = 0.4 + x * 0.13;
  return s;
}

// Deterministic scenes for the entry screenshots: real game states drawn
// by the real renderer.
export function buildShotView(name) {
  const game = new Game();
  const s = game.state;
  s.score = [4, 3]; s.end = 3; s.endsTotal = 6; s.hammer = 0;
  s.endScores = [[2, 0], [0, 3]];
  if (name === "aim") {
    s.stones = [
      stoneAt(0, SHEET.hogX + 1.7, 0.05), stoneAt(1, SHEET.teeX - 0.5, -0.8),
      stoneAt(0, SHEET.teeX + 0.3, 0.35), stoneAt(1, SHEET.teeX + 1.0, -0.45),
      stoneAt(1, SHEET.hogX + 2.6, 1.5),
    ];
    s.thrownByTeam = [5, 6]; s.thrownCount = 11;
    game.phase = "aim";
    s.ice = setIce("keen");
    game.message = "Your stone 6 of 8 — draw around the guard.";
    game.commentary = "Keen ice tonight: ease off, it breaks late.";
    game.setAimTarget(SHEET.teeX - 0.1, -0.62);
    game.applyPreset("draw");
  } else if (name === "sweep") {
    s.stones = [
      stoneAt(1, SHEET.teeX - 0.45, -0.7), stoneAt(0, SHEET.teeX + 0.35, 0.3),
      stoneAt(1, SHEET.hogX + 1.8, 1.3),
    ];
    const stone = makeStone(0, 15.6, -0.28);
    stone.delivered = true; stone.moving = true;
    stone.vx = 2.1; stone.vz = 0.06; stone.curlDir = 1; stone.curlAmt = 0.75;
    stone.rot = 1.2;
    s.stones.push(stone);
    s.thrownByTeam = [6, 6]; s.thrownCount = 12; s.turn = 0;
    game.phase = "sliding";
    game.sweeping = true;
    game.thrownStone = stone;
    game.brushTrail = Array.from({ length: 30 }, (_, i) => ({
      x: 13.4 + i * 0.085, z: -0.42 + i * 0.006,
    }));
    game.message = "Stone away — sweep, sweep!";
    game.commentary = "The sweepers are on it, holding the line.";
  } else if (name === "takeout") {
    // Instant replay of a real simulated takeout: record the throw with
    // the game's own physics, then freeze it just after contact.
    s.ice = setIce("standard");
    s.stones = [
      stoneAt(1, SHEET.teeX + 0.1, 0.15), stoneAt(0, SHEET.teeX - 0.75, -0.85),
      stoneAt(1, SHEET.teeX + 1.15, -0.75), stoneAt(0, SHEET.hogX + 1.6, -0.1),
    ];
    const frames = [];
    const simStones = cloneStones(s.stones);
    const thrown = makeStone(0, SHEET.hackX, 0);
    thrown.delivered = true;
    launch(thrown, 0.004, 8.7, 1, 0.35);
    simStones.push(thrown);
    let contactAt = -1;
    for (let i = 0; i < 600 && anyMoving(simStones); i++) {
      const events = stepStones(simStones, 1 / 60, false);
      if (events.length && contactAt < 0) contactAt = frames.length;
      if (i % 2 === 0) {
        frames.push({ stones: cloneStones(simStones),
          delivered: { x: thrown.x, z: thrown.z }, sweeping: false });
      }
    }
    const freeze = Math.min(frames.length - 1, (contactAt > 0 ? contactAt : 60) + 3);
    s.thrownByTeam = [7, 7]; s.thrownCount = 14; s.turn = 0;
    game.phase = "replay";
    game.replay = { frames, frame: frames[freeze],
      trail: frames.slice(0, freeze + 1).map((f) => f.delivered),
      label: "Your stone · takeout", t: freeze / 30 };
    game.lastGrade = { grade: "A", delta: 4.2 };
    game.message = "Takeout weight — granite on granite!";
    game.commentary = "Replay: granite on granite.";
  } else if (name === "score") {
    // Bonspiel ladder: quarter-final won, Glacier waits in the semi.
    s.stones = [
      stoneAt(0, SHEET.teeX + 0.18, 0.22), stoneAt(0, SHEET.teeX - 0.55, -0.5),
      stoneAt(0, SHEET.teeX + 0.75, -0.62), stoneAt(1, SHEET.teeX + 1.3, 0.75),
      stoneAt(1, SHEET.hogX + 1.7, 0.1), stoneAt(0, SHEET.hogX + 2.5, 1.45),
    ];
    s.thrownByTeam = [8, 8]; s.thrownCount = 16;
    s.score = [7, 3]; s.end = 6;
    s.endScores = [[2, 0], [0, 3], [3, 0], [1, 0], [0, 0], [1, 0]];
    s.ice = setIce("frosty");
    game.mode = "ladder";
    game.ladder = { round: 0, roundLabel: "Quarter-final",
      results: ["Quarter-final: Aurora 7–3 Ember"] };
    game.stats = { shots: 24, gradePoints: 82, takeouts: 5, shotStones: 9 };
    game.lastGrade = { grade: "A+", delta: 6.4 };
    game.phase = "matchOver";
    game.overlay = {
      title: "Quarter-final won! 🎉",
      lines: ["Quarter-final: Aurora 7–3 Ember",
        "Your shots: grade average 3.4 · 5 takeouts · 9 shot stones",
        "Next: Semi-final vs Glacier — plays the percentages behind guards."],
      hint: "Click or press SPACE for the semi-final",
    };
    game.message = "Aurora wins the quarter-final!";
    game.commentary = "Frosty ice — Aurora read it best.";
  }
  game.time = 12.5;
  return game.view();
}

// ---- Browser wiring (skipped when imported by tests / screenshot tools).
if (typeof document !== "undefined") {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const game = new Game();
  const shot = new URLSearchParams(location.search).get("shot");
  let shotView = shot ? buildShotView(shot) : null;

  function resize() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.width = W; canvas.height = H;
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
  }
  window.addEventListener("resize", resize);
  resize();

  function toGame(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * W / rect.width,
      y: (ev.clientY - rect.top) * H / rect.height,
    };
  }
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  canvas.addEventListener("mousemove", (ev) => {
    if (game.phase !== "aim") return;
    const p = toGame(ev);
    const gx = unpx(p.x), gz = unpz(p.y);
    if (gx > SHEET.hogX - 4 && gx < SHEET.length && Math.abs(gz) < 4.4) {
      game.setAimTarget(gx, Math.max(-3.6, Math.min(3.6, gz)));
    }
  });
  canvas.addEventListener("wheel", (ev) => {
    if (game.phase !== "aim") return;
    ev.preventDefault();
    game.aim.power = Math.max(4.6, Math.min(10.4,
      game.aim.power - Math.sign(ev.deltaY) * 0.12));
    game.preset = "";
    game.refreshGhost();
  }, { passive: false });
  canvas.addEventListener("mousedown", (ev) => {
    const p = toGame(ev);
    if (game.phase === "menu") {
      for (const b of MENU.ends) if (inRect(p, b)) { game.menu.ends = b.n; sfx.click(); return; }
      for (const b of MENU.diffs) if (inRect(p, b)) { game.menu.difficulty = b.id; sfx.click(); return; }
      if (inRect(p, MENU.play)) { sfx.click(); game.startMatch("final"); return; }
      if (inRect(p, MENU.ladder)) { sfx.click(); game.startMatch("ladder"); return; }
      if (inRect(p, MENU.tutorial)) { sfx.click(); game.startTutorial(); return; }
      return;
    }
    if (game.overlay) { game.advanceOverlay(); return; }
    if (game.phase === "aim") {
      for (const key of Object.keys(BUTTONS)) {
        if (inRect(p, BUTTONS[key])) {
          if (key === "curl") {
            game.aim.curlDir *= -1;
            game.setAimTarget(game.aim.target.x, game.aim.target.z);
          } else if (key === "advice") game.askSkip();
          else game.applyPreset(key);
          sfx.click();
          return;
        }
      }
      game.deliverPlayer();
    } else if (game.phase === "sliding" && game.state.turn === 0) {
      game.sweeping = true;
    }
  });
  window.addEventListener("mouseup", () => { game.sweeping = false; });
  window.addEventListener("keydown", (ev) => {
    const key = ev.key.toLowerCase();
    if (key === "m") { game.commentary = sfx.toggleMute() ? "Sound off." : "Sound on."; }
    if (key === "v") game.startReplay();
    if (key === "r" && game.phase !== "menu") {
      game.phase = "menu"; game.overlay = null; game.tutorial = null;
      game.message = ""; sfx.stopRumble();
    }
    if (key === " " || key === "enter") {
      ev.preventDefault();
      if (game.overlay) game.advanceOverlay();
      else if (game.phase === "menu") game.startMatch();
      else if (game.phase === "aim") game.deliverPlayer();
      else if (game.phase === "sliding" && game.state.turn === 0) game.sweeping = true;
    }
    if (game.phase === "aim") {
      if (key === "h") game.askSkip();
      if (key === "a" || key === "d") {
        game.aim.curlDir = key === "a" ? 1 : -1;
        game.setAimTarget(game.aim.target.x, game.aim.target.z);
      }
      if (key === "arrowup" || key === "arrowdown") {
        ev.preventDefault();
        game.aim.power = Math.max(4.6, Math.min(10.4,
          game.aim.power + (key === "arrowup" ? 0.12 : -0.12)));
        game.preset = "";
        game.refreshGhost();
      }
      if (key === "arrowleft" || key === "arrowright") {
        ev.preventDefault();
        const dz = key === "arrowleft" ? -0.12 : 0.12;
        game.setAimTarget(game.aim.target.x,
          Math.max(-3.6, Math.min(3.6, game.aim.target.z + dz)));
      }
    }
  });
  window.addEventListener("keyup", (ev) => {
    if (ev.key === " ") game.sweeping = false;
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (shotView) {
      drawScene(ctx, shotView);
    } else {
      game.update(dt);
      const view = game.view();
      view.sweeping = game.sweepingNow || game.sweeping;
      drawScene(ctx, view);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
