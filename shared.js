import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3.0.0";
export { OBR };
import { compile } from "./engine.js";
export const NS = "com.cutscene-theater";
export const KEY = NS + "/library", CH = NS + "/msg";
export const PLAYER = NS + "/player", EDITOR = NS + "/editor", ZONE = NS + "/zone", ONLOAD = NS + "/onload";
export const uid = () => Math.random().toString(36).slice(2, 9);

export async function getLib() {
  const m = await OBR.room.getMetadata();
  return m[KEY]?.items ?? null;
}
export const setLib = (items) => OBR.room.setMetadata({ [KEY]: { items } });
export const NOW = NS + "/now", READY = NS + "/ready", ENTER = NS + "/enter";
export const stopAll = () => OBR.broadcast.sendMessage(CH, { type: "stop" }, { destination: "ALL" });

// When the playback should end (ms epoch). Late joiners use this to decide whether to catch up.
export function endAt(cs, at) {
  if (cs.type === "scene") return at + (compile(cs).total + 1) * 1000;
  if (cs.type === "live") return at + ((cs.duration || 10) + 1) * 1000;
  if (cs.type === "image") return at + ((cs.dur || 5) + 1) * 1000;
  return at + 3 * 3600e3;
}
// Everyone starts at the same wall-clock moment (`at`); anyone who loads later joins mid-way.
export async function playCs(id, lead = 1500) {
  const cs = ((await getLib()) || []).find((c) => c.id === id); if (!cs) return;
  const at = Date.now() + lead;
  await OBR.room.setMetadata({ [NOW]: { id, at, end: endAt(cs, at) } });
  return OBR.broadcast.sendMessage(CH, { type: cs.type === "live" ? "live" : "play", id, at }, { destination: "ALL" });
}

export const blankScene = () => ({
  id: uid(), type: "scene", name: "ฉากใหม่", ground: "grass", bgColor: "", bgImage: "",
  bars: true, startBlack: true, music: "", tail: 0.8,
  actors: [
    { id: "hero", name: "ตัวเอก", kind: "char", color: "#3b7ddd", x: 25, y: 72, dir: "right", size: 64 },
    { id: "friend", name: "เพื่อน", kind: "char", color: "#e0707a", x: 72, y: 70, dir: "left", size: 64 },
  ],
  steps: [
    { type: "fade", to: "clear", dur: 1 },
    { type: "move", actor: "hero", x: 52, y: 72, dur: 2.2 },
    { type: "say", actor: "hero", text: "แก้ข้อความนี้ได้เลย หรือกดปุ่มในแท็บ “เริ่มเลย” เพื่อเพิ่มอย่างอื่น" },
    { type: "emote", actor: "friend", kind: "!", dur: 1 },
  ],
});

export const sampleScene = () => ({
  id: uid(), type: "scene", name: "ตัวอย่าง: หมู่บ้านยามเช้า", ground: "grass", bgColor: "", bgImage: "",
  bars: true, startBlack: true, music: "", tail: 1,
  actors: [
    { id: "hero", name: "เรน", kind: "char", color: "#3b7ddd", x: 8, y: 74, dir: "right", size: 64, dust: true },
    { id: "vil", name: "ลุงสม", kind: "char", color: "#c2703d", x: 66, y: 66, dir: "left", size: 60 },
    { id: "rock", name: "หิน", kind: "prop", emoji: "🪨", x: -12, y: 80, size: 84, dust: true },
  ],
  steps: [
    { type: "fade", to: "clear", dur: 1.4 },
    { type: "tint", color: "#ffb36b", alpha: 0.16, dur: 0.1, with: true },
    { type: "weather", kind: "leaves", power: 0.6, with: true },
    { type: "move", actor: "hero", x: 46, y: 72, dur: 3 },
    { type: "say", actor: "vil", text: "โอ้ นักเดินทางหรือ? ระวังไว้นะ เมื่อคืนมีเสียงดังลั่นมาจากบนเขา" },
    { type: "emote", actor: "hero", kind: "?", dur: 1.2 },
    { type: "say", actor: "hero", text: "เสียงอะไรเหรอครับ?" },
    { type: "shake", power: 5, dur: 2.6 },
    { type: "emote", actor: "vil", kind: "!", dur: 1, with: true },
    { type: "move", actor: "rock", x: 112, y: 80, dur: 3.4, run: true, spin: true, with: true },
    { type: "jump", actor: "hero", h: 54, dur: 0.7, with: true, delay: 1.35 },
    { type: "burst", actor: "hero", kind: "dust", dur: 0.7, with: true, delay: 2.05 },
    { type: "say", actor: "hero", text: "หะ… หินก้อนยักษ์!?" },
    { type: "fade", to: "black", dur: 1.2 },
  ],
});

// Parse a YouTube link (watch, youtu.be, shorts, embed, live) -> { id, start } or null
export function ytId(url) {
  try {
    const u = new URL(url.trim()); let id = "";
    if (/(^|\.)youtu\.be$/.test(u.hostname)) id = u.pathname.slice(1).split("/")[0];
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) id = u.searchParams.get("v") || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1] || "";
    if (!/^[\w-]{11}$/.test(id)) return null;
    const t = u.searchParams.get("t") || u.searchParams.get("start") || "", m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    return { id, start: m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0 };
  } catch { return null; }
}

// ---------- live-map cutscenes (animate real tokens on the map) ----------
export const LIVE = NS + "/live", REC = NS + "/rec";
export const sayDur = (s) => Math.max(1.8, (s || "").length * 0.06 + 1.3);
export const playLive = (id) => playCs(id, 2200);
export const local = (m) => OBR.broadcast.sendMessage(CH, m, { destination: "LOCAL" });
export const evDur = (e) => (e.k === "say" ? e.dur || sayDur(e.text) : e.dur || 1);

function d3(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const k = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2));
  return Math.hypot(ap[0] - k * ab[0], ap[1] - k * ab[1], ap[2] - k * ab[2]);
}
// Ramer-Douglas-Peucker on (x, y, time) so paths stay small enough for room metadata
export function simplify(pts, eps = 3, K = 40) {
  if (pts.length < 3) return pts;
  const P = pts.map(([t, x, y]) => [x, y, t * K]), keep = pts.map(() => false); keep[0] = keep[pts.length - 1] = true;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, ix = -1;
    for (let i = a + 1; i < b; i++) { const d = d3(P[i], P[a], P[b]); if (d > m) { m = d; ix = i; } }
    if (m > eps && ix > 0) { keep[ix] = true; st.push([a, ix], [ix, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
export function sampleTrack(tr, t) {
  if (!tr?.length) return null;
  if (t <= tr[0][0]) return [tr[0][1], tr[0][2]];
  const L = tr[tr.length - 1]; if (t >= L[0]) return [L[1], L[2]];
  let i = 0; while (tr[i + 1][0] < t) i++;
  const a = tr[i], b = tr[i + 1], k = (t - a[0]) / (b[0] - a[0] || 1);
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
export function parseLive(text) {
  const ev = [];
  for (const raw of text.split("\n")) {
    const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s+(\S+)\s*(.*)$/); if (!m) continue;
    const t = +m[1], k = m[2], r = m[3];
    if (k === "พูด") { const q = r.match(/^(.+?)\s*[:：]\s*(.+)$/); ev.push(q ? { t, k: "say", name: q[1], text: q[2] } : { t, k: "say", name: "", text: r }); }
    else if (k === "สั่น") ev.push({ t, k: "shake", dur: +r || 1 });
    else if (k === "แฟลช") ev.push({ t, k: "flash" });
    else if (k === "มืด") ev.push({ t, k: "fade", to: "black", dur: +r || 1 });
    else if (k === "สว่าง") ev.push({ t, k: "fade", to: "clear", dur: +r || 1 });
    else if (k === "กล้อง") ev.push({ t, k: "focus", name: r });
  }
  return ev.sort((a, b) => a.t - b.t);
}
export const fmtLive = (ev) => ev.map((e) => `${e.t} ` + ({
  say: `พูด ${e.name ? e.name + ": " : ""}${e.text}`, shake: `สั่น ${e.dur || ""}`, flash: "แฟลช",
  fade: `${e.to === "black" ? "มืด" : "สว่าง"} ${e.dur || ""}`, focus: `กล้อง ${e.name}`,
}[e.k] || "")).map((l) => l.trim()).join("\n");
