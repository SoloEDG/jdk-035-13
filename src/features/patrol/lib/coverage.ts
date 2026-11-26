import { edgeKey, sameCell, type Cell } from "@/shared/grid";
import type { GuardRoute, PatrolSegment } from "@/shared/world";

export interface RequiredEdge {
  readonly key: string;
  readonly from: Cell;
  readonly to: Cell;
  readonly segment: PatrolSegment;
  /** from 在巡线链上的位置。 */
  readonly fromIndex: number;
}

export interface SegmentState {
  readonly segment: PatrolSegment;
  /** 必查段起点（合流口）的链位置。 */
  readonly startIndex: number;
  readonly required: readonly RequiredEdge[];
  readonly covered: number;
  readonly uncovered: readonly RequiredEdge[];
}

/** 巡线链：去掉闭合回路末尾重复的起点，其余格子按巡逻正向排列。 */
export function routeChain(route: GuardRoute): readonly Cell[] {
  const path = route.path;
  if (path.length > 1 && sameCell(path[0], path[path.length - 1])) return path.slice(0, -1);
  return path;
}

export function chainIndexOf(route: GuardRoute, cell: Cell): number {
  return routeChain(route).findIndex((candidate) => sameCell(candidate, cell));
}

export function nextAfter(route: GuardRoute, chainIndex: number): number {
  return (chainIndex + 1) % routeChain(route).length;
}

/** 同一条必查边只登记一次（反向重复段不会生成第二条边）。 */
export function requiredEdges(route: GuardRoute): RequiredEdge[] {
  const found = new Map<string, RequiredEdge>();
  for (const segment of route.segments) {
    for (let index = 0; index + 1 < segment.edges.length; index++) {
      const from = segment.edges[index];
      const to = segment.edges[index + 1];
      const key = edgeKey(from, to);
      if (found.has(key)) continue;
      const fromIndex = chainIndexOf(route, from);
      if (fromIndex < 0) continue;
      found.set(key, { key, from, to, segment, fromIndex });
    }
  }
  return [...found.values()];
}

export function segmentStates(route: GuardRoute, checked: readonly string[]): SegmentState[] {
  return route.segments.map((segment) => {
    const required = requiredEdges(route).filter((edge) => edge.segment.id === segment.id);
    return {
      segment,
      startIndex: chainIndexOf(route, segment.edges[0]),
      required,
      covered: required.filter((edge) => checked.includes(edge.key)).length,
      uncovered: required.filter((edge) => !checked.includes(edge.key))
    };
  });
}

export function uncoveredEdges(route: GuardRoute, checked: readonly string[]): RequiredEdge[] {
  return requiredEdges(route).filter((edge) => !checked.includes(edge.key));
}

export function uncoveredCellKeys(route: GuardRoute, checked: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const edge of uncoveredEdges(route, checked)) {
    keys.add(`${edge.from.x},${edge.from.y}`);
    keys.add(`${edge.to.x},${edge.to.y}`);
  }
  return [...keys];
}

/** 合流口是必查段两端（段与段之间的接点）；回归中同一个合流口只允许穿越一次。 */
export function isJunction(route: GuardRoute, cell: Cell): boolean {
  return route.segments.some((segment) => sameCell(segment.edges[0], cell));
}

/**
 * 只有沿巡线正向真正迈过的必查边才计入本轮覆盖。
 * 只是站到必查边另一端的格子上不会产生任何标记，反向迈过同样不算。
 */
export function checkedAfterStep(route: GuardRoute, checked: readonly string[], from: Cell, to: Cell): readonly string[] {
  const fromIndex = chainIndexOf(route, from);
  const toIndex = chainIndexOf(route, to);
  if (fromIndex < 0 || toIndex < 0) return checked;
  if (nextAfter(route, fromIndex) !== toIndex) return checked;
  const edge = requiredEdges(route).find((candidate) =>
    sameCell(candidate.from, from) && sameCell(candidate.to, to));
  if (!edge || checked.includes(edge.key)) return checked;
  return [...checked, edge.key];
}

export function routeTotals(route: GuardRoute, checked: readonly string[]): { total: number; covered: number } {
  const edges = requiredEdges(route);
  return { total: edges.length, covered: edges.filter((edge) => checked.includes(edge.key)).length };
}
