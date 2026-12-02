import { driversOnShift, nearestStopFor } from "@/lib/server/alert-writes";
import { emergencyText } from "@/lib/server/alerts";
import { fail, requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

/** One alert per driver per minute, so a stuck button can't flood every phone. One server process, so a Map is enough. */
const COOLDOWN_MS = 60_000;
const lastSent = new Map<string, number>();

/** A driver asks for help. Every admin who isn't suspended and every other driver on shift gets an `emergency` notice. */
export async function POST() {
  const user = await requireUser("driver");
  if (user instanceof Response) return user;

  const now = Date.now();
  const wait = COOLDOWN_MS - (now - (lastSent.get(user.id) ?? 0));
  if (wait > 0) return fail(429, `You already sent an alert. You can send another in ${Math.ceil(wait / 1000)} seconds.`);

  const profile = await db.driverProfile.findUnique({
    where: { userId: user.id },
    select: { callSign: true, lat: true, lng: true, positionAt: true, cart: { select: { number: true } } },
  });
  if (!profile) return fail(403, "You don't have access to this.");

  lastSent.set(user.id, now);
  try {
    const text = emergencyText(profile.callSign, profile.cart?.number ?? null, await nearestStopFor(profile));
    const admins = await db.user.findMany({ where: { role: "admin", suspended: false }, select: { id: true } });
    const recipients = [...new Set([...admins.map((admin) => admin.id), ...(await driversOnShift(db, user.id))])];
    if (recipients.length > 0) {
      await db.notification.createMany({ data: recipients.map((userId) => ({ userId, type: "emergency" as const, text })) });
    }
    return Response.json({ sentTo: recipients.length }, { status: 201 });
  } catch (error) {
    lastSent.delete(user.id);
    throw error;
  }
}
