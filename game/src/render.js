// Aurora Bonspiel — all drawing. A night bonspiel under the northern
// lights: the sheet seen from above, pine trees and string lights around
// the boards, sweepers skating with the stone, and a TV-style house zoom.

import { SHEET, TEAMS, distToTee, countingStones } from "./physics.js";

export const W = 1280, H = 800;
const SX = 46, SCALE = 45.7;          // sheet left edge and px per unit
const SZ = 322;                        // pixel row of the centre line
export const px = (x) => SX + x * SCALE;
export const pz = (z) => SZ + z * SCALE;
export const unpx = (p) => (p - SX) / SCALE;
export const unpz = (p) => (p - SZ) / SCALE;

// Clickable rectangles, shared with main.js input handling.
// Five buttons spanning the controls panel's width (430..930), 8px gaps.
export const BUTTONS = {
  draw: { x: 430, y: 742, w: 76, h: 40, label: "Draw" },
  guard: { x: 514, y: 742, w: 80, h: 40, label: "Guard" },
  takeout: { x: 602, y: 742, w: 92, h: 40, label: "Takeout" },
  curl: { x: 702, y: 742, w: 100, h: 40, label: "Curl: left" },
  advice: { x: 810, y: 742, w: 120, h: 40, label: "Skip's advice" },
};
export const MENU = {
  play: { x: 490, y: 452, w: 300, h: 52 },
  ladder: { x: 490, y: 514, w: 300, h: 46 },
  tutorial: { x: 490, y: 570, w: 300, h: 44 },
  ends: [4, 6, 8, 10].map((n, i) => ({ n, x: 470 + i * 88, y: 372, w: 76, h: 42 })),
  diffs: ["club", "pro", "champion"].map((id, i) => ({ id, x: 420 + i * 152, y: 428, w: 140, h: 34 })),
};

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
}

function text(ctx, str, x, y, font, color, align = "left", baseline = "alphabetic") {
  ctx.font = font; ctx.fillStyle = color;
  ctx.textAlign = align; ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

const FONT = "'Segoe UI', system-ui, sans-serif";

function drawSky(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#071426"); g.addColorStop(0.45, "#0b2138");
  g.addColorStop(1, "#0a1a2e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Stars
  const rng = seeded(1234);
  for (let i = 0; i < 130; i++) {
    const x = rng() * W, y = rng() * 150, r = rng() * 1.4 + 0.4;
    ctx.globalAlpha = 0.35 + rng() * 0.6;
    ctx.fillStyle = "#dbeafe"; circle(ctx, x, y, r); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Aurora ribbons
  const ribbons = [
    { base: 34, amp: 16, color: "rgba(45,212,191,0.20)", width: 26, speed: 0.35 },
    { base: 58, amp: 20, color: "rgba(74,222,128,0.14)", width: 34, speed: 0.22 },
    { base: 22, amp: 12, color: "rgba(167,139,250,0.16)", width: 18, speed: 0.5 },
  ];
  for (const rb of ribbons) {
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 24) {
      const y = rb.base + Math.sin(x * 0.004 + time * rb.speed) * rb.amp
        + Math.sin(x * 0.011 + time * rb.speed * 1.7) * 6;
      if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rb.color; ctx.lineWidth = rb.width;
    ctx.lineCap = "round"; ctx.stroke();
  }
  // Moon
  ctx.fillStyle = "#fef9c3"; circle(ctx, 1216, 52, 17); ctx.fill();
  ctx.fillStyle = "#0b2138"; circle(ctx, 1225, 46, 14); ctx.fill();
  // Pine silhouettes behind the far boards
  const rng2 = seeded(77);
  ctx.fillStyle = "#0d2b26";
  for (let x = -10; x < W + 10; x += 34) {
    const h = 34 + rng2() * 30, wdt = 15 + rng2() * 8, base = 140;
    ctx.beginPath();
    ctx.moveTo(x, base); ctx.lineTo(x + wdt / 2, base - h);
    ctx.lineTo(x + wdt, base); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 3, base - h * 0.35); ctx.lineTo(x + wdt / 2, base - h * 1.18);
    ctx.lineTo(x + wdt - 3, base - h * 0.35); ctx.closePath(); ctx.fill();
  }
}

function drawSnow(ctx, time) {
  const rng = seeded(99);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 90; i++) {
    const x0 = rng() * W, y0 = rng() * H, r = 0.8 + rng() * 1.8;
    const y = (y0 + time * (14 + r * 9)) % H;
    const x = x0 + Math.sin(time * 0.7 + i) * 9;
    circle(ctx, x, y, r); ctx.fill();
  }
}

function drawSheet(ctx) {
  const x0 = px(0) - 14, x1 = px(SHEET.length) + 14;
  const y0 = pz(-SHEET.halfWidth) - 16, y1 = pz(SHEET.halfWidth) + 16;
  // Boards
  ctx.fillStyle = "#123a4d"; rr(ctx, x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16, 14); ctx.fill();
  ctx.strokeStyle = "#1e5a73"; ctx.lineWidth = 2; ctx.stroke();
  // Ice
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#e8f4f8"); g.addColorStop(0.5, "#f4fafc"); g.addColorStop(1, "#dceef4");
  ctx.fillStyle = g; rr(ctx, x0, y0, x1 - x0, y1 - y0, 10); ctx.fill();
  // Pebble speckle
  const rng = seeded(4242);
  ctx.fillStyle = "rgba(148,197,214,0.35)";
  for (let i = 0; i < 700; i++) {
    const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0);
    circle(ctx, x, y, 0.9); ctx.fill();
  }
  // Sponsor boards text
  text(ctx, "AURORA BONSPIEL", px(6.4), y0 + 15, `bold 13px ${FONT}`, "rgba(18,58,77,0.55)", "center");
  text(ctx, "FROSTLINE CURLING CLUB", px(12.6), y1 - 6, `bold 13px ${FONT}`, "rgba(18,58,77,0.55)", "center");
  // Centre line
  ctx.strokeStyle = "rgba(100,150,175,0.65)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px(0.2), SZ); ctx.lineTo(px(25.8), SZ); ctx.stroke();
  // Faint near-end house behind the hack, and a club watermark mid-sheet.
  ctx.globalAlpha = 0.16;
  for (const [r, color] of [[SHEET.houseR, "#1d7fa8"], [1.22, "#ffffff"], [0.61, "#e05252"]]) {
    ctx.fillStyle = color; circle(ctx, px(-1.4), SZ, r * SCALE); ctx.fill();
  }
  ctx.globalAlpha = 1;
  text(ctx, "FROSTLINE", px(9.2), SZ + 62, `bold 44px ${FONT}`,
    "#d9ecf3", "center");
  // House rings: 12ft teal, 8ft white, 4ft coral, button white
  const hx = px(SHEET.teeX), hy = SZ;
  const rings = [
    [SHEET.houseR, "#1d7fa8"], [1.22, "#ffffff"], [0.61, "#e05252"], [0.15, "#ffffff"],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color; circle(ctx, hx, hy, r * SCALE); ctx.fill();
    ctx.strokeStyle = "rgba(30,80,105,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // Tee line and back line
  ctx.strokeStyle = "rgba(100,150,175,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(hx, pz(-SHEET.halfWidth)); ctx.lineTo(hx, pz(SHEET.halfWidth)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px(SHEET.backX), pz(-SHEET.halfWidth));
  ctx.lineTo(px(SHEET.backX), pz(SHEET.halfWidth)); ctx.stroke();
  // Hog line
  ctx.strokeStyle = "#d93b3b"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(px(SHEET.hogX), pz(-SHEET.halfWidth));
  ctx.lineTo(px(SHEET.hogX), pz(SHEET.halfWidth)); ctx.stroke();
  text(ctx, "HOG LINE", px(SHEET.hogX) - 6, pz(-SHEET.halfWidth) + 16,
    `bold 11px ${FONT}`, "#b91c1c", "right");
  text(ctx, "FREE GUARD ZONE", px((SHEET.hogX + SHEET.teeX) / 2 - 0.6), pz(SHEET.halfWidth) - 8,
    `bold 11px ${FONT}`, "rgba(18,58,77,0.6)", "center");
  // Hack
  ctx.fillStyle = "#334155";
  rr(ctx, px(SHEET.hackX) - 16, SZ - 13, 12, 26, 3); ctx.fill();
  ctx.fillStyle = "#64748b";
  rr(ctx, px(SHEET.hackX) - 13, SZ - 10, 6, 20, 2); ctx.fill();
  text(ctx, "HACK", px(SHEET.hackX), pz(SHEET.halfWidth) - 8,
    `bold 11px ${FONT}`, "rgba(18,58,77,0.6)", "center");
  // String lights along the boards
  const rng3 = seeded(7);
  for (let x = x0 + 18; x < x1 - 10; x += 46) {
    const sag = Math.sin((x - x0) / 46 * Math.PI) * 3;
    const colors = ["#fbbf24", "#5eead4", "#f9a8d4", "#93c5fd"];
    ctx.fillStyle = colors[Math.floor(rng3() * 4)];
    ctx.globalAlpha = 0.9;
    circle(ctx, x, y0 - 4 + sag, 3); ctx.fill();
    circle(ctx, x, y1 + 4 - sag, 3); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawStone(ctx, x, y, r, team, rot = 0, alpha = 1) {
  const t = TEAMS[team];
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(15,45,65,0.30)";
  ctx.beginPath(); ctx.ellipse(x + 3, y + 5, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  g.addColorStop(0, "#cbd5e1"); g.addColorStop(0.65, "#94a3b8"); g.addColorStop(1, "#64748b");
  ctx.fillStyle = g; circle(ctx, x, y, r); ctx.fill();
  ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.6; ctx.stroke();
  // Running band
  ctx.strokeStyle = "rgba(71,85,105,0.55)"; ctx.lineWidth = r * 0.16;
  circle(ctx, x, y, r * 0.78); ctx.stroke();
  // Handle: coloured grip with a rotation tick
  ctx.fillStyle = t.color; circle(ctx, x, y, r * 0.52); ctx.fill();
  ctx.strokeStyle = t.dark; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = r * 0.2; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(rot) * r * 0.34, y - Math.sin(rot) * r * 0.34);
  ctx.lineTo(x + Math.cos(rot) * r * 0.34, y + Math.sin(rot) * r * 0.34);
  ctx.stroke();
  ctx.fillStyle = t.dark; circle(ctx, x, y, r * 0.13); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPerson(ctx, x, y, coat, hat, broomAngle, lean = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale); ctx.rotate(lean);
  // Skates / boots
  ctx.fillStyle = "#1e293b";
  rr(ctx, -7, 12, 6, 9, 2); ctx.fill();
  rr(ctx, 2, 12, 6, 9, 2); ctx.fill();
  // Coat
  ctx.fillStyle = coat; rr(ctx, -9, -8, 18, 24, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)"; rr(ctx, -9, 4, 18, 4, 2); ctx.fill();
  // Head and hat
  ctx.fillStyle = "#f2c9a4"; circle(ctx, 0, -15, 7.5); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.arc(0, -16, 8, Math.PI, 0); ctx.closePath(); ctx.fill();
  rr(ctx, -8.5, -17.5, 17, 3.5, 1.5); ctx.fill();
  ctx.fillStyle = "#ffffff"; circle(ctx, 0, -24.5, 3); ctx.fill();
  // Broom
  ctx.save();
  ctx.translate(7, 0); ctx.rotate(broomAngle);
  ctx.strokeStyle = "#92600f"; ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(16, 22); ctx.stroke();
  ctx.fillStyle = "#f59e0b"; rr(ctx, 11, 20, 13, 6, 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawHud(ctx, view) {
  const s = view.state;
  // Title
  text(ctx, "AURORA BONSPIEL", 40, 44, `bold 27px ${FONT}`, "#e0f2fe");
  text(ctx, view.mode === "ladder" && view.ladder
    ? `Bonspiel ladder · ${view.ladder.roundLabel}` : "Frostline Curling Club · night final",
  40, 68, `15px ${FONT}`, "#7dd3fc");
  // Ice report chip: tonight's conditions, which really move the stone.
  if (view.ice && view.phase !== "menu") {
    ctx.fillStyle = "rgba(8,47,73,0.82)"; rr(ctx, 40, 80, 300, 30, 15); ctx.fill();
    ctx.strokeStyle = "rgba(125,211,252,0.65)"; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `🧊 ICE: ${view.ice.name.toUpperCase()}`, 56, 100,
      `bold 14px ${FONT}`, "#bae6fd");
  }
  // Score centre
  const cx = W / 2;
  ctx.fillStyle = "rgba(8,30,50,0.72)"; rr(ctx, cx - 252, 14, 504, 86, 14); ctx.fill();
  ctx.strokeStyle = "rgba(125,211,252,0.4)"; ctx.lineWidth = 1.5; ctx.stroke();
  for (let team = 0; team < 2; team++) {
    const t = TEAMS[team];
    const x = team === 0 ? cx - 232 : cx + 232;
    const align = team === 0 ? "left" : "right";
    drawStone(ctx, team === 0 ? x + 16 : x - 16, 44, 15, team, 0.5);
    text(ctx, t.name.toUpperCase(), team === 0 ? x + 40 : x - 40, 42,
      `bold 19px ${FONT}`, t.light, align);
    const hammer = s.hammer === team;
    text(ctx, hammer ? "🔨 HAMMER" : (team === 0 ? "YOU" : view.difficultyName.toUpperCase()),
      team === 0 ? x + 40 : x - 40, 64, `bold 12px ${FONT}`,
      hammer ? "#fbbf24" : "#94a3b8", align);
    // Stones remaining this end
    const left = 8 - s.thrownByTeam[team];
    for (let i = 0; i < 8; i++) {
      const pxp = team === 0 ? x + 44 + i * 17 : x - 44 - i * 17;
      ctx.globalAlpha = i < left ? 1 : 0.18;
      ctx.fillStyle = t.color; circle(ctx, pxp, 84, 5.5); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  text(ctx, `${s.score[0]} — ${s.score[1]}`, cx, 52, `bold 38px ${FONT}`, "#ffffff", "center");
  text(ctx, `END ${Math.min(s.end, s.endsTotal)} / ${s.endsTotal}`, cx, 82,
    `bold 15px ${FONT}`, "#bae6fd", "center");
  // Message banner
  if (view.message) {
    ctx.font = `bold 19px ${FONT}`;
    const w = ctx.measureText(view.message).width + 44;
    ctx.fillStyle = "rgba(8,30,50,0.78)"; rr(ctx, cx - w / 2, 106, w, 34, 17); ctx.fill();
    ctx.strokeStyle = "rgba(251,191,36,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, view.message, cx, 129, `bold 19px ${FONT}`, "#fef3c7", "center");
  }
}

function drawScorecard(ctx, view) {
  const s = view.state;
  const x = 40, y = 548;
  ctx.fillStyle = "rgba(8,30,50,0.72)"; rr(ctx, x, y, 372, 168, 14); ctx.fill();
  ctx.strokeStyle = "rgba(125,211,252,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, "SCORECARD", x + 18, y + 30, `bold 15px ${FONT}`, "#7dd3fc");
  const colW = Math.min(27, 232 / s.endsTotal);
  for (let e = 1; e <= s.endsTotal; e++) {
    text(ctx, String(e), x + 120 + (e - 1) * colW + colW / 2, y + 30,
      `bold 14px ${FONT}`, e === s.end ? "#fbbf24" : "#94a3b8", "center");
  }
  text(ctx, "TOT", x + 120 + s.endsTotal * colW + 18, y + 30, `bold 14px ${FONT}`, "#e2e8f0", "center");
  for (let team = 0; team < 2; team++) {
    const ry = y + 66 + team * 44;
    drawStone(ctx, x + 24, ry - 6, 11, team, 0.5);
    text(ctx, TEAMS[team].short, x + 42, ry, `bold 16px ${FONT}`, TEAMS[team].light);
    for (let e = 1; e <= s.endsTotal; e++) {
      const v = s.endScores[e - 1] ? s.endScores[e - 1][team] : null;
      text(ctx, v === null ? "·" : String(v), x + 120 + (e - 1) * colW + colW / 2, ry,
        `bold 17px ${FONT}`, v ? "#ffffff" : "#64748b", "center");
    }
    text(ctx, String(s.score[team]), x + 120 + s.endsTotal * colW + 18, ry,
      `bold 19px ${FONT}`, "#fbbf24", "center");
  }
  text(ctx, view.commentary || "", x + 18, y + 152, `italic 14.5px ${FONT}`, "#cbd5e1");
  if (view.lastGrade) {
    const g = view.lastGrade.grade;
    ctx.fillStyle = g.startsWith("A") ? "#14532d" : g === "B" ? "#16405c" : "#451a03";
    rr(ctx, x + 272, y + 128, 84, 30, 15); ctx.fill();
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `SHOT ${g}`, x + 314, y + 149, `bold 15px ${FONT}`, "#fef3c7", "center");
  }
}

function drawHouseZoom(ctx, view) {
  const cx = 1092, cy = 632, scale = 56;
  ctx.fillStyle = "rgba(8,30,50,0.72)"; rr(ctx, cx - 132, cy - 104, 264, 208, 14); ctx.fill();
  ctx.strokeStyle = "rgba(125,211,252,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, "HOUSE CAM", cx, cy - 82, `bold 13px ${FONT}`, "#7dd3fc", "center");
  const rings = [[SHEET.houseR, "#1d7fa8"], [1.22, "#ffffff"], [0.61, "#e05252"], [0.15, "#ffffff"]];
  for (const [r, color] of rings) {
    ctx.fillStyle = color; circle(ctx, cx, cy + 8, r * scale); ctx.fill();
    ctx.strokeStyle = "rgba(30,80,105,0.4)"; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.strokeStyle = "rgba(100,150,175,0.7)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - 118, cy + 8); ctx.lineTo(cx + 118, cy + 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - 74); ctx.lineTo(cx, cy + 90); ctx.stroke();
  const counting = countingStones(view.state.stones);
  for (const s of view.state.stones) {
    if (s.out) continue;
    const x = cx + (s.x - SHEET.teeX) * scale;
    const y = cy + 8 + s.z * scale;
    if (x < cx - 126 || x > cx + 126 || y < cy - 96 || y > cy + 100) continue;
    drawStone(ctx, x, y, SHEET.stoneR * scale, s.team, s.rot);
    const rank = counting.indexOf(s);
    if (rank >= 0 && rank < 4) {
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.5;
      circle(ctx, x, y, SHEET.stoneR * scale + 4); ctx.stroke();
    }
  }
  const shot = counting[0];
  text(ctx, shot ? `Shot: ${TEAMS[shot.team].name} · ${(distToTee(shot) * 30).toFixed(0)} cm`
    : "House is empty", cx, cy + 96, `bold 13.5px ${FONT}`, "#e2e8f0", "center");
}

function drawControls(ctx, view) {
  const x = 430, y = 548;
  ctx.fillStyle = "rgba(8,30,50,0.72)"; rr(ctx, x, y, 500, 168, 14); ctx.fill();
  ctx.strokeStyle = "rgba(125,211,252,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  if (view.phase === "aim") {
    text(ctx, "YOUR SHOT — aim with the mouse, wheel for weight",
      x + 18, y + 30, `bold 15.5px ${FONT}`, "#e0f2fe");
    // Power meter
    const mx = x + 18, mw = 330;
    text(ctx, "WEIGHT", mx, y + 58, `bold 12px ${FONT}`, "#94a3b8");
    ctx.fillStyle = "#1e3a4f"; rr(ctx, mx, y + 66, mw, 18, 9); ctx.fill();
    const frac = (view.aim.power - 4.6) / (10.4 - 4.6);
    const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, "#2dd4bf"); grad.addColorStop(0.62, "#fbbf24"); grad.addColorStop(1, "#ef4444");
    ctx.fillStyle = grad; rr(ctx, mx, y + 66, Math.max(18, mw * frac), 18, 9); ctx.fill();
    // Weight markers: guard / draw / takeout
    const marks = [[5.55, "guard"], [6.3, "draw"], [8.2, "hit"]];
    for (const [p, label] of marks) {
      const mxp = mx + mw * (p - 4.6) / (10.4 - 4.6);
      ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mxp, y + 63); ctx.lineTo(mxp, y + 87); ctx.stroke();
      text(ctx, label, mxp, y + 102, `11.5px ${FONT}`, "#cbd5e1", "center");
    }
    text(ctx, view.aim.power.toFixed(1), mx + mw + 14, y + 82,
      `bold 20px ${FONT}`, "#ffffff");
    text(ctx, view.aim.curlDir > 0 ? "curls left" : "curls right",
      mx + mw + 62, y + 82, `bold 15px ${FONT}`, "#5eead4");
    text(ctx, view.aim.prediction || "", x + 18, y + 126,
      `bold 15px ${FONT}`, "#5eead4");
    text(ctx, "Click deliver · H advice · V replay",
      x + 300, y + 126, `13px ${FONT}`, "#94a3b8");
    for (const key of Object.keys(BUTTONS)) {
      const b = BUTTONS[key];
      const active = view.preset === key;
      // The advice button is amber: help, not a weight preset.
      ctx.fillStyle = active ? "#0f766e" : key === "advice" ? "#6b4408" : "#16405c";
      rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
      ctx.strokeStyle = active ? "#5eead4"
        : key === "advice" ? "rgba(251,191,36,0.75)" : "rgba(125,211,252,0.45)";
      ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, key === "curl" ? (view.aim.curlDir > 0 ? "Curl: left" : "Curl: right") : b.label,
        b.x + b.w / 2, b.y + 26, `bold 16px ${FONT}`, "#f0fdfa", "center");
    }
  } else if (view.phase === "sliding") {
    const mine = view.state.turn === 0;
    text(ctx, mine ? "SWEEP! Hold SPACE or mouse to brush — farther and straighter"
      : `${TEAMS[1].name}'s stone is away…`, x + 18, y + 34, `bold 16px ${FONT}`, "#e0f2fe");
    text(ctx, mine ? "Let go to let it curl and die. Sweeping is a decision, not a reflex."
      : view.aiLabel || "", x + 18, y + 62, `14.5px ${FONT}`, "#cbd5e1");
    // Sweep effort meter
    const mx = x + 18, mw = 330;
    ctx.fillStyle = "#1e3a4f"; rr(ctx, mx, y + 84, mw, 18, 9); ctx.fill();
    if (view.sweeping) {
      ctx.fillStyle = "#2dd4bf"; rr(ctx, mx, y + 84, mw, 18, 9); ctx.fill();
      text(ctx, "SWEEPING!", mx + mw / 2, y + 98, `bold 13px ${FONT}`, "#042f2e", "center");
    } else {
      text(ctx, mine ? "not sweeping" : "", mx + mw / 2, y + 98,
        `bold 13px ${FONT}`, "#7d9db3", "center");
    }
    text(ctx, "V replay last shot · M mute · R menu", x + 18, y + 132, `13px ${FONT}`, "#94a3b8");
  } else if (view.phase === "replay") {
    text(ctx, "⏪ Instant replay — watch the line and the contact",
      x + 18, y + 34, `bold 16px ${FONT}`, "#fef3c7");
    text(ctx, view.replay ? view.replay.label : "", x + 18, y + 62,
      `14.5px ${FONT}`, "#cbd5e1");
    text(ctx, "V replay last shot · M mute · R menu", x + 18, y + 132, `13px ${FONT}`, "#94a3b8");
  } else {
    text(ctx, view.controlHint || "", x + 18, y + 34, `bold 16px ${FONT}`, "#e0f2fe");
    text(ctx, "V replay last shot · M mute · R menu", x + 18, y + 132, `13px ${FONT}`, "#94a3b8");
  }
}

function drawAim(ctx, view) {
  if (view.phase !== "aim" || !view.aim.path) return;
  const path = view.aim.path;
  // Shot tracer: a glowing ribbon along the predicted line, brighter as
  // the stone would slow and break.
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i = 1; i < path.length; i++) {
    const f = i / path.length;
    ctx.strokeStyle = `rgba(13,148,136,${0.25 + f * 0.65})`;
    ctx.lineWidth = 3 + f * 5;
    ctx.beginPath();
    ctx.moveTo(px(path[i - 1].x), pz(path[i - 1].z));
    ctx.lineTo(px(path[i].x), pz(path[i].z));
    ctx.stroke();
  }
  // Ghost stones: where every stone would come to rest, not just yours.
  if (view.aim.predicted) {
    for (const g of view.aim.predicted) {
      if (g.out) continue;
      const now = view.state.stones.find((s) => s.id === g.id);
      const moved = !now || Math.hypot(g.x - now.x, g.z - now.z) > 0.06;
      if (!moved) continue;
      drawStone(ctx, px(g.x), pz(g.z), SHEET.stoneR * SCALE, g.team, 0.5, 0.42);
      ctx.strokeStyle = g.team === 0 ? "#0f766e" : "#c2410c";
      ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
      circle(ctx, px(g.x), pz(g.z), SHEET.stoneR * SCALE + 5); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  const end = path[path.length - 1];
  if (!view.aim.predicted) {
    drawStone(ctx, px(end.x), pz(end.z), SHEET.stoneR * SCALE, 0, 0.5, 0.45);
  }
  // Thrower crouched at the hack with the stone
  drawStone(ctx, px(SHEET.hackX), SZ, SHEET.stoneR * SCALE, 0, 0.5);
  drawPerson(ctx, px(SHEET.hackX) - 34, SZ + 6, TEAMS[0].color, TEAMS[0].dark,
    0.5, 0.18, 1.05);
  // Skipper's broom target in the house
  const tx = px(view.aim.target.x), ty = pz(view.aim.target.z);
  ctx.strokeStyle = "#b45309"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(tx, ty - 34); ctx.lineTo(tx, ty + 2); ctx.stroke();
  ctx.fillStyle = "#f59e0b"; rr(ctx, tx - 9, ty, 18, 7, 2); ctx.fill();
}

function drawBrushTrail(ctx, view) {
  const trail = view.brushTrail || [];
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    ctx.globalAlpha = 0.05 + 0.16 * (i / Math.max(1, trail.length));
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(px(p.x), pz(p.z), 26, 15, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSweepers(ctx, view) {
  const s = view.state.stones.find((st) => st.delivered && st.moving && !st.out);
  if (!s || view.phase !== "sliding" || s.x > SHEET.teeX - 1.1) return;
  const t = TEAMS[s.team];
  const speed = Math.hypot(s.vx, s.vz);
  const ux = speed > 0 ? s.vx / speed : 1, uz = speed > 0 ? s.vz / speed : 0;
  const wiggle = view.sweeping ? Math.sin(view.time * 22) * 0.35 : Math.sin(view.time * 3) * 0.08;
  for (const side of [-1, 1]) {
    const bx = s.x + ux * 0.75 - uz * side * 0.62;
    const bz = s.z + uz * 0.75 + ux * side * 0.62;
    drawPerson(ctx, px(bx), pz(bz), t.color, t.dark,
      0.9 + wiggle * side, 0.12, 0.92);
  }
  // Skipper watching from beside the house
  drawPerson(ctx, px(SHEET.teeX + 1.15), pz(-3.35), t.color, t.dark, 0.25, 0, 0.95);
}

function drawParticles(ctx, view) {
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    circle(ctx, px(p.x), pz(p.z), p.r); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMenu(ctx, view) {
  ctx.fillStyle = "rgba(4,18,32,0.62)"; ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  text(ctx, "AURORA BONSPIEL", cx, 196, `bold 64px ${FONT}`, "#f0f9ff", "center");
  text(ctx, "A curling night under the northern lights", cx, 232,
    `italic 21px ${FONT}`, "#7dd3fc", "center");
  text(ctx, "You skip Aurora. Eight stones an end, ice that changes,",
    cx, 272, `17px ${FONT}`, "#e2e8f0", "center");
  text(ctx, "guards, draws, freezes and takeouts — hammer to the last stone.",
    cx, 298, `17px ${FONT}`, "#e2e8f0", "center");
  text(ctx, "ENDS", cx - 190, 398, `bold 14px ${FONT}`, "#94a3b8", "center");
  for (const b of MENU.ends) {
    const active = view.menu.ends === b.n;
    ctx.fillStyle = active ? "#0f766e" : "#16405c";
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = active ? "#5eead4" : "rgba(125,211,252,0.45)";
    ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, String(b.n), b.x + b.w / 2, b.y + 29, `bold 19px ${FONT}`, "#f0fdfa", "center");
  }
  const diffLabels = { club: "Club", pro: "Pro", champion: "Champion" };
  for (const b of MENU.diffs) {
    const active = view.menu.difficulty === b.id;
    ctx.fillStyle = active ? "#9a3412" : "#16405c";
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = active ? "#fdba74" : "rgba(125,211,252,0.45)";
    ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, diffLabels[b.id], b.x + b.w / 2, b.y + 23, `bold 16px ${FONT}`, "#fff7ed", "center");
  }
  const p = MENU.play;
  ctx.fillStyle = "#0d9488"; rr(ctx, p.x, p.y, p.w, p.h, 14); ctx.fill();
  ctx.strokeStyle = "#5eead4"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, "▶  PLAY THE FINAL", cx, p.y + 35, `bold 24px ${FONT}`, "#f0fdfa", "center");
  const lb = MENU.ladder;
  ctx.fillStyle = "#6b4408"; rr(ctx, lb.x, lb.y, lb.w, lb.h, 14); ctx.fill();
  ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, "🏆  BONSPIEL LADDER — 3 clubs", cx, lb.y + 30,
    `bold 19px ${FONT}`, "#fef3c7", "center");
  const tb = MENU.tutorial;
  ctx.fillStyle = "#16405c"; rr(ctx, tb.x, tb.y, tb.w, tb.h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(125,211,252,0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, "Learn to curl (2 min)", cx, tb.y + 29, `bold 19px ${FONT}`, "#e0f2fe", "center");
  text(ctx, "Mouse aims · wheel sets weight · A/D curl · hold SPACE to sweep",
    cx, 640, `15px ${FONT}`, "#94a3b8", "center");
}

function drawOverlay(ctx, view) {
  if (!view.overlay) return;
  const { title, lines, hint } = view.overlay;
  ctx.fillStyle = "rgba(4,18,32,0.55)"; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, w = 620, h = 120 + lines.length * 30;
  ctx.fillStyle = "rgba(8,34,54,0.96)"; rr(ctx, cx - w / 2, 250, w, h, 18); ctx.fill();
  ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, title, cx, 306, `bold 34px ${FONT}`, "#fef3c7", "center");
  lines.forEach((line, i) => {
    text(ctx, line, cx, 348 + i * 30, `18px ${FONT}`, "#e2e8f0", "center");
  });
  if (hint) text(ctx, hint, cx, 250 + h - 24, `bold 15px ${FONT}`, "#7dd3fc", "center");
}

function drawReplay(ctx, view) {
  if (view.phase !== "replay" || !view.replay) return;
  const trail = view.replay.trail || [];
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i = 1; i < trail.length; i++) {
    const f = i / Math.max(1, trail.length);
    ctx.strokeStyle = `rgba(251,191,36,${0.3 + f * 0.7})`;
    ctx.lineWidth = 3 + f * 5;
    ctx.beginPath();
    ctx.moveTo(px(trail[i - 1].x), pz(trail[i - 1].z));
    ctx.lineTo(px(trail[i].x), pz(trail[i].z));
    ctx.stroke();
  }
  const label = `⏪ REPLAY · ${view.replay.label}`;
  ctx.font = `bold 19px ${FONT}`;
  const w = ctx.measureText(label).width + 48;
  ctx.fillStyle = "rgba(69,26,3,0.88)"; rr(ctx, W / 2 - w / 2, 146, w, 36, 18); ctx.fill();
  ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, W / 2, 170, `bold 19px ${FONT}`, "#fef3c7", "center");
}

export function drawScene(ctx, view) {
  drawSky(ctx, view.time);
  drawSheet(ctx);
  drawBrushTrail(ctx, view);
  drawAim(ctx, view);
  drawReplay(ctx, view);
  const stones = [...view.state.stones].sort((a, b) => a.z - b.z);
  for (const s of stones) {
    if (s.out) continue;
    drawStone(ctx, px(s.x), pz(s.z), SHEET.stoneR * SCALE, s.team, s.rot);
  }
  drawSweepers(ctx, view);
  drawParticles(ctx, view);
  drawHud(ctx, view);
  drawScorecard(ctx, view);
  drawControls(ctx, view);
  drawHouseZoom(ctx, view);
  drawSnow(ctx, view.time);
  if (view.phase === "menu") drawMenu(ctx, view);
  drawOverlay(ctx, view);
}
