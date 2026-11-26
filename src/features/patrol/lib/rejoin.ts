import type { Cell } from "@/shared/grid";
import type { GuardRoute } from "@/shared/world";
import { chainIndexOf, nextAfter, routeChain, segmentStates, uncoveredEdges } from "./coverage";

export interface RejoinPlan {
  readonly mergeCell: Cell;
  readonly mergeIndex: number;
  /** 合流后仍需补查的必查段名称。 */
  readonly segmentLabels: readonly string[];
  /** 为什么在这里合流：顺路前方合流，还是为了不跳过未覆盖段而改道。 */
  readonly reason: string;
  readonly detoured: boolean;
}

function describe(cell: Cell) {
  return `(${cell.x},${cell.y})`;
}

/** 一个位置相对本轮起点在巡线链上的“进度”（0 起步、沿正向递增）。 */
function progressOf(index: number, roundStart: number, length: number) {
  return (index - roundStart + length) % length;
}

/** 把守卫当前位置投影到巡线链上：取曼哈顿距离最近的链节点，距离相同取更靠前的一个。 */
function projectOntoChain(route: GuardRoute, cell: Cell, roundStart: number): number {
  const chain = routeChain(route);
  let bestIndex = 0;
  let bestDistance = Infinity;
  let bestProgress = -1;
  for (const [index, node] of chain.entries()) {
    const distance = Math.abs(node.x - cell.x) + Math.abs(node.y - cell.y);
    const progress = progressOf(index, roundStart, chain.length);
    if (distance < bestDistance || (distance === bestDistance && progress > bestProgress)) {
      bestIndex = index;
      bestDistance = distance;
      bestProgress = progress;
    }
  }
  return bestIndex;
}

/** 从投影点出发、巡逻正向上遇到的第一个巡点（投影点本身就在巡点上则用它自己）。 */
function waypointAhead(route: GuardRoute, fromIndex: number): number {
  const chain = routeChain(route);
  const waypoints = route.points.map((point) => chainIndexOf(route, point)).filter((index) => index >= 0);
  for (let offset = 0; offset < chain.length; offset++) {
    const index = (fromIndex + offset) % chain.length;
    if (waypoints.includes(index)) return index;
  }
  return nextAfter(route, fromIndex);
}

/**
 * 调查结束后从哪个节点接回巡线。
 *
 * 1. 把守卫投影到巡线链上，选正向前方的第一个巡点作为预计合流点；
 * 2. 从该合流点正向走回本轮起点之前，本轮仍未检查的必查边会排不进剩余行程——
 *    这些边会被“跳过”，此时改把合流点移到最早一条被跳过边的起点，那里仍能正向补查；
 * 3. 没有会被跳过的边就在前方巡点顺路合流。
 */
export function planRejoin(
  route: GuardRoute,
  checked: readonly string[],
  guardCell: Cell,
  roundStart: number
): RejoinPlan {
  const chain = routeChain(route);
  const length = chain.length;
  const start = ((roundStart % length) + length) % length;
  const projected = projectOntoChain(route, guardCell, start);
  const forwardWaypoint = waypointAhead(route, projected);
  const uncovered = uncoveredEdges(route, checked);
  const states = segmentStates(route, checked).filter((state) => state.uncovered.length > 0);
  const labels = states.map((state) => `「${state.segment.label}」`).join("、");

  if (!uncovered.length) {
    return {
      mergeCell: chain[forwardWaypoint], mergeIndex: forwardWaypoint, segmentLabels: [],
      reason: `在前方巡点 ${describe(chain[forwardWaypoint])} 合流，本轮必查边已覆盖`, detoured: false
    };
  }

  const mergeProgress = progressOf(forwardWaypoint, start, length);
  // 进度早于合流点、又仍未检查的边：到达合流点后继续正向走，本轮就永远轮到它们了。
  const skipped = uncovered.filter((edge) => progressOf(edge.fromIndex, start, length) < mergeProgress);

  if (!skipped.length) {
    return {
      mergeCell: chain[forwardWaypoint], mergeIndex: forwardWaypoint,
      segmentLabels: states.map((state) => state.segment.label),
      reason: `在前方巡点 ${describe(chain[forwardWaypoint])} 合流，继续巡逻补查${labels}`, detoured: false
    };
  }

  const mergeIndex = skipped.reduce((earliest, edge) =>
    progressOf(edge.fromIndex, start, length) < progressOf(earliest.fromIndex, start, length) ? edge : earliest
  ).fromIndex;
  const why = states.length === 1
    ? `最近的巡点 ${describe(chain[forwardWaypoint])} 会跳过唯一未查段${labels}`
    : `最近的巡点 ${describe(chain[forwardWaypoint])} 会跳过未覆盖的${labels}`;
  return {
    mergeCell: chain[mergeIndex], mergeIndex, segmentLabels: states.map((state) => state.segment.label),
    reason: `${why}，改从仍能补查的 ${describe(chain[mergeIndex])} 接回`, detoured: true
  };
}

/** 调查/搜索期间界面显示的“预计合流点”：按守卫当前位置实时推算，随其移动更新。 */
export function projectedMerge(route: GuardRoute, checked: readonly string[], guardCell: Cell, roundStart: number) {
  return planRejoin(route, checked, guardCell, roundStart);
}
