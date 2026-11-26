import { cellKey, facingBetween, sameCell, type Cell } from "@/shared/grid";
import type { Level } from "@/shared/world";
import type { Guard, WaitReason } from "./guards";
import { chainIndexOf, checkedAfterStep, isJunction, nextAfter, routeChain } from "../lib/coverage";
import { planRejoin } from "../lib/rejoin";
import { stepToward } from "../lib/path";

type Report = { id: string; clue: { cell: Cell } | null };

const sweep = ["north", "east", "south", "west"] as const;

function waitOf(status: "move" | "wait-occupied" | "wait-blocked"): WaitReason | null {
  if (status === "wait-occupied") return "occupied";
  if (status === "wait-blocked") return "blocked";
  return null;
}

/**
 * 走一步并更新守备状态。只有从巡线链当前锚点沿正向迈到下一格才算“真正走过”：
 * 绕行、反向、或只是站到必查边另一端的格子，都不会把那条边标记为已检查。
 * 回归途中同一合流口只允许穿越一次：已穿越过的合流口不再进入，绕不过去就原地限行等待。
 */
function walk(guard: Guard, level: Level, destination: Cell, occupied: ReadonlySet<string>): Guard {
  const blocked = new Set(occupied);
  if (guard.mode === "return") {
    // 已穿越过的合流口不再进入；但当前所在格必须视为可通行，否则 A* 从被挡住的起点出发会失败。
    for (const key of guard.crossed) {
      if (key !== cellKey(destination) && key !== cellKey(guard.cell)) blocked.add(key);
    }
  }
  const step = stepToward(level, guard.cell, destination, blocked);
  if (step.status !== "move" || sameCell(guard.cell, step.cell)) {
    // 去掉“已穿越合流口”的阻挡后就能走，说明是本轮合流口限行；否则是被别的守卫占住。
    const free = stepToward(level, guard.cell, destination, occupied);
    const limitedByJunction = step.status !== "move" && free.status === "move";
    const reason: WaitReason | null = limitedByJunction ? "junction" : waitOf(step.status);
    return { ...guard, waiting: reason, detoured: step.detoured };
  }

  const fromIndex = chainIndexOf(guard.route, guard.cell);
  const toIndex = chainIndexOf(guard.route, step.cell);
  const ordered = fromIndex >= 0 && toIndex >= 0 && nextAfter(guard.route, fromIndex) === toIndex;
  const checked = ordered ? checkedAfterStep(guard.route, guard.checked, guard.cell, step.cell) : guard.checked;
  const junction = guard.mode === "return" && isJunction(guard.route, step.cell);
  return {
    ...guard, cell: step.cell, facing: facingBetween(guard.cell, step.cell),
    chainIndex: toIndex >= 0 ? toIndex : guard.chainIndex,
    checked, crossed: junction ? [...guard.crossed, cellKey(step.cell)] : guard.crossed,
    waiting: null, detoured: step.detoured
  };
}

/** 巡逻锚点回到本轮起点即走满一圈：结算本轮，开启新一轮覆盖。 */
function afterLap(guard: Guard): Guard {
  if (guard.chainIndex !== guard.roundStart) return guard;
  return { ...guard, checked: [], crossed: [] };
}

function advanceOne(level: Level, guard: Guard, occupied: ReadonlySet<string>): Guard {
  if (guard.mode === "search") {
    if (guard.searchLeft > 1) {
      const facing = sweep[(sweep.indexOf(guard.facing) + 1) % sweep.length];
      return { ...guard, facing, searchLeft: guard.searchLeft - 1, waiting: null, detoured: false };
    }
    // 搜索结束：保留本轮实际完成的调查，按当前位置规划合流后返岗。
    return {
      ...guard, mode: "return", searchLeft: 0, target: null, waiting: null, detoured: false,
      merge: planRejoin(guard.route, guard.checked, guard.cell, guard.roundStart), crossed: []
    };
  }

  if (guard.mode === "investigate") {
    const destination = guard.target ?? guard.cell;
    const moved = walk(guard, level, destination, occupied);
    if (sameCell(moved.cell, destination)) return { ...moved, mode: "search", searchLeft: 2, waiting: null };
    return moved;
  }

  if (guard.mode === "return") {
    // 返岗时锁定的合流计划；一路走到规划的合流节点再归队。
    const merge = guard.merge ?? planRejoin(guard.route, guard.checked, guard.cell, guard.roundStart);
    const moved = walk({ ...guard, merge }, level, merge.mergeCell, occupied);
    if (sameCell(moved.cell, merge.mergeCell) && moved.waiting !== "junction") {
      // 合流后从合流节点继续正向巡逻；本轮仍以原起点为界，回归途中走过的边一并计入。
      return {
        ...moved, mode: "patrol", merge: null, crossed: [], waiting: null, detoured: false,
        chainIndex: merge.mergeIndex
      };
    }
    return moved;
  }

  const chain = routeChain(guard.route);
  const target = chain[nextAfter(guard.route, guard.chainIndex)];
  const moved = walk(guard, level, target, occupied);
  if (sameCell(moved.cell, target)) return afterLap({ ...moved, mode: "patrol", merge: null });
  return moved;
}

export function advanceGuards(level: Level, guards: readonly Guard[]): Guard[] {
  const occupied = new Set(guards.map((guard) => cellKey(guard.cell)));
  return guards.map((guard) => {
    occupied.delete(cellKey(guard.cell));
    const moved = advanceOne(level, guard, occupied);
    occupied.add(cellKey(moved.cell));
    return moved;
  });
}

export function respondToClues(guards: readonly Guard[], readings: readonly Report[]): Guard[] {
  return guards.map((guard) => {
    const clue = readings.find((reading) => reading.id === guard.route.id)?.clue;
    if (!clue || (guard.mode === "search" && sameCell(guard.cell, clue.cell))) return guard;
    // 途中第二个线索临时打断：已完成部分（checked）保留，只改调查目标；本轮起点不变。
    return {
      ...guard, mode: "investigate", target: clue.cell, searchLeft: 0, merge: null, crossed: [],
      waiting: null, detoured: false
    };
  });
}
