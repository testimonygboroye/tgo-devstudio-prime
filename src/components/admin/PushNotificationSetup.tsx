"use client";

import { useEffect, useState } from "react";

type PushState =
  | "checking"
  | "unsupported"
  | "disabled"
  | "off"
  | "on"
  | "working"
  | "error";

type ConfirmationAction = "enable" | "disable" | null;

function base64UrlToArrayBuffer(value: string): ArrayBuffer {
  const normalized = value.trim();
  const padded =
    normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);

  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }

  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new Error(
      "The server's VAPID public key is invalid. Check the notification environment variables on this hosting platform."
    );
  }

  return buffer;
}

function sameKey(
  current: ArrayBuffer | null,
  expected: ArrayBuffer
): boolean {
  if (!current) return false;

  const a = new Uint8Array(current);
  const b = new Uint8Array(expected);

  if (a.length !== b.length) return false;

  return a.every((value, index) => value === b[index]);
}

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

export default function PushNotificationSetup() {
  const [state, setState] = useState<PushState>("checking");
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] =
    useState<ConfirmationAction>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundTone, setSoundTone] = useState("chime");
  const [soundStatus, setSoundStatus] = useState("");

  function playTgoSound(tone = soundTone) {
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) { setSoundStatus("This browser does not support in-app notification audio."); return; }
      const context = new AudioContextClass();
      void context.resume();
      const patterns: Record<string, number[]> = { chime: [784, 1046], digital: [880, 660, 880], bell: [1046, 1318], soft: [523, 659] };
      const notes = patterns[tone] || patterns.chime;
      notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = tone === "digital" ? "square" : "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + index * 0.16 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.16 + 0.19);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(context.currentTime + index * 0.16);
        oscillator.stop(context.currentTime + index * 0.16 + 0.21);
      });
      window.setTimeout(() => { void context.close(); }, notes.length * 220 + 500);
    } catch { setSoundStatus("Could not play the selected notification sound."); }
  }

  useEffect(() => {
    const storedEnabled = window.localStorage.getItem("tgo-notification-sound-enabled");
    const storedTone = window.localStorage.getItem("tgo-notification-sound-tone");
    if (storedEnabled !== null) setSoundEnabled(storedEnabled === "true");
    if (storedTone && ["chime", "digital", "bell", "soft"].includes(storedTone)) setSoundTone(storedTone);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "TGO_QUERY_NOTIFICATION_SOUND") {
        event.ports?.[0]?.postMessage({ enabled: window.localStorage.getItem("tgo-notification-sound-enabled") !== "false" });
      }
      if (event.data?.type === "TGO_PLAY_NOTIFICATION_SOUND" && window.localStorage.getItem("tgo-notification-sound-enabled") !== "false") {
        playTgoSound(window.localStorage.getItem("tgo-notification-sound-tone") || "chime");
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return (
    <>
      <section aria-label="Notification sound settings" className="mx-4 my-3 rounded-xl border border-cyan-400/20 bg-slate-950/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">TGO notification sound</p><p className="mt-1 text-xs leading-5 text-slate-400">Choose a distinct sound for notifications while TGO is open. When the app is in the background, Android/Chrome controls the notification channel sound; a website cannot force a separate custom background sound.</p></div>
          <label className="flex min-h-11 items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={soundEnabled} onChange={e=>{setSoundEnabled(e.target.checked);window.localStorage.setItem("tgo-notification-sound-enabled",String(e.target.checked));setSoundStatus(e.target.checked?"TGO sound enabled for foreground notifications.":"TGO sound disabled.");}}/> Enable TGO sound</label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-400">Sound style<select aria-label="TGO notification sound style" className="ml-2 min-h-10 rounded-lg border border-white/10 bg-slate-900 px-3 text-xs text-white" value={soundTone} onChange={e=>{setSoundTone(e.target.value);window.localStorage.setItem("tgo-notification-sound-tone",e.target.value);}}><option value="chime">TGO Chime</option><option value="digital">Digital</option><option value="bell">Bell</option><option value="soft">Soft</option></select></label>
          <button type="button" disabled={!soundEnabled} onClick={()=>{playTgoSound();setSoundStatus("Playing a preview of your selected TGO sound.");}} className="min-h-10 rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:opacity-40">Test sound</button>
        </div>
        {soundStatus&&<p role="status" className="mt-2 text-[11px] text-cyan-200">{soundStatus}</p>}
      </section>
igator.serviceWorker?.removeEventListener("message", onMessage);\n  }, []);\n\n
