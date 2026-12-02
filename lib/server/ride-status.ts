import type { RideStatus } from "../types";

// The ride status table from API.md, as pure functions. transition.ts applies the result to the database;
// nothing else writes Ride.status.

export type Actor = "student" | "driver" | "admin";

/** For each target status: the statuses it may come from, and who may make the move. */
export const MOVES: Record<RideStatus, { from: RideStatus[]; by: Actor[] }> = {
  requested: { from: ["assigned", "en_route", "arrived"], by: ["driver", "admin"] },
  assigned: { from: ["requested"], by: ["driver", "admin"] },
  en_route: { from: ["assigned"], by: ["driver"] },
  arrived: { from: ["assigned", "en_route"], by: ["driver"] },
  in_progress: { from: ["arrived"], by: ["driver"] },
  completed: { from: ["in_progress"], by: ["driver"] },
  no_show: { from: ["arrived"], by: ["driver"] },
  canceled: { from: ["requested", "assigned", "en_route", "arrived"], by: ["student", "admin"] },
};

export const FINAL: RideStatus[] = ["completed", "canceled", "no_show"];

/** Not final yet. A student has at most one of these (partial unique index in the first migration). */
export const ACTIVE: RideStatus[] = ["requested", "assigned", "en_route", "arrived", "in_progress"];

/** A driver holds the ride. */
export const HELD: RideStatus[] = ["assigned", "en_route", "arrived", "in_progress"];

/** How long a driver must wait after arriving before recording a no-show. */
export const NO_SHOW_WAIT_SECONDS = 180;

export const STUDENT_CANCEL_REASON = "Canceled by student";

/** The fields a move writes, besides `status`. `null` clears a field; a missing key leaves it alone. */
export interface RidePatch {
  driverId?: string | null;
  cartNumber?: string | null;
  assignedAt?: Date | null;
  arrivedAt?: Date | null;
  startedAt?: Date;
  endedAt?: Date;
  cancelReason?: string;
}

export interface MoveRequest {
  to: RideStatus;
  by: Actor;
  /** The driver who gets the ride. Required for `assigned`. */
  driverId?: string;
  /** That driver's cart, kept on the ride so history still shows it after the shift ends. */
  cartNumber?: string | null;
  /** Required when a driver or admin cancels. */
  reason?: string;
  /** When the driver arrived. A no-show needs it to be at least NO_SHOW_WAIT_SECONDS ago. */
  arrivedAt?: Date | null;
  now?: Date;
}

export type MovePlan = { ok: true; patch: RidePatch } | { ok: false; status: 400 | 403 | 409; error: string };

/** Whether the status table allows this move at all. */
export function canMove(from: RideStatus, to: RideStatus, by: Actor) {
  const move = MOVES[to];
  return move.from.includes(from) && move.by.includes(by);
}

/** Checks a move against the status table and works out what it writes. */
export function planMove(from: RideStatus, { to, by, driverId, cartNumber = null, reason, arrivedAt, now = new Date() }: MoveRequest): MovePlan {
  if (!MOVES[to].by.includes(by)) return { ok: false, status: 403, error: "You can't make this change to a ride." };
  if (!MOVES[to].from.includes(from)) return { ok: false, status: 409, error: conflictMessage(from) };

  switch (to) {
    case "assigned":
      if (!driverId) return { ok: false, status: 400, error: "Choose a driver." };
      return { ok: true, patch: { driverId, cartNumber, assignedAt: now } };
    case "requested":
      return { ok: true, patch: { driverId: null, cartNumber: null, assignedAt: null, arrivedAt: null } };
    case "arrived":
      return { ok: true, patch: { arrivedAt: now } };
    case "in_progress":
      return { ok: true, patch: { startedAt: now } };
    case "completed":
      return { ok: true, patch: { endedAt: now } };
    case "no_show": {
      const waited = arrivedAt ? Math.floor((now.getTime() - arrivedAt.getTime()) / 1000) : 0;
      if (!arrivedAt || waited < NO_SHOW_WAIT_SECONDS) {
        const left = NO_SHOW_WAIT_SECONDS - Math.max(0, waited);
        const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
        return { ok: false, status: 409, error: `Wait 3 minutes after arriving before marking a no-show (${clock} left).` };
      }
      return { ok: true, patch: { endedAt: now } };
    }
    case "canceled": {
      const text = reason?.trim();
      if (by !== "student" && !text) return { ok: false, status: 400, error: "Give a reason for canceling." };
      if (text && text.length > 200) return { ok: false, status: 400, error: "Keep the reason under 200 characters." };
      return { ok: true, patch: { endedAt: now, cancelReason: text || STUDENT_CANCEL_REASON } };
    }
    default:
      return { ok: true, patch: {} };
  }
}

function conflictMessage(from: RideStatus) {
  if (FINAL.includes(from)) return `This ride is already ${from === "no_show" ? "marked as a no-show" : from}.`;
  if (from === "in_progress") return "This ride is already under way.";
  return "This ride has changed. Refresh and try again.";
}

/** The driver endpoints `/api/driver/rides/:id/<action>` and the status each one moves to. */
export const DRIVER_ACTIONS: Record<string, RideStatus> = {
  claim: "assigned",
  "en-route": "en_route",
  arrived: "arrived",
  start: "in_progress",
  complete: "completed",
  "no-show": "no_show",
  release: "requested",
};

/** The admin endpoints `/api/admin/rides/:id/<action>` and the status each one moves to. */
export const ADMIN_ACTIONS: Record<string, RideStatus> = {
  assign: "assigned",
  unassign: "requested",
  cancel: "canceled",
};

export interface AssignTarget {
  driverId: string;
  /** The driver's shift cart; null when off shift. */
  cart: { number: string; seats: number } | null;
}

export type AssignPlan =
  | { ok: true; steps: ("unassign" | "assign")[] }
  | { ok: false; status: 409; error: string };

/**
 * What an admin assign does to a ride: assign it, or, when another driver holds it, unassign and then assign.
 * Giving a ride to the driver who already has it changes nothing. The driver must be on shift with room for the party.
 */
export function planAssign(ride: { status: RideStatus; partySize: number; driverId: string | null }, target: AssignTarget): AssignPlan {
  if (!target.cart) return { ok: false, status: 409, error: "That driver isn't on shift." };
  // The driver's seat is one of the cart's seats.
  if (ride.partySize > target.cart.seats - 1) {
    return { ok: false, status: 409, error: `This party of ${ride.partySize} doesn't fit in Cart ${target.cart.number}.` };
  }
  if (ride.status === "requested") return { ok: true, steps: ["assign"] };
  if (!MOVES.requested.from.includes(ride.status)) return { ok: false, status: 409, error: conflictMessage(ride.status) };
  if (ride.driverId === target.driverId) return { ok: true, steps: [] };
  return { ok: true, steps: ["unassign", "assign"] };
}
