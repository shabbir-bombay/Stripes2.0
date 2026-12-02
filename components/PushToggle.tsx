"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";
import { ALERT_HELP, alertState, stopAlerts, turnOnAlerts, type AlertState } from "./push";

type State = "loading" | AlertState;

/** Turns phone alerts on or off for this device, as a row at the top of Alerts. Hidden where the server has no alerts set up (e.g. locally). */
export function PushToggle({ offText }: { offText: string }) {
  const [state, setState] = useState<State>("loading");
  const [key, setKey] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    alertState().then(({ state, key }) => {
      setKey(key);
      setState(state);
    });
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(undefined);
    try {
      setState(await turnOnAlerts(key!));
    } catch (e) {
      setError((e as Error).message || "Couldn't turn on alerts. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    await stopAlerts();
    setState("off");
    setBusy(false);
  }

  if (state === "loading" || state === "hidden") return null;
  const text = {
    on: "On. You'll get these even with the screen locked.",
    off: offText,
    ...ALERT_HELP,
  }[state];
  return (
    <section className="list" aria-labelledby="alerts-title">
      <div className="list-item center">
        <div>
          <h2 id="alerts-title" className="list-item-title">Phone alerts</h2>
          <p className="list-item-meta">{text}</p>
          {error && <p role="alert" className="field-error">{error}</p>}
        </div>
        {state === "off" && <Button size="small" onClick={turnOn} disabled={busy}>{busy ? "Turning on…" : "Turn on"}</Button>}
        {state === "on" && <Button size="small" variant="tonal" onClick={turnOff} disabled={busy}>Turn off</Button>}
      </div>
    </section>
  );
}
