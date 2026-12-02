// The browser side of push alerts: the service worker in public/sw.js shows them.

import { api } from "./api";
import type { PushKey, PushSubscriptionInput } from "@/lib/types";

/** Where this device stands. "hidden": the server has no alerts set up (locally), so nothing is offered. */
export type AlertState = "hidden" | "no" | "install-first" | "blocked" | "off" | "on";

/** Push needs a service worker and the Push API. iPhones only have them once Stripes is added to the Home Screen. */
export function pushSupport(): "yes" | "install-first" | "no" {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "yes";
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return iOS && !standalone ? "install-first" : "no";
}

/** This browser's current subscription, if alerts are on. */
export async function currentSubscription() {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The server key in the form `subscribe` wants. */
export function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** Turns alerts off for this browser, here and on the server. Used before signing out, so the next person's phone doesn't get yours. */
export async function stopAlerts() {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await fetch("/api/push/subscriptions", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

/**
 * Checks this device, and returns the server key needed to turn alerts on. When alerts are already on, the server
 * is told again, in case someone else used this phone since.
 */
export async function alertState(): Promise<{ state: AlertState; key?: string }> {
  try {
    const { publicKey } = await api<PushKey>("/api/push/key");
    if (!publicKey) return { state: "hidden" };
    const support = pushSupport();
    if (support !== "yes") return { state: support, key: publicKey };
    if (Notification.permission === "denied") return { state: "blocked", key: publicKey };
    await navigator.serviceWorker.register("/sw.js");
    const subscription = await currentSubscription();
    if (subscription) await api("/api/push/subscriptions", "POST", subscription.toJSON() as PushSubscriptionInput);
    return { state: subscription ? "on" : "off", key: publicKey };
  } catch {
    return { state: "hidden" };
  }
}

/** Asks for permission and subscribes. Must run from a tap: browsers only show the permission prompt then. */
export async function turnOnAlerts(key: string): Promise<"on" | "blocked"> {
  if ((await Notification.requestPermission()) !== "granted") return "blocked";
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await api("/api/push/subscriptions", "POST", subscription.toJSON() as PushSubscriptionInput);
  return "on";
}

/** What to tell someone whose alerts aren't on. */
export const ALERT_HELP = {
  "install-first": "On iPhone, add Stripes to your Home Screen first: tap Share, then “Add to Home Screen”. Open Stripes from there and turn alerts on.",
  blocked: "Alerts are blocked for this site. Allow notifications in your browser's settings, then come back.",
  no: "This browser can't show alerts.",
};
