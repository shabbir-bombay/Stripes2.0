import assert from "node:assert/strict";
import test from "node:test";
import type { RideStatus } from "../types.ts";
import { ADMIN_ACTIONS, canMove, DRIVER_ACTIONS, MOVES, NO_SHOW_WAIT_SECONDS, planAssign, planMove, STUDENT_CANCEL_REASON, type Actor } from "./ride-status.ts";

const STATUSES: RideStatus[] = ["requested", "assigned", "en_route", "arrived", "in_progress", "completed", "canceled", "no_show"];
const ACTORS: Actor[] = ["student", "driver", "admin"];
const now = new Date("2026-10-21T19:00:00Z");

// The status table in API.md, copied out by hand: "from > to: who".
const ALLOWED = new Set([
  "requested > assigned: driver",
  "requested > assigned: admin",
  "assigned > en_route: driver",
  "assigned > arrived: driver",
  "en_route > arrived: driver",
  "arrived > in_progress: driver",
  "in_progress > completed: driver",
  "arrived > no_show: driver",
  ...["assigned", "en_route", "arrived"].flatMap((from) => ["driver", "admin"].map((by) => `${from} > requested: ${by}`)),
  ...["requested", "assigned", "en_route", "arrived"].flatMap((from) => ["student", "admin"].map((by) => `${from} > canceled: ${by}`)),
]);

// Enough for any allowed move to succeed.
const extras = { driverId: "driver-1", reason: "Cart broke down", now, arrivedAt: new Date(now.getTime() - 600_000) };

test("every move in the status table is allowed, and nothing else", () => {
  for (const from of STATUSES)
    for (const to of STATUSES)
      for (const by of ACTORS) {
        const key = `${from} > ${to}: ${by}`;
        assert.equal(canMove(from, to, by), ALLOWED.has(key), key);
        assert.equal(planMove(from, { to, by, ...extras }).ok, ALLOWED.has(key), key);
      }
});

test("a move the actor may never make is 403; a move from the wrong status is 409", () => {
  assert.deepEqual(planMove("requested", { to: "assigned", by: "student", ...extras }), {
    ok: false,
    status: 403,
    error: "You can't make this change to a ride.",
  });
  const unassign = planMove("arrived", { to: "requested", by: "student" });
  assert.equal(!unassign.ok && unassign.status, 403);
  const driverCancel = planMove("assigned", { to: "canceled", by: "driver", reason: "Flat tire" });
  assert.equal(!driverCancel.ok && driverCancel.status, 403);
  const late = planMove("in_progress", { to: "canceled", by: "student" });
  assert.equal(!late.ok && late.status, 409);
  assert.equal(!late.ok && late.error, "This ride is already under way.");
});

test("final statuses never change", () => {
  for (const from of ["completed", "canceled", "no_show"] as const)
    for (const to of STATUSES)
      for (const by of ACTORS) {
        const plan = planMove(from, { to, by, ...extras });
        assert.equal(plan.ok, false, `${from} > ${to}: ${by}`);
      }
  const plan = planMove("no_show", { to: "canceled", by: "admin", ...extras });
  assert.equal(!plan.ok && plan.error, "This ride is already marked as a no-show.");
});

test("assigning sets the driver and the time, and needs a driver", () => {
  assert.deepEqual(planMove("requested", { to: "assigned", by: "admin", driverId: "d1", cartNumber: "3", now }), {
    ok: true,
    patch: { driverId: "d1", cartNumber: "3", assignedAt: now },
  });
  const plan = planMove("requested", { to: "assigned", by: "driver", now });
  assert.equal(!plan.ok && plan.status, 400);
});

test("giving a ride back clears the driver the same way an unassign does", () => {
  assert.deepEqual(planMove("en_route", { to: "requested", by: "driver", now }), {
    ok: true,
    patch: { driverId: null, cartNumber: null, assignedAt: null, arrivedAt: null },
  });
});

test("unassigning clears the driver and the times that came with it", () => {
  assert.deepEqual(planMove("arrived", { to: "requested", by: "admin", now }), {
    ok: true,
    patch: { driverId: null, cartNumber: null, assignedAt: null, arrivedAt: null },
  });
});

test("each step records its time", () => {
  assert.deepEqual(planMove("en_route", { to: "arrived", by: "driver", now }), { ok: true, patch: { arrivedAt: now } });
  assert.deepEqual(planMove("arrived", { to: "in_progress", by: "driver", now }), { ok: true, patch: { startedAt: now } });
  assert.deepEqual(planMove("in_progress", { to: "completed", by: "driver", now }), { ok: true, patch: { endedAt: now } });
  assert.deepEqual(planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: new Date(now.getTime() - 180_000) }), { ok: true, patch: { endedAt: now } });
  assert.deepEqual(planMove("assigned", { to: "en_route", by: "driver", now }), { ok: true, patch: {} });
});

test("a no-show waits 3 minutes after arriving", () => {
  const at = (secondsAgo: number) => new Date(now.getTime() - secondsAgo * 1000);
  const early = planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: at(100) });
  assert.deepEqual(early, { ok: false, status: 409, error: "Wait 3 minutes after arriving before marking a no-show (1:20 left)." });
  const justBefore = planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: at(179) });
  assert.equal(!justBefore.ok && justBefore.error, "Wait 3 minutes after arriving before marking a no-show (0:01 left).");
  assert.equal(planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: at(NO_SHOW_WAIT_SECONDS) }).ok, true);
  assert.equal(planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: at(500) }).ok, true);
  const missing = planMove("arrived", { to: "no_show", by: "driver", now, arrivedAt: null });
  assert.equal(!missing.ok && missing.status, 409);
});

test("a student may cancel without a reason; drivers and admins must give one", () => {
  assert.deepEqual(planMove("requested", { to: "canceled", by: "student", now }), {
    ok: true,
    patch: { endedAt: now, cancelReason: STUDENT_CANCEL_REASON },
  });
  for (const by of ["admin"] as const) {
    for (const reason of [undefined, "", "   "]) {
      const plan = planMove("assigned", { to: "canceled", by, reason, now });
      assert.equal(!plan.ok && plan.status, 400, `${by} ${JSON.stringify(reason)}`);
    }
  }
  assert.deepEqual(planMove("assigned", { to: "canceled", by: "admin", reason: "  Weather  ", now }), {
    ok: true,
    patch: { endedAt: now, cancelReason: "Weather" },
  });
});

test("a cancel reason is at most 200 characters", () => {
  assert.equal(planMove("requested", { to: "canceled", by: "admin", reason: "x".repeat(200), now }).ok, true);
  const plan = planMove("requested", { to: "canceled", by: "admin", reason: "x".repeat(201), now });
  assert.equal(!plan.ok && plan.status, 400);
});

test("every driver action is a move the status table lets drivers make", () => {
  assert.deepEqual(Object.keys(DRIVER_ACTIONS).sort(), ["arrived", "claim", "complete", "en-route", "no-show", "release", "start"]);
  for (const [action, to] of Object.entries(DRIVER_ACTIONS)) assert.ok(MOVES[to].by.includes("driver"), action);
});

test("every admin action is a move an admin may make", () => {
  for (const [action, to] of Object.entries(ADMIN_ACTIONS)) assert.ok(MOVES[to].by.includes("admin"), action);
});

test("an admin assign: assign a waiting ride, reassign a held one, leave it with the driver who has it", () => {
  const target = { driverId: "driver-2", cart: { number: "2", seats: 4 } };
  const waiting = { status: "requested" as const, partySize: 2, driverId: null };
  assert.deepEqual(planAssign(waiting, target), { ok: true, steps: ["assign"] });
  for (const status of ["assigned", "en_route", "arrived"] as const) {
    assert.deepEqual(planAssign({ status, partySize: 2, driverId: "driver-1" }, target), { ok: true, steps: ["unassign", "assign"] }, status);
    assert.deepEqual(planAssign({ status, partySize: 2, driverId: "driver-2" }, target), { ok: true, steps: [] }, status);
  }
});

test("an admin assign fails for a driver off shift, a party too big for the cart, or a ride under way or over", () => {
  const waiting = { status: "requested" as const, partySize: 3, driverId: null };
  assert.deepEqual(planAssign(waiting, { driverId: "driver-2", cart: null }), { ok: false, status: 409, error: "That driver isn't on shift." });
  assert.deepEqual(planAssign(waiting, { driverId: "driver-2", cart: { number: "2", seats: 3 } }), {
    ok: false,
    status: 409,
    error: "This party of 3 doesn't fit in Cart 2.",
  });
  assert.equal(planAssign(waiting, { driverId: "driver-2", cart: { number: "2", seats: 4 } }).ok, true);
  const target = { driverId: "driver-1", cart: { number: "1", seats: 6 } };
  for (const status of ["in_progress", "completed", "canceled", "no_show"] as const) {
    const plan = planAssign({ status, partySize: 1, driverId: "driver-1" }, target);
    assert.equal(!plan.ok && plan.status, 409, status);
  }
});
