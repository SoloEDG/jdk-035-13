import type { Guard, WaitReason } from "./guards";
import type { Cell } from "@/shared/grid";
import { cellKey } from "@/shared/grid";
import { routeTotals, segmentStates } from "../lib/coverage";
import { waitLabels, modeLabels } from "./guards";

const describe = (guard: Guard) => `守卫 ${guard.route.id}`;
const cellAt = (cell: Cell) => `(${cell.x},${cell.y})`;

/**
 * 对比两回合的守备状态，产出给行动记录看的注释：
 * 合流/改道、第二次线索打断后保留的覆盖、等待让路/合流口限行、绕行、整轮补查完成。
 */
export function guardNotes(before: readonly Guard[], after: readonly Guard[]): string[] {
  const notes: string[] = [];
  for (const [index, guard] of after.entries()) {
    const prior = before[index];
    if (!prior) continue;

    const becameReturn = prior.mode !== "return" && guard.mode === "return" && guard.merge;
    if (becameReturn) {
      notes.push(`${describe(guard)} ${modeLabels[prior.mode]}结束，预计在 ${cellAt(guard.merge!.mergeCell)} 合流：${guard.merge!.reason}`);
    }

    // 已经在调查/搜索/回归中被新线索再次打断：只换目标，本轮已完成部分保留。
    const secondClue = guard.mode === "investigate" && prior.mode !== "patrol"
      && guard.target && (!prior.target || cellKey(prior.target) !== cellKey(guard.target));
    if (secondClue) {
      const totals = routeTotals(guard.route, guard.checked);
      const kept = totals.covered ? `本轮已查 ${totals.covered}/${totals.total} 段边保留` : "本轮尚无已查边";
      notes.push(`${describe(guard)} 被第二个线索临时打断，改赴 ${cellAt(guard.target!)}；${kept}`);
    }

    if (guard.waiting && guard.waiting !== prior.waiting) {
      notes.push(`${describe(guard)} 在 ${cellAt(guard.cell)} ${waitLabels[guard.waiting as WaitReason]}`);
    }
    if (guard.detoured && !prior.detoured) {
      notes.push(`${describe(guard)} 原路被占，绕行前往 ${cellAt(guard.cell)}`);
    }

    const beforeTotals = routeTotals(guard.route, prior.checked);
    const afterTotals = routeTotals(guard.route, guard.checked);
    if (beforeTotals.covered < beforeTotals.total && afterTotals.covered === afterTotals.total
      && guard.mode === "patrol") {
      const segments = segmentStates(guard.route, guard.checked).map((state) => state.segment.label).join("、");
      notes.push(`${describe(guard)} 本轮必查边已全部补查（${segments}）`);
    }
  }
  return notes;
}
