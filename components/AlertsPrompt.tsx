"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { ALERT_HELP, turnOnAlerts, type AlertState } from "./push";

/**
 * Asked every time a student requests a ride while this device's alerts aren't on: turn them on (the tap that
 * browsers require for the permission prompt), or request without them. Either way the ride is requested after;
 * Escape or a tap outside goes back to the form without requesting.
 */
export function AlertsPrompt({ state, serverKey, onDone, onBack }: {
  /** "off", "blocked" or "install-first". */
  state: AlertState;
  serverKey?: string;
  /** Request the ride now. */
  onDone: () => void;
  onBack: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(undefined);
    try {
      const result = await turnOnAlerts(serverKey!);
      if (result === "on") return onDone();
      setNow("blocked");
    } catch (e) {
      setError((e as Error).message || "Couldn't turn on alerts. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="alert-dialog"
      aria-labelledby="alerts-prompt-title"
      aria-describedby="alerts-prompt-text"
      onClose={onBack}
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      <h2 id="alerts-prompt-title" className="sheet-title">Your alerts are off</h2>
      <p id="alerts-prompt-text" className="sub">
        {now === "off"
          ? "Turn on alerts to hear when a driver takes your ride and when your cart arrives, even with your screen locked."
          : ALERT_HELP[now as keyof typeof ALERT_HELP]}
      </p>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="stack">
        {now === "off" && (
          <Button size="big" onClick={turnOn} disabled={busy} autoFocus>
            {busy ? "Turning on…" : "Turn on alerts"}
          </Button>
        )}
        <Button variant={now === "off" ? "quiet" : "primary"} onClick={onDone} disabled={busy} autoFocus={now !== "off"}>
          Request without alerts
        </Button>
      </div>
    </dialog>
  );
}
