"use client";

import { useState } from "react";
import { Button } from "./Button";
import { useInbox } from "./notifications";
import { PushToggle } from "./PushToggle";
import { campusDateTime } from "./time";

/** Unread driver emergencies, as red cards at the top of every admin page, until an admin marks each handled. */
export function EmergencyAlerts() {
  const { notifications, markRead } = useInbox();
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const alerts = notifications?.filter((note) => note.type === "emergency" && !note.read) ?? [];

  async function handle(id: string) {
    setBusyId(id);
    setError(undefined);
    try {
      await markRead([id]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <div className="page wide stack">
      {alerts.map((note) => (
        <div key={note.id} role="alert" className="emergency-card">
          <p className="strong">{note.text}</p>
          <p className="small num">{campusDateTime(note.createdAt)}</p>
          <Button variant="danger" disabled={busyId === note.id} onClick={() => handle(note.id)}>
            {busyId === note.id ? "Saving…" : "Mark handled"}
          </Button>
        </div>
      ))}
      {error && <p role="alert" className="form-error">{error}</p>}
      {alerts.length === 0 && <PushToggle offText="Get emergency alerts on this device" />}
    </div>
  );
}
