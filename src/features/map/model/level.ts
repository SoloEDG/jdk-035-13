import type { Cell } from "@/shared/grid";
import type { Level, PatrolSegment, Terrain } from "@/shared/world";

const blueprint = [
  "##################",
  "#.....#..........#",
  "#.SS..#..MMM.....#",
  "#.SS.....MMM..T..#",
  "#.....##.....#...#",
  "###M####.....#...#",
  "#...M....###.....#",
  "#...M....#....SS.#",
  "#...MMM..#....SS.#",
  "#..#.........#...#",
  "#P.####.~~~..#..E#",
  "##################"
];

const terrainByCode: Record<string, Terrain> = {
  "#": "wall", "S": "shelf", "M": "metal", "~": "mat"
};

function findMarker(code: string): Cell {
  for (const [y, row] of blueprint.entries()) {
    const x = row.indexOf(code);
    if (x >= 0) return { x, y };
  }
  throw new Error(`Missing map marker: ${code}`);
}

const columns = blueprint[0].length;
if (blueprint.some((row) => row.length !== columns)) throw new Error("Map rows must have equal widths");

function terrainAt(cell: Cell): Terrain {
  const code = blueprint[cell.y]?.[cell.x];
  if (code === undefined) return "wall";
  return terrainByCode[code] ?? "floor";
}

function adjacent(first: Cell, second: Cell) {
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y) === 1;
}

function samePoint(first: Cell, second: Cell) {
  return first.x === second.x && first.y === second.y;
}

/**
 * 巡线链必须是首尾相接的闭合回路，必查边沿链的正向连续排列；
 * 巡点落在链上，必查段不穿越墙体或档案架。
 */
function checkRoute(id: string, points: readonly Cell[], path: readonly Cell[], segments: readonly PatrolSegment[]) {
  if (path.length < 4) throw new Error(`Route ${id} path too short`);
  if (!samePoint(path[0], path[path.length - 1])) throw new Error(`Route ${id} path must close the loop`);
  for (let i = 0; i + 1 < path.length; i++) {
    if (!adjacent(path[i], path[i + 1])) throw new Error(`Route ${id} path has a gap at ${i}`);
    if (terrainAt(path[i]) === "wall" || terrainAt(path[i]) === "shelf") {
      throw new Error(`Route ${id} path crosses ${terrainAt(path[i])} at ${path[i].x},${path[i].y}`);
    }
  }
  const chain = path.slice(0, -1);
  for (const point of points) {
    if (!chain.some((cell) => samePoint(cell, point))) {
      throw new Error(`Route ${id} point ${point.x},${point.y} is off the path`);
    }
  }
  if (segments.length !== 2) throw new Error(`Route ${id} must mark exactly two required segments`);
  const ids = new Set<string>();
  for (const segment of segments) {
    if (ids.has(segment.id)) throw new Error(`Route ${id} duplicate segment ${segment.id}`);
    ids.add(segment.id);
    if (segment.edges.length < 2) throw new Error(`Route ${id} segment ${segment.id} needs at least one edge`);
    const start = chain.findIndex((cell) => samePoint(cell, segment.edges[0]));
    if (start < 0) throw new Error(`Route ${id} segment ${segment.id} leaves the path`);
    for (let i = 1; i < segment.edges.length; i++) {
      const expected = chain[(start + i) % chain.length];
      if (!adjacent(segment.edges[i - 1], segment.edges[i])) {
        throw new Error(`Route ${id} segment ${segment.id} is not contiguous`);
      }
      if (!samePoint(expected, segment.edges[i])) {
        throw new Error(`Route ${id} segment ${segment.id} runs against the patrol direction`);
      }
      if (terrainAt(segment.edges[i]) === "wall" || terrainAt(segment.edges[i]) === "shelf") {
        throw new Error(`Route ${id} segment ${segment.id} crosses ${terrainAt(segment.edges[i])}`);
      }
    }
  }
}

const routeA = {
  points: [{ x: 7, y: 6 }, { x: 8, y: 6 }, { x: 8, y: 8 }, { x: 5, y: 8 }, { x: 5, y: 6 }],
  path: [{ x: 7, y: 6 }, { x: 8, y: 6 }, { x: 8, y: 7 }, { x: 8, y: 8 }, { x: 7, y: 8 },
    { x: 6, y: 8 }, { x: 5, y: 8 }, { x: 5, y: 7 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 7, y: 6 }],
  segments: [
    { id: "A-1", label: "南廊", edges: [{ x: 8, y: 6 }, { x: 8, y: 7 }, { x: 8, y: 8 }] },
    { id: "A-2", label: "西廊", edges: [{ x: 5, y: 8 }, { x: 5, y: 7 }, { x: 5, y: 6 }, { x: 6, y: 6 }] }
  ]
};

const routeB = {
  points: [{ x: 9, y: 2 }, { x: 13, y: 2 }, { x: 13, y: 3 }, { x: 9, y: 3 }],
  path: [{ x: 9, y: 2 }, { x: 10, y: 2 }, { x: 11, y: 2 }, { x: 12, y: 2 }, { x: 13, y: 2 },
    { x: 13, y: 3 }, { x: 12, y: 3 }, { x: 11, y: 3 }, { x: 10, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 2 }],
  segments: [
    { id: "B-1", label: "北廊", edges: [{ x: 9, y: 2 }, { x: 10, y: 2 }, { x: 11, y: 2 }, { x: 12, y: 2 }, { x: 13, y: 2 }] },
    { id: "B-2", label: "南廊", edges: [{ x: 13, y: 3 }, { x: 12, y: 3 }, { x: 11, y: 3 }, { x: 10, y: 3 }, { x: 9, y: 3 }] }
  ]
};

checkRoute("A", routeA.points, routeA.path, routeA.segments);
checkRoute("B", routeB.points, routeB.path, routeB.segments);

export const archive: Level = {
  name: "静默档案馆",
  columns,
  rows: blueprint.length,
  tiles: blueprint.flatMap((row) => Array.from(row, (code) => terrainByCode[code] ?? "floor")),
  start: findMarker("P"),
  objective: findMarker("T"),
  exit: findMarker("E"),
  routes: [
    { id: "A", label: "回廊岗", facing: "east", ...routeA },
    { id: "B", label: "档案岗", facing: "east", ...routeB }
  ]
};
