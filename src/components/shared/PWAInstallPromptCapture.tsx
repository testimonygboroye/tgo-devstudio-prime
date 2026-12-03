"use client";

import { useEffect } from "react";

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
const subscribers = new Set<(event: InstallPromptEvent | null) => void>();

export function getDeferredInstallPrompt() {
  return deferredPrompt;
}

export function subscribeInstallPrompt(callback: (event: InstallPromptEvent | null) => void) {
  subscribers.add(callback);
  callback(deferredPrompt);
  return () => { subscribers.delete(callback); };
}

export function consumeInstallPrompt() {
  deferredPrompt = null;
  subscribers.forEach((callback) => callback(null));
}

export default function PWAInstallPromptCapture() {
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt = event as InstallPromptEvent;
      subscribers.forEach((callback) => callback(deferredPrompt));
    };
    const onInstalled = () => consumeInstallPrompt();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
