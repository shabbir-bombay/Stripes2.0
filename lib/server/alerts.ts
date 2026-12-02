import { distanceMeters } from "./position.ts";

// Alerts to staff: new ride requests for drivers on shift, and a driver's emergency call.
// Pure text builders. The database helpers are in alert-writes.ts.

const riders = (partySize: number) => `${partySize} ${partySize === 1 ? "rider" : "riders"}`;

/** "New ride request: Burns Tower · Main to Library · East (2 riders)." */
export function requestNotice(pickupName: string, dropoffName: string, partySize: number) {
  return `New ride request: ${pickupName} to ${dropoffName} (${riders(partySize)}).`;
}

/** The same ride, back in the queue after an unassign or a driver giving it back. */
export function waitingAgainNotice(pickupName: string, dropoffName: string, partySize: number) {
  return `A ride is waiting again: ${pickupName} to ${dropoffName} (${riders(partySize)}).`;
}

/** "Emergency: Tiger 1 (Cart 3) needs help near Grace Covell Hall · North." Cart and place are left out when unknown. */
export function emergencyText(callSign: string, cartNumber: string | null, nearStop: string | null) {
  const who = cartNumber ? `${callSign} (Cart ${cartNumber})` : callSign;
  return `Emergency: ${who} needs help ${nearStop ? `near ${nearStop}.` : "- location unknown."}`;
}

/** The name of the stop closest to a point, or null if there are no stops. */
export function nearestStopName(point: { lat: number; lng: number }, stops: { name: string; lat: number; lng: number }[]) {
  let best: string | null = null;
  let bestMeters = Infinity;
  for (const stop of stops) {
    const meters = distanceMeters(point, stop);
    if (meters < bestMeters) {
      best = stop.name;
      bestMeters = meters;
    }
  }
  return best;
}
