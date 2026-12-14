// Cutscene engine: compile steps -> timeline, evaluate state at time t, draw to canvas.
export const W = 960, H = 540;
export const FONT = `"DotGothic16","Kanit",sans-serif`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const hex = (h) => { const n = parseInt(String(h).replace("#", ""), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const mod = (v, n) => ((v % n) + n) % n;
export const nums = (q) => String(q ?? "").split(",").map((x) => x.trim()).filter(Boolean).map(Number).filter((n) => !isNaN(n));

export const stepDur = (s) => {
  if (s.type === "say") return s.dur || Math.max(1.8, (s.text || "").length * 0.06 + 1.3);
  if (s.type === "show" || s.type === "hide" || s.type === "face" || s.type === "sfx" || s.type === "weather") return 0;
  return Math.max(0, +s.dur || 0);
};

export function compile(cs) {
  const evs = []; let groupEnd = 0, lastStart = 0;
  for (const s of cs.steps || []) {
    const dur = stepDur(s);
    const start = (s.with ? lastStart : groupEnd) + (+s.delay || 0);
    lastStart = s.with ? lastStart : groupEnd;
    groupEnd = Math.max(groupEnd, start + dur);
    evs.push({ ...s, start, dur, end: start + dur, _i: evs.length });
  }
  evs.sort((a, b) => a.start - b.start);
  return { evs, total: groupEnd + (cs.tail ?? 0.8) };
}

function actorState(a, evs, t) {
    const st = { a, x: a.x, y: a.y, dir: a.dir || "down", vis: !a.hidden, walk: false, run: false, z: 0, rot: 0, emote: null };
    for (const e of evs) {
      if (e.start > t) break;
      if (e.actor !== a.id) continue;
      const k = e.dur ? clamp((t - e.start) / e.dur, 0, 1) : 1, done = t >= e.end;
      if (e.type === "move") {
        const dx = e.x - st.x, dy = e.y - st.y;
        if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) st.dir = Math.abs(dx) >= Math.abs(dy) * 0.8 ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
        st.rot += Math.hypot(dx, dy) * 0.22 * k * (dx < 0 ? -1 : 1);
        const len = Math.hypot(dx, dy) || 1, bend = (e.curve || 0) * 4 * k * (1 - k), sx = st.x, sy = st.y;
        st.x = lerp(sx, e.x, k) - (dy / len) * bend; st.y = lerp(sy, e.y, k) + (dx / len) * bend;
        if (!done) { st.walk = true; st.run = !!e.run; }
      } else if (e.type === "jump" && !done) st.z = (e.h || 40) * 4 * k * (1 - k);
      else if (e.type === "face") st.dir = e.dir;
      else if (e.type === "show") { st.vis = true; if (e.x != null) { st.x = e.x; st.y = e.y; } }
      else if (e.type === "hide") st.vis = false;
      else if (e.type === "emote" && !done) st.emote = e.kind;
      else if (e.type === "pose" && !done) { const fr = nums(e.frames || "0,1,2"); st.pose = { row: e.row || 0, frames: fr.length ? fr : [0], fps: e.fps || 6, t0: e.start }; }
    }
  return st;
}

export function evalAt(cs, evs, t) {
  const S = { actors: [], say: null, shake: [0, 0], fade: cs.startBlack ? 1 : 0, flash: 0, weather: null, tint: { r: 0, g: 0, b: 0, a: 0 }, cam: { x: 50, y: 50, z: 1 } };
  const byId = Object.fromEntries((cs.actors || []).map((a) => [a.id, a]));
  S.actors = (cs.actors || []).map((a) => actorState(a, evs, t));
  S.puffs = []; S.ghosts = []; S.bursts = [];
  for (const st of S.actors) {
    const a = st.a;
    if (a.dust) for (let j = Math.max(0, Math.floor((t - 0.5) / 0.12)); j <= Math.floor(t / 0.12); j++) {
      const ts = j * 0.12, q = actorState(a, evs, ts);
      if (q.walk && q.run && q.vis) S.puffs.push({ x: q.x, y: q.y, k: (t - ts) / 0.5, i: j });
    }
    if (a.trail && st.walk && st.run) for (let i = 1; i <= 3; i++) { const g2 = actorState(a, evs, Math.max(0, t - i * 0.07)); g2.vis = st.vis; S.ghosts.push({ st: g2, alpha: 0.28 / i }); }
  }
  for (const e of evs) {
    if (e.start > t) break;
    const k = e.dur ? clamp((t - e.start) / e.dur, 0, 1) : 1, done = t >= e.end;
    if (e.type === "say" && !done) S.say = { name: byId[e.actor]?.name || "", color: byId[e.actor]?.color, portrait: byId[e.actor]?.portrait, text: e.text || "", n: Math.floor((t - e.start) * 28), blink: Math.floor(t * 2.5) % 2 };
    else if (e.type === "shake" && !done) { const p = (e.power || 4) * (1 - k); S.shake = [Math.sin(t * 91) * p, Math.cos(t * 73) * p]; }
    else if (e.type === "fade") S.fade = lerp(S.fade, e.to === "black" ? 1 : 0, ease(k));
    else if (e.type === "flash" && !done) S.flash = 1 - k;
    else if (e.type === "burst" && !done && byId[e.actor]) { const q = actorState(byId[e.actor], evs, e.start); S.bursts.push({ x: q.x, y: q.y, kind: e.kind, k, size: byId[e.actor].size || 64, seed: e._i }); }
    else if (e.type === "weather") S.weather = !e.kind || e.kind === "none" ? null : { kind: e.kind, power: e.power ?? 1, t0: e.start };
    else if (e.type === "tint") { const c = hex(e.color || "#000000"), T = S.tint, kk = ease(k); if (T.a < 0.001) [T.r, T.g, T.b] = c; T.r = lerp(T.r, c[0], kk); T.g = lerp(T.g, c[1], kk); T.b = lerp(T.b, c[2], kk); T.a = lerp(T.a, e.alpha ?? 0.3, kk); }
    else if (e.type === "camera") {
      const c = S.cam, kk = ease(k), f = e.actor && S.actors.find((q) => q.a.id === e.actor);
      c.x = lerp(c.x, f ? f.x : e.x ?? 50, kk); c.y = lerp(c.y, f ? f.y - 8 : e.y ?? 50, kk); c.z = lerp(c.z, e.zoom || 1, kk);
    }
  }
  return S;
}

const imgCache = new Map();
export function loadImg(url) {
  if (!url) return null;
  if (!imgCache.has(url)) { const i = new Image(); i.crossOrigin = "anonymous"; i.src = url; imgCache.set(url, i); }
  const i = imgCache.get(url); return i.complete && i.naturalWidth ? i : null;
}

const GROUNDS = { grass: ["#5d9a4a", "#4f8a3f", "#79b35f"], night: ["#1c2748", "#16203d", "#2c3a66"], stone: ["#8a8478", "#797366", "#9c9688"], sand: ["#d8c088", "#c8ae72", "#e6d3a2"] };
let groundCache = {};
function ground(cs) {
  const key = (cs.bgColor || "") + cs.ground;
  if (groundCache[key]) return groundCache[key];
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), [base, dark, light] = GROUNDS[cs.ground] || GROUNDS.grass;
  g.fillStyle = cs.bgColor || base; g.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() > 0.5 ? dark : light; g.globalAlpha = 0.5; g.fillRect(Math.floor(rnd() * W / 4) * 4, Math.floor(rnd() * H / 4) * 4, 4, 4); }
  g.globalAlpha = 1;
  const sky = g.createLinearGradient(0, 0, 0, H * 0.28); sky.addColorStop(0, "rgba(0,0,0,.28)"); sky.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = sky; g.fillRect(0, 0, W, H * 0.28);
  return (groundCache[key] = c);
}

function drawPlaceholder(g, st, t, size) {
  const a = st.a, s = size / 64, ph = st.walk ? t * (st.run ? 14 : 8) : 0;
  const swing = st.walk ? Math.sin(ph) * 6 : 0, bob = st.walk ? Math.abs(Math.sin(ph)) * 2 : 0;
  g.save(); g.scale(s, s); g.translate(0, -bob);
  g.fillStyle = "#2a2433"; // legs
  g.fillRect(-9, -18, 7, 18 + swing * 0.3); g.fillRect(2, -18, 7, 18 - swing * 0.3);
  g.fillStyle = a.color || "#3b7ddd"; g.beginPath(); g.roundRect(-13, -42, 26, 28, 6); g.fill();
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(-13, -30, 26, 4);
  const arm = st.walk ? swing : 0; g.fillStyle = a.color || "#3b7ddd";
  g.fillRect(-18, -40 + arm * 0.3, 5, 17); g.fillRect(13, -40 - arm * 0.3, 5, 17);
  g.fillStyle = "#f2cfa5"; g.beginPath(); g.arc(0, -52, 12, 0, 7); g.fill();
  g.fillStyle = a.hair || "#43302a"; g.beginPath(); g.arc(0, -55, 12.5, Math.PI, 0); g.fill();
  if (st.dir === "up") g.fillRect(-12.5, -56, 25, 9);
  g.fillStyle = "#1d1a24";
  if (st.dir === "down") { g.fillRect(-6, -52, 3, 4); g.fillRect(3, -52, 3, 4); }
  else if (st.dir === "left") g.fillRect(-9, -52, 3, 4);
  else if (st.dir === "right") g.fillRect(6, -52, 3, 4);
  g.restore();
}

function drawActor(g, st, t) {
  const a = st.a, size = a.size || 64, px = st.x * W / 100, py = st.y * H / 100;
  g.fillStyle = "rgba(0,0,0,.28)"; const sh = 1 - st.z / 160;
  g.beginPath(); g.ellipse(px, py, size * 0.3 * sh, size * 0.09 * sh, 0, 0, 7); g.fill();
  g.save(); g.translate(px, py - st.z); g.imageSmoothingEnabled = false;
  const img = loadImg(a.image);
  if (a.kind === "prop") {
    g.translate(0, -size / 2); g.rotate(st.rot);
    if (img) g.drawImage(img, -size / 2, -size / 2, size, size * img.naturalHeight / img.naturalWidth);
    else { g.font = `${size}px serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(a.emoji || "🪨", 0, 0); }
  } else if (img) {
    const cols = a.cols || 3, rows = a.rows || 4, fw = img.naturalWidth / cols, fh = img.naturalHeight / rows;
    const order = (a.rowOrder || "down,left,right,up").split(",").map((q) => q.trim());
    let row = clamp(order.indexOf(st.dir), 0, rows - 1);
    const wf = nums(a.walkFrames), seq = wf.length ? wf : cols === 3 ? [0, 1, 2, 1] : [...Array(cols).keys()];
    let f = st.walk ? seq[Math.floor(t * (st.run ? 10 : 6)) % seq.length] : a.idleFrame ?? (cols === 3 ? 1 : 0);
    if (st.pose) { const p = st.pose; row = clamp(p.row, 0, rows - 1); f = p.frames[Math.floor((t - p.t0) * p.fps) % p.frames.length]; }
    f = clamp(f, 0, cols - 1);
    const dh = size, dw = size * fw / fh, bob = st.walk ? Math.abs(Math.sin(t * (st.run ? 14 : 8))) : 0;
    g.drawImage(img, f * fw, row * fh, fw, fh, -dw / 2, -dh - bob, dw, dh);
  } else drawPlaceholder(g, st, t, size);
  g.restore();
  if (st.emote) {
    const bx = px + size * 0.28, by = py - st.z - size - 14 + Math.sin(t * 10) * 1.5;
    g.fillStyle = "#fff"; g.strokeStyle = "#1b2150"; g.lineWidth = 2;
    g.beginPath(); g.roundRect(bx - 14, by - 26, 28, 26, 6); g.moveTo(bx - 4, by); g.lineTo(bx - 8, by + 8); g.lineTo(bx + 4, by); g.fill(); g.stroke();
    g.fillStyle = st.emote === "!" ? "#d2362f" : "#1b2150"; g.font = `bold 20px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(st.emote, bx, by - 12);
  }
}

const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
function wrap(g, text, maxW) {
  const parts = seg ? [...seg.segment(text)].map((x) => x.segment) : text.split(/(?<= )/);
  const lines = []; let cur = "";
  for (const p of parts) { if (g.measureText(cur + p).width > maxW && cur) { lines.push(cur); cur = p.trimStart(); } else cur += p; }
  lines.push(cur); return lines;
}

function drawDialogue(g, d) {
  const x = 60, w = W - 120, h = 138, y = H - h - 34;
  const grad = g.createLinearGradient(0, y, 0, y + h); grad.addColorStop(0, "#27358f"); grad.addColorStop(1, "#0f1750");
  g.fillStyle = grad; g.strokeStyle = "#f3f5ff"; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.stroke();
  g.strokeStyle = "rgba(160,180,255,.45)"; g.lineWidth = 1; g.beginPath(); g.roundRect(x + 5, y + 5, w - 10, h - 10, 7); g.stroke();
  g.textAlign = "left"; g.textBaseline = "top"; g.font = `22px ${FONT}`;
  if (d.name) {
    g.font = `20px ${FONT}`; const nw = g.measureText(d.name).width + 34;
    g.fillStyle = "#0f1750"; g.strokeStyle = "#f3f5ff"; g.lineWidth = 2; g.beginPath(); g.roundRect(x + 18, y - 17, nw, 32, 8); g.fill(); g.stroke();
    g.fillStyle = d.color || "#ffd76a"; g.beginPath(); g.arc(x + 34, y - 1, 5, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.fillText(d.name, x + 46, y - 11);
  }
  g.font = `24px ${FONT}`; g.fillStyle = "#fff";
  let left = d.n;
  const pi = loadImg(d.portrait), off = pi ? 128 : 0;
  if (pi) {
    const m = Math.min(pi.naturalWidth, pi.naturalHeight);
    g.save(); g.beginPath(); g.roundRect(x + 18, y + 14, 110, 110, 8); g.clip();
    g.drawImage(pi, (pi.naturalWidth - m) / 2, (pi.naturalHeight - m) / 2, m, m, x + 18, y + 14, 110, 110); g.restore();
    g.strokeStyle = "#f3f5ff"; g.lineWidth = 2; g.beginPath(); g.roundRect(x + 18, y + 14, 110, 110, 8); g.stroke();
  }
  g.fillStyle = "#fff";
  wrap(g, d.text, w - 56 - off).slice(0, 3).forEach((ln, i) => {
    const part = ln.slice(0, Math.max(0, left)); left -= ln.length;
    g.fillText(part, x + 28 + off, y + 26 + i * 34);
  });
  if (left > 0 && d.blink) { g.fillStyle = "#ffd76a"; g.beginPath(); g.moveTo(x + w - 40, y + h - 28); g.lineTo(x + w - 24, y + h - 28); g.lineTo(x + w - 32, y + h - 18); g.fill(); }
}

function drawPuff(g, p) {
  g.fillStyle = `rgba(225,210,175,${0.5 * (1 - p.k)})`; g.beginPath();
  g.arc(p.x * W / 100 + Math.sin(p.i) * 6, p.y * H / 100 - p.k * 14, 4 + p.k * 10, 0, 7); g.fill();
}
function drawBurst(g, b) {
  const fx = b.x * W / 100, fy = b.y * H / 100, cy = fy - b.size * 0.4, k = b.k, a = 1 - k;
  g.save();
  if (b.kind === "ring") { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 1 + 4 * a; g.beginPath(); g.ellipse(fx, fy, 10 + k * 80, (10 + k * 80) * 0.4, 0, 0, 7); g.stroke(); }
  else if (b.kind === "spark") {
    g.strokeStyle = `rgba(255,225,120,${a})`; g.lineWidth = 1 + 3 * a; g.beginPath();
    for (let i = 0; i < 10; i++) { const ang = i * 0.628 + rnd(b.seed, i) * 0.5, r0 = 8 + k * 44, r1 = r0 + 14 * a + 4; g.moveTo(fx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); g.lineTo(fx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); }
    g.stroke();
  } else if (b.kind === "dust") {
    g.fillStyle = `rgba(225,210,175,${0.55 * a})`;
    for (let i = 0; i < 8; i++) { const ang = i * 0.785; g.beginPath(); g.arc(fx + Math.cos(ang) * (8 + k * 34), fy - Math.abs(Math.sin(ang)) * k * 18, 5 + k * 9, 0, 7); g.fill(); }
  } else if (b.kind === "heal") {
    g.fillStyle = `rgba(126,224,138,${a})`;
    for (let i = 0; i < 6; i++) { const px = fx + (i - 2.5) * 14, py = cy - k * 60 - (i % 2) * 10; g.fillRect(px - 6, py - 2, 12, 4); g.fillRect(px - 2, py - 6, 4, 12); }
  }
  g.restore();
}

function drawWeather(g, w, t) {
  const n = Math.floor(({ rain: 260, snow: 140, leaves: 36, sparkle: 50, dust: 70 }[w.kind] || 0) * w.power);
  g.save(); g.globalAlpha = Math.min(1, (t - w.t0) / 1.2);
  if (w.kind === "rain") {
    g.strokeStyle = "rgba(195,215,255,.6)"; g.lineWidth = 1.4; g.beginPath();
    for (let i = 0; i < n; i++) { const sp = 700 + rnd(i, 3) * 300, x = mod(rnd(i, 1) * W - t * sp * 0.12, W), y = mod(rnd(i, 2) * H + t * sp, H); g.moveTo(x, y); g.lineTo(x - 2.4, y + 20); }
    g.stroke();
  } else if (w.kind === "snow" || w.kind === "dust") {
    const snow = w.kind === "snow"; g.fillStyle = snow ? "rgba(255,255,255,.88)" : "rgba(235,220,185,.38)"; g.beginPath();
    for (let i = 0; i < n; i++) {
      const c = rnd(i, 3), x = mod(rnd(i, 1) * W + (snow ? Math.sin(t * 0.8 + i) * 30 : t * (10 + c * 14)), W), y = mod(rnd(i, 2) * H + (snow ? t * (40 + c * 50) : -t * (4 + c * 6) + Math.sin(t + i) * 10), H), r = snow ? 1.5 + c * 2.5 : 1 + c * 2;
      g.moveTo(x + r, y); g.arc(x, y, r, 0, 7);
    }
    g.fill();
  } else if (w.kind === "leaves") {
    const cols = ["#d9822b", "#8fb339", "#c24d2c"];
    for (let i = 0; i < n; i++) {
      const c = rnd(i, 3), x = mod(rnd(i, 1) * W + t * (40 + c * 30) + Math.sin(t * 2 + i) * 20, W), y = mod(rnd(i, 2) * H + t * (30 + c * 40), H);
      g.fillStyle = cols[i % 3]; g.beginPath(); g.ellipse(x, y, 6, 3, t * 2 + i, 0, 7); g.fill();
    }
  } else if (w.kind === "sparkle") {
    for (let i = 0; i < n; i++) {
      const a = Math.pow(Math.sin(t * 3 + i * 7) * 0.5 + 0.5, 3), s = 1.5 + rnd(i, 3) * 3, x = rnd(i, 1) * W, y = rnd(i, 2) * H;
      g.fillStyle = `rgba(255,236,160,${a})`; g.fillRect(x - s, y - 0.8, s * 2, 1.6); g.fillRect(x - 0.8, y - s, 1.6, s * 2);
    }
  }
  g.restore();
}

export function draw(g, cs, S, t) {
  g.save(); g.clearRect(0, 0, W, H);
  const { cam } = S;
  g.translate(W / 2 + S.shake[0], H / 2 + S.shake[1]); g.scale(cam.z, cam.z); g.translate(-cam.x * W / 100, -cam.y * H / 100);
  const bg = loadImg(cs.bgImage);
  if (bg) g.drawImage(bg, 0, 0, W, H); else g.drawImage(ground(cs), 0, 0);
  S.puffs.forEach((q) => q.k <= 1 && drawPuff(g, q));
  S.ghosts.forEach((q) => { if (q.st.vis) { g.globalAlpha = q.alpha; drawActor(g, q.st, t); g.globalAlpha = 1; } });
  S.actors.filter((s) => s.vis).sort((a, b) => a.y - b.y).forEach((s) => drawActor(g, s, t));
  S.bursts.forEach((b) => drawBurst(g, b));
  g.restore();
  if (S.weather) drawWeather(g, S.weather, t);
  if (S.tint.a > 0.002) { g.fillStyle = `rgba(${S.tint.r | 0},${S.tint.g | 0},${S.tint.b | 0},${S.tint.a})`; g.fillRect(0, 0, W, H); }
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.42)");
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (S.flash > 0) { g.fillStyle = `rgba(255,255,255,${S.flash})`; g.fillRect(0, 0, W, H); }
  if (S.say) drawDialogue(g, S.say);
  if (cs.bars) { g.fillStyle = "#000"; g.fillRect(0, 0, W, 34); g.fillRect(0, H - 34, W, 34); }
  if (S.fade > 0) { g.fillStyle = `rgba(0,0,0,${S.fade})`; g.fillRect(0, 0, W, H); }
}

export function sfxTick(evs, a, b) {
  for (const e of evs) if (e.type === "sfx" && e.url && e.start > a && e.start <= b) {
    const au = new Audio(e.url); au.volume = clamp(e.vol ?? 0.8, 0, 1); au.play().catch(() => {});
  }
}
