import { Path } from "rot-js";
import { cellKey, sameCell, type Cell } from "@/shared/grid";
import type { Level } from "@/shared/world";
import { isWalkable } from "@/features/map";

export type StepStatus = "move" | "wait-occupied" | "wait-blocked";

export interface Step {
  readonly cell: Cell;
  readonly status: StepStatus;
  readonly detoured: boolean;
}

function pathThrough(level: Level, from: Cell, to: Cell, blocked: ReadonlySet<string>): Cell[] {
  // 目标本身不可通行或已被占用时不该走进去；A* 不校验目标格，这里先挡下来。
  if (!isWalkable(level, to) || blocked.has(cellKey(to))) return [];
  // 起点被列入阻挡会让 A* 无解甚至空转；起点永远视为可通行。
  const walls = new Set(blocked);
  walls.delete(cellKey(from));
  const path: Cell[] = [];
  const finder = new Path.AStar(to.x, to.y, (x, y) => {
    const cell = { x, y };
    return isWalkable(level, cell) && !walls.has(cellKey(cell));
  }, { topology: 4 });
  finder.compute(from.x, from.y, (x, y) => path.push({ x, y }));
  return path;
}

/**
 * 朝目标走一步。目标被另一守卫占住时原地等待；
 * 中间被占用会先尝试绕行，绕不过去时同样原地等待，绝不硬穿过去。
 */
export function stepToward(level: Level, from: Cell, to: Cell, occupied: ReadonlySet<string>): Step {
  if (sameCell(from, to)) return { cell: from, status: "move", detoured: false };
  if (occupied.has(cellKey(to))) return { cell: from, status: "wait-occupied", detoured: false };

  const blockedPath = pathThrough(level, from, to, occupied);
  if (!blockedPath[1]) return { cell: from, status: "wait-blocked", detoured: false };

  let detoured = false;
  if (occupied.size) {
    const directPath = pathThrough(level, from, to, new Set());
    detoured = !!directPath[1] && !sameCell(directPath[1], blockedPath[1]);
  }
  return { cell: blockedPath[1], status: "move", detoured };
}
