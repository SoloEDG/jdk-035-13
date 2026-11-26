<script setup lang="ts">
import { Navigation, Merge, TriangleAlert, Timer, Route } from "lucide-vue-next";
import { computed } from "vue";
import type { Guard } from "../model/guards";
import { guardView } from "../model/view";
import { waitLabels, type WaitReason } from "../model/guards";

const props = defineProps<{ guards: readonly Guard[] }>();
const rotations = { north: -45, east: 45, south: 135, west: 225 };
const rows = computed(() => props.guards.map((guard) => ({ guard, view: guardView(guard) })));
const point = (cell: { x: number; y: number }) => `(${cell.x},${cell.y})`;
</script>

<template>
  <section class="status-section patrol-section" aria-labelledby="patrol-heading">
    <h2 id="patrol-heading">守卫状态</h2>
    <ul class="guard-list">
      <li v-for="{ guard, view } in rows" :key="view.id" :data-guard-row="view.id">
        <div class="guard-line">
          <span class="guard-id">{{ view.id }}</span>
          <span class="guard-name">{{ view.label }}</span>
          <span class="guard-mode" :class="guard.mode"><Navigation :style="{ transform: `rotate(${rotations[guard.facing]}deg)` }" :size="12" />{{ view.mode }}</span>
        </div>
        <div class="guard-coverage" :class="{ complete: view.covered === view.total }" :data-covered="view.covered" :data-total="view.total">
          <Route :size="12" />
          <span v-for="segment in view.segments" :key="segment.id" class="segment-chip" :class="segment.state" :data-segment="segment.id">
            {{ segment.label }} {{ segment.covered }}/{{ segment.required }}
          </span>
          <span v-if="view.covered === view.total" class="chip-done">本轮已查完</span>
        </div>
        <div v-if="view.merge" class="guard-merge" :class="{ detour: view.merge.detoured }" data-merge-note>
          <Merge :size="12" />
          <span>{{ guard.mode === 'return' ? '合流中' : '预计合流' }} {{ point(view.merge.mergeCell) }} · {{ view.merge.reason }}</span>
        </div>
        <div v-if="view.waiting || view.detoured" class="guard-flags">
          <span v-if="view.waiting"><Timer :size="12" />{{ waitLabels[view.waiting as WaitReason] }}</span>
          <span v-if="view.detoured" class="detour"><TriangleAlert :size="12" />绕行</span>
        </div>
      </li>
    </ul>
  </section>
</template>
