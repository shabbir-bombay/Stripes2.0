import assert from "node:assert/strict";
import test from "node:test";
import { emergencyText, nearestStopName, requestNotice, waitingAgainNotice } from "./alerts.ts";

test("a request names the route and the party", () => {
  assert.equal(requestNotice("Burns Tower · Main", "Library · East", 2), "New ride request: Burns Tower · Main to Library · East (2 riders).");
  assert.equal(requestNotice("A", "B", 1), "New ride request: A to B (1 rider).");
});

test("a returned ride says it is waiting again", () => {
  assert.equal(waitingAgainNotice("A", "B", 3), "A ride is waiting again: A to B (3 riders).");
});

test("an emergency names the driver, cart and nearest stop", () => {
  assert.equal(
    emergencyText("Tiger 1", "3", "Grace Covell Hall · North"),
    "Emergency: Tiger 1 (Cart 3) needs help near Grace Covell Hall · North.",
  );
});

test("an emergency leaves out the cart off shift and says when the location is unknown", () => {
  assert.equal(emergencyText("Tiger 1", null, null), "Emergency: Tiger 1 needs help - location unknown.");
});

test("the nearest stop is the closest one, or null with no stops", () => {
  const stops = [
    { name: "Far", lat: 33.0, lng: -117.0 },
    { name: "Near", lat: 33.001, lng: -117.001 },
  ];
  assert.equal(nearestStopName({ lat: 33.0011, lng: -117.0011 }, stops), "Near");
  assert.equal(nearestStopName({ lat: 0, lng: 0 }, []), null);
});
