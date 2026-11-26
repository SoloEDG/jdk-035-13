export { createGuards, modeLabels, waitLabels, type Guard, type WaitReason } from "./model/guards";
export { advanceGuards, respondToClues } from "./model/advance";
export { guardNotes } from "./model/notes";
export { coverageOverlay, guardView, mergePlan, type GuardView, type SegmentView } from "./model/view";
export {
  chainIndexOf, isJunction, nextAfter, requiredEdges, routeChain, routeTotals, segmentStates,
  uncoveredCellKeys, uncoveredEdges, type RequiredEdge, type SegmentState
} from "./lib/coverage";
export { planRejoin, projectedMerge, type RejoinPlan } from "./lib/rejoin";
export { stepToward, type Step } from "./lib/path";
export { default as PatrolPanel } from "./ui/PatrolPanel.vue";
