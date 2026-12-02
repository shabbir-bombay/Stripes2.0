import assert from "node:assert/strict";
import test from "node:test";
import { campusMeters } from "./campus-eta.ts";
import { createCampusRouter, type CampusGraph } from "./campus-route.ts";
import { distanceMeters } from "./position.ts";

// About 111 m per 0.001° of latitude; longitude here is scaled by cos(38°).
const square: CampusGraph = {
  nodes: [[38, -121], [38.001, -121], [38.001, -120.999], [38, -120.999], [38.5, -121]],
  edges: [[0, 1, 111, 1], [1, 2, 88, 1], [2, 3, 111, 1]],
};

test("a route follows the edges, not the straight line", () => {
  const router = createCampusRouter(square);
  // Node 0 to node 3 is ~88 m straight, but the only path goes round three sides.
  const meters = router.routeMeters({ lat: 38, lng: -121 }, { lat: 38, lng: -120.999 })!;
  assert.ok(Math.abs(meters - 310) < 1, String(meters));
});

test("the gaps on and off the graph count as straight lines", () => {
  const router = createCampusRouter(square);
  const start = { lat: 37.9999, lng: -121 }; // ~11 m south of node 0
  const meters = router.routeMeters(start, { lat: 38.001, lng: -121 })!;
  assert.ok(Math.abs(meters - (111 + distanceMeters(start, { lat: 38, lng: -121 }))) < 1, String(meters));
});

test("a route is never shorter than the straight line", () => {
  const router = createCampusRouter(square);
  const a = { lat: 38.0004, lng: -121.0001 };
  const b = { lat: 38.0006, lng: -121.0001 };
  assert.ok(router.routeMeters(a, b)! >= distanceMeters(a, b));
});

test("cheaper preference wins over shorter length, but the ETA uses the real length", () => {
  // Two ways from 0 to 2: direct 100 m at factor 1.35 (footpath), or 120 m through node 1 at factor 1 (road).
  const graph: CampusGraph = { nodes: [[38, -121], [38.0005, -121.0005], [38, -120.999]], edges: [[0, 2, 100, 1.35], [0, 1, 60, 1], [1, 2, 60, 1]] };
  const meters = createCampusRouter(graph).routeMeters({ lat: 38, lng: -121 }, { lat: 38, lng: -120.999 })!;
  assert.ok(Math.abs(meters - 120) < 1, String(meters));
});

test("unconnected points give null, and an empty graph gives null", () => {
  // Node 4 has no edges, so it is never chosen; add an island to test disconnection.
  const islands: CampusGraph = { nodes: [...square.nodes, [38.5, -120.999]], edges: [...square.edges, [4, 5, 88, 1]] };
  assert.equal(createCampusRouter(islands).routeMeters({ lat: 38, lng: -121 }, { lat: 38.5, lng: -121 }), null);
  assert.equal(createCampusRouter({ nodes: [], edges: [] }).routeMeters({ lat: 38, lng: -121 }, { lat: 38, lng: -121 }), null);
});

test("on the real campus graph, routes between stops are plausible", () => {
  const burns = { lat: 37.98081969, lng: -121.3085353 };
  const townhouse = { lat: 37.98120447, lng: -121.3179928 };
  const pharmacy = { lat: 37.98461452, lng: -121.3117728 };
  const powell = { lat: 37.97537552, lng: -121.3128805 };
  for (const [a, b] of [[burns, townhouse], [pharmacy, powell], [townhouse, powell]]) {
    const straight = distanceMeters(a, b);
    const along = campusMeters(a, b);
    assert.ok(along >= straight && along < straight * 2, `${along} vs ${straight}`);
    // Either direction, the same order of length (the graph has no one-way edges).
    assert.ok(Math.abs(campusMeters(b, a) - along) < straight * 0.25);
  }
});
