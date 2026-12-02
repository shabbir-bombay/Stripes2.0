// Local and demo data. Safe to run again: everything is matched by email, number or name.
// Every seeded account's password is SEED_PASSWORD, or "stripes-dev" when it isn't set.
import { db } from "../lib/server/db";
import type { Role } from "../lib/server/generated/prisma/client";
import { hashPassword } from "../lib/server/password";

const passwordHash = await hashPassword(process.env.SEED_PASSWORD ?? "stripes-dev");

const users: { email: string; name: string; role: Role; callSign?: string }[] = [
  { email: "admin@pacific.edu", name: "Alex Admin", role: "admin" },
  { email: "driver1@pacific.edu", name: "Dana Driver", role: "driver", callSign: "Tiger 1" },
  { email: "driver2@pacific.edu", name: "Drew Driver", role: "driver", callSign: "Tiger 2" },
  { email: "student@u.pacific.edu", name: "Sam Student", role: "student" },
];

const carts = [
  { number: "1", seats: 6 },
  { number: "2", seats: 4 },
];

// One accessible door per building, from the Campus-Studio gate list (data/gates.csv).
// Stops come from migrations (every building door and parking lot from the campus survey), not the seed.

for (const { callSign, ...user } of users) {
  const { id } = await db.user.upsert({
    where: { email: user.email },
    update: { ...user, passwordHash },
    create: { ...user, passwordHash },
  });
  if (callSign) await db.driverProfile.upsert({ where: { userId: id }, update: { callSign }, create: { userId: id, callSign } });
}
for (const cart of carts) await db.cart.upsert({ where: { number: cart.number }, update: cart, create: cart });

console.log(`Seeded ${users.length} users and ${carts.length} carts.`);
await db.$disconnect();
