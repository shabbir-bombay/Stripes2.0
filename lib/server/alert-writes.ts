import { db } from "./db";
import type { Prisma } from "./generated/prisma/client";
import { nearestStopName } from "./alerts";
import type { Notice } from "./notifications";
import { isFresh, storedPosition } from "./position";

// Database helpers for staff alerts. They write inside the caller's transaction when given one.

type Client = Prisma.TransactionClient | typeof db;

/** Ids of every driver on shift, except `exceptId`. */
export async function driversOnShift(client: Client, exceptId?: string | null): Promise<string[]> {
  const drivers = await client.driverProfile.findMany({
    where: { cartId: { not: null }, ...(exceptId ? { userId: { not: exceptId } } : {}) },
    select: { userId: true },
  });
  return drivers.map((driver) => driver.userId);
}

/** One `ride_requested` notice per driver on shift (but not `exceptId`). Returns how many were written. */
export async function alertDriversOfRequest(client: Client, ride: { id: string; text: string }, exceptId?: string | null) {
  const ids = await driversOnShift(client, exceptId);
  if (ids.length === 0) return 0;
  const notices: Notice[] = ids.map((userId) => ({ userId, type: "ride_requested", text: ride.text }));
  await client.notification.createMany({ data: notices.map((notice) => ({ ...notice, rideId: ride.id })) });
  return ids.length;
}

/** Where a driver is, in words: the nearest active stop if their position is fresh, otherwise null. */
export async function nearestStopFor(driver: { lat: number | null; lng: number | null; positionAt: Date | null }) {
  const position = storedPosition(driver);
  if (!position || !isFresh(position)) return null;
  const stops = await db.stop.findMany({ where: { active: true }, select: { name: true, lat: true, lng: true } });
  return nearestStopName(position, stops);
}
