import { cellKey } from "@/shared/grid";
import { projectedMerge, type RejoinPlan } from "../lib/rejoin";
import { routeTotals, segmentStates, uncoveredCellKeys } from "../lib/coverage";
import { modeLabels, type Guard } from "../model/guards";

export interface SegmentView {
  readonly id: string;
  readonly label: string;
  readonly required: number;
  readonly covered: number;
  readonly state: "pending" | "partial" | "done";
}

export interface GuardView {
  readonly id: string;
  readonly label: string;
  readonly mode: string;
  readonly waiting: string | null;
  readonly detoured: boolean;
  readonly total: number;
  readonly covered: number;
  readonly segments: SegmentView[];
  /** 巡逻中的守卫没有合流计划；离队/回归中的守卫才显示“预计合流点”。 */
  readonly merge: RejoinPlan | null;
  /** 合流计划是否在回归途中（否则为调查/搜索阶段的预计值）。 */
  readonly mergeLocked: boolean;
}

/** 守卫当前的合流计划：回归途中用锁定计划，调查/搜索途中按当前位置实时推算。 */
export function mergePlan(guard: Guard): RejoinPlan | null {
  if (guard.mode === "patrol") return null;
  return guard.merge ?? projectedMerge(guard.route, guard.checked, guard.cell, guard.roundStart);
}

export function guardView(guard: Guard): GuardView {
  const totals = routeTotals(guard.route, guard.checked);
  const segments = segmentStates(guard.route, guard.checked).map((state) => ({
    id: state.segment.id,
    label: state.segment.label,
    required: state.required.length,
    covered: state.covered,
    state: state.covered === state.required.length ? "done" : state.covered > 0 ? "partial" : "pending"
  }) as const);
  return {
    id: guard.route.id,
    label: guard.route.label,
    mode: modeLabels[guard.mode],
    waiting: guard.waiting,
    detoured: guard.detoured,
    total: totals.total,
    covered: totals.covered,
    segments,
    merge: mergePlan(guard),
    mergeLocked: guard.mode === "return" && guard.merge !== null
  };
}

/** 地图叠加层：预计合流点（仅离队/回归中的守卫）、尚未覆盖的必查边与合流口。 */
export function coverageOverlay(guards: readonly Guard[]) {
  const merges = new Set<string>();
  const uncovered = new Set<string>();
  const junctions = new Set<string>();
  for (const guard of guards) {
    const plan = mergePlan(guard);
    if (plan) merges.add(cellKey(plan.mergeCell));
    for (const key of uncoveredCellKeys(guard.route, guard.checked)) uncovered.add(key);
    for (const segment of guard.route.segments) junctions.add(cellKey(segment.edges[0]));
  }
  return { merges, uncovered, junctions };
}
