import { chainIndexOf } from "../lib/coverage";
import type { Cell, Direction } from "@/shared/grid";
import type { GuardMode, GuardRoute, Level } from "@/shared/world";
import type { RejoinPlan } from "../lib/rejoin";

export type WaitReason = "occupied" | "blocked" | "junction";

export interface Guard {
  readonly route: GuardRoute;
  readonly cell: Cell;
  readonly facing: Direction;
  readonly mode: GuardMode;
  /** 巡逻锚点：守卫沿巡线链正向逐格前进；离队后停在链外时仍保留最后锚点。 */
  readonly chainIndex: number;
  /** 当前这一轮巡逻的起点；走满一圈回到这里即结算本轮覆盖。 */
  readonly roundStart: number;
  readonly target: Cell | null;
  readonly searchLeft: number;
  /** 本轮按正向真正走过的必查边。 */
  readonly checked: readonly string[];
  /** 回归中的合流计划；调查/搜索阶段为空，界面按当前位置实时推算。 */
  readonly merge: RejoinPlan | null;
  /** 本轮回归已穿越过的合流口格键，同一个合流口只允许穿越一次。 */
  readonly crossed: readonly string[];
  readonly waiting: WaitReason | null;
  readonly detoured: boolean;
}

export const modeLabels: Record<GuardMode, string> = {
  patrol: "巡逻", investigate: "调查", search: "搜索", return: "返回"
};

export const waitLabels: Record<WaitReason, string> = {
  occupied: "等待让路", blocked: "绕行受阻", junction: "合流口限行"
};

export function createGuards(level: Level): Guard[] {
  return level.routes.map((route) => {
    const chainIndex = Math.max(0, chainIndexOf(route, route.points[0]));
    return {
      route,
      cell: route.points[0],
      facing: route.facing,
      mode: "patrol",
      chainIndex,
      roundStart: chainIndex,
      target: null,
      searchLeft: 0,
      checked: [],
      merge: null,
      crossed: [],
      waiting: null,
      detoured: false
    };
  });
}
