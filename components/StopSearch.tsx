"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Stop } from "@/lib/types";

/** Shown at once; more matches ask the student to keep typing, so the list never runs to 192 rows. */
const SHOWN = 40;

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Every typed word must start a word of the name, in any order: "burns e" and "east burns" both find "Burns Tower · East". */
export function matchStops(stops: Stop[], query: string) {
  const typed = words(query);
  if (typed.length === 0) return stops;
  return stops.filter((stop) => {
    const name = words(stop.name);
    return typed.every((word) => name.some((part) => part.startsWith(word)));
  });
}

/**
 * A stop field you can type in or pick from: a combobox with its list below the field (inside the sheet, so it is
 * never cut off by the map). `value` is the chosen stop's id, or "" while nothing valid is chosen.
 */
export function StopSearch({ id, value, stops, onChange }: {
  id: string;
  value: string;
  stops: Stop[];
  onChange: (id: string) => void;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const chosen = stops.find((stop) => stop.id === value);
  const [text, setText] = useState(chosen?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);

  // The last id this field sent up. Any other value came from elsewhere (swap, "Ride again") and replaces the text;
  // the field's own changes don't, or clearing the old choice on the first keystroke would wipe what's being typed.
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    setText(chosen?.name ?? "");
  }, [value, chosen?.name]);
  const pick = (id: string) => {
    sent.current = id;
    onChange(id);
  };

  const matches = useMemo(() => matchStops(stops, text === chosen?.name ? "" : text), [stops, text, chosen?.name]);
  const shown = matches.slice(0, SHOWN);

  // Typed text that isn't a stop can't be submitted; the browser says why.
  useEffect(() => {
    input.current?.setCustomValidity(text && !chosen ? "Choose a stop from the list." : "");
  }, [text, chosen]);

  function choose(stop: Stop) {
    pick(stop.id);
    setText(stop.name);
    setOpen(false);
  }

  function type(next: string) {
    setText(next);
    setOpen(true);
    setActive(0);
    // An exact name (typed in full or pasted) counts as a choice; anything else clears the old one.
    const exact = stops.find((stop) => stop.name.toLowerCase() === next.trim().toLowerCase());
    pick(exact?.id ?? "");
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + shown.length) % Math.max(shown.length, 1));
    } else if (event.key === "Enter" && open && shown[active]) {
      event.preventDefault();
      choose(shown[active]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <>
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && shown[active] ? `${listId}-${shown[active].id}` : undefined}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="Type a building or door"
        value={text}
        required
        onChange={(event) => type(event.target.value)}
        onFocus={(event) => {
          clearTimeout(closing.current);
          event.target.select();
          setOpen(true);
        }}
        // Closed a moment later: closing shrinks the sheet, which slides down, and a tap elsewhere (Swap, Request
        // ride) that blurred this field would otherwise land on whatever moved under the finger.
        onBlur={() => {
          closing.current = setTimeout(() => setOpen(false), 200);
        }}
        onKeyDown={keyDown}
      />
      {open && (
        <ul id={listId} role="listbox" className="stop-options" aria-label="Matching stops">
          {shown.map((stop, index) => (
            <li
              key={stop.id}
              id={`${listId}-${stop.id}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? "active" : undefined}
              // mousedown, not click: a click comes after the field's blur has already closed the list.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(stop);
              }}
            >
              {stop.name}
            </li>
          ))}
        </ul>
      )}
      {open && (matches.length === 0 || matches.length > SHOWN) && (
        <p role="status" className="stop-options-note">
          {matches.length === 0 ? `No stop matches “${text}”.` : `${matches.length - SHOWN} more. Keep typing to narrow it down.`}
        </p>
      )}
    </>
  );
}
