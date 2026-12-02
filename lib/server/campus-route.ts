// Distance along the campus cart paths, for the ETA. Pure: the graph comes in as data (campus-graph.ts in the app).
//
// A point off the graph (a cart between paths, a stop at a door) joins it at the nearest node, and that gap is
// counted as a straight line. The route between the two nodes is the one a driver would pick: the lowest
// preference cost (roads over footpaths, marked cart routes first, as in Campus Studio). Its real length is what
// the ETA uses. Routes are computed backwards from each destination once and kept, so every later lookup to the
// same stop is a nearest-node search plus an array read.

export interface CampusGraph {
  /** [lat, lng] */
  nodes: [number, number][];
  /** [from node, to node, length in metres, route preference factor]. Usable both ways. */
  edges: [number, number, number, number][];
}

type Point = { lat: number; lng: number };

const EARTH_RADIUS_METERS = 6_371_000;

function straightMeters(a: Point, b: Point) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** Least-cost tree towards one node: the cost and real length of the best route from every node. */
interface Tree {
  cost: Float64Array;
  length: Float64Array;
}

export function createCampusRouter(graph: CampusGraph) {
  const count = graph.nodes.length;
  const points = graph.nodes.map(([lat, lng]) => ({ lat, lng }));
  const adjacency: { to: number; length: number; cost: number }[][] = Array.from({ length: count }, () => []);
  for (const [a, b, length, factor] of graph.edges) {
    adjacency[a].push({ to: b, length, cost: length * factor });
    adjacency[b].push({ to: a, length, cost: length * factor });
  }
  const trees = new Map<number, Tree>();

  function nearestNode(point: Point) {
    let best = -1;
    let bestMeters = Infinity;
    for (let i = 0; i < count; i++) {
      if (adjacency[i].length === 0) continue;
      const meters = straightMeters(point, points[i]);
      if (meters < bestMeters) {
        best = i;
        bestMeters = meters;
      }
    }
    return { node: best, meters: bestMeters };
  }

  function treeTo(target: number): Tree {
    const cached = trees.get(target);
    if (cached) return cached;
    const cost = new Float64Array(count).fill(Infinity);
    const length = new Float64Array(count).fill(Infinity);
    cost[target] = 0;
    length[target] = 0;
    // Binary heap of [cost, node]; stale entries are skipped when popped.
    const heap: [number, number][] = [[0, target]];
    const push = (item: [number, number]) => {
      heap.push(item);
      for (let i = heap.length - 1; i > 0; ) {
        const parent = (i - 1) >> 1;
        if (heap[parent][0] <= heap[i][0]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        for (let i = 0; ; ) {
          const left = 2 * i + 1;
          const right = left + 1;
          let smallest = i;
          if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left;
          if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right;
          if (smallest === i) break;
          [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
          i = smallest;
        }
      }
      return top;
    };
    while (heap.length > 0) {
      const [nodeCost, node] = pop();
      if (nodeCost > cost[node]) continue;
      for (const edge of adjacency[node]) {
        const next = nodeCost + edge.cost;
        if (next < cost[edge.to]) {
          cost[edge.to] = next;
          length[edge.to] = length[node] + edge.length;
          push([next, edge.to]);
        }
      }
    }
    const tree = { cost, length };
    trees.set(target, tree);
    return tree;
  }

  /**
   * Metres a cart drives from `from` to `to` along the campus paths, including the straight gaps on and off the
   * graph. Null when the graph is empty or the two points' nearest nodes aren't connected.
   */
  function routeMeters(from: Point, to: Point): number | null {
    const start = nearestNode(from);
    const end = nearestNode(to);
    if (start.node < 0 || end.node < 0) return null;
    const along = treeTo(end.node).length[start.node];
    if (!Number.isFinite(along)) return null;
    // Never shorter than the straight line (two points snapping to one node would otherwise undercount).
    return Math.max(start.meters + along + end.meters, straightMeters(from, to));
  }

  return { routeMeters, nearestNode };
}
