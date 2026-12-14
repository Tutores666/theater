import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3.0.0";
export { OBR };
export const NS = "com.cutscene-theater";
export const KEY = NS + "/library", CH = NS + "/msg";
export const PLAYER = NS + "/player", EDITOR = NS + "/editor", ZONE = NS + "/zone", ONLOAD = NS + "/onload";
export const uid = () => Math.random().toString(36).slice(2, 9);

export async function getLib() {
  const m = await OBR.room.getMetadata();
  return m[KEY]?.items ?? null;
}
export const setLib = (items) => OBR.room.setMetadata({ [KEY]: { items } });
export const playCs = (id) => OBR.broadcast.sendMessage(CH, { type: "play", id }, { destination: "ALL" });
export const stopAll = () => OBR.broadcast.sendMessage(CH, { type: "stop" }, { destination: "ALL" });

export const blankScene = () => ({
  id: uid(), type: "scene", name: "ฉากใหม่", ground: "grass", bgColor: "", bgImage: "",
  bars: true, startBlack: true, music: "", tail: 0.8,
  actors: [{ id: "a" + uid(), name: "ตัวละคร", kind: "char", color: "#3b7ddd", x: 30, y: 70, dir: "right", size: 64 }],
  steps: [{ type: "fade", to: "clear", dur: 1 }],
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
