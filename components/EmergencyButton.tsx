"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";

/**
 * A driver's red Emergency chip. Tapping asks first, then alerts every admin and every other driver on shift.
 * Call 911 is always in the confirm, because an alert to staff is not a call for help.
 */
export function EmergencyButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<number>();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // The "sent" notice clears itself.
  useEffect(() => {
    if (sent === undefined) return;
    const timer = setTimeout(() => setSent(undefined), 8000);
    return () => clearTimeout(timer);
  }, [sent]);

  function show() {
    setError(undefined);
    setOpen(true);
  }

  async function send() {
    setBusy(true);
    setError(undefined);
    try {
      const { sentTo } = await api<{ sentTo: number }>("/api/driver/emergency", "POST");
      setSent(sentTo);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="chip emergency" onClick={show}>
        Emergency
      </button>
      {sent !== undefined && (
        <p role="status" className="chip emergency-sent">
          Alert sent to {sent} {sent === 1 ? "person" : "people"}.
        </p>
      )}
      <dialog
        ref={dialog}
        className="action-sheet"
        aria-label="Emergency alert"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && setOpen(false)}
      >
        <div className="action-group">
          <p>Send an emergency alert? Admins and drivers on shift get it right away, with your location.</p>
          {error && <p role="alert" className="field-error">{error}</p>}
          <button type="button" className="destructive" disabled={busy} onClick={send}>
            {busy ? "Sending…" : "Send alert"}
          </button>
          <a href="tel:911" className="sheet-link">Call 911</a>
        </div>
        <div className="action-group">
          <button type="button" className="close" onClick={() => setOpen(false)}>
            Back
          </button>
        </div>
      </dialog>
    </>
  );
}
