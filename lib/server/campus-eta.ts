import { CAMPUS_GRAPH } from "./campus-graph.ts";
import { createCampusRouter } from "./campus-route.ts";
import { distanceMeters } from "./position.ts";

// Server only: the graph is ~56 KB, so it stays out of anything a page imports.
const router = createCampusRouter(CAMPUS_GRAPH);

/** Metres along the campus cart paths, or the straight line if the two points aren't connected on the graph. */
export function campusMeters(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  return router.routeMeters(from, to) ?? distanceMeters(from, to);
}
