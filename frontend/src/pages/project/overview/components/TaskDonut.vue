<template>
  <ChartCard class="h-[350px]">
    <DonutChart
      :title="delivery ? 'Tasks by outcome' : 'Tasks by status'"
      :error="breakdown ? null : 'Could not load tasks'"
      :data="slices"
      category="label"
      value="value"
      order="rows"
      :colors="colors"
      :max-slices="Math.max(slices.length, 1)"
      center-label="tasks"
      :format="count"
      @select="open"
    >
      <template #error>
        <span class="text-sm-medium text-ink-red-7">Could not load tasks</span>
      </template>
    </DonutChart>
  </ChartCard>
</template>

<script setup>
import { computed } from 'vue'
import { ChartCard, DonutChart } from 'frappe-ui/charts'
import { statusStyle } from '@/utils/constants'
import { OTHER_STATUS, OUTCOME_COLORS, STATUS_COLORS, format, useActions } from '../support'

const props = defineProps({
  breakdown: { type: Object, default: null },
  delivery: { type: Boolean, default: false },
})

const actions = useActions()

const slices = computed(() =>
  !props.breakdown
    ? []
    : props.delivery
      ? props.breakdown.outcomes.map(({ outcome, count, tasks }) => ({
          label: outcome,
          value: count,
          tasks,
          color: OUTCOME_COLORS[outcome],
        }))
      : props.breakdown.statuses.map(({ status, count, tasks }) => ({
          // the board's own name for a status, as its columns show it
          label: statusStyle(status).label || status,
          value: count,
          tasks,
          color: STATUS_COLORS[status] || OTHER_STATUS,
        })),
)
const colors = computed(() => Object.fromEntries(slices.value.map((slice) => [slice.label, slice.color])))

const count = (value) => format.number(value)
// a slice's tasks, by name, in the desk's task list
const open = ({ rows }) => rows?.[0] && actions.openList('Task', { name: ['in', rows[0].tasks] })
</script>
