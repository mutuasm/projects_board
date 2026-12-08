<template>
  <div
    v-if="items.length"
    class="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-sm text-ink-gray-5"
  >
    <template v-for="(item, index) in items" :key="index">
      <span v-if="index" class="h-3.5 w-px bg-outline-gray-2" aria-hidden="true" />
      <span class="flex items-center gap-1.5">
        <component :is="item.icon" v-if="item.icon" class="size-4" aria-hidden="true" />
        <span v-if="item.text">{{ item.text }}</span>
        <span v-if="item.prefix">{{ item.prefix }}</span>
        <button
          v-if="item.onClick"
          type="button"
          class="font-medium text-ink-gray-8 hover:underline"
          @click="item.onClick"
        >
          {{ item.label }}
        </button>
        <span v-else-if="item.label" class="font-medium text-ink-gray-8">{{ item.label }}</span>
        <span v-if="item.note" :class="item.noteError ? 'text-ink-red-7' : 'text-ink-gray-7'">
          {{ item.note }}
        </span>
      </span>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { dayjs } from '@/utils/format'
import { format, t, useActions } from '../support'
import LucideCircleCheck from '~icons/lucide/circle-check'
import LucideCircleX from '~icons/lucide/circle-x'
import LucideFlag from '~icons/lucide/flag'

const props = defineProps({
  data: { type: Object, default: null },
  doc: { type: Object, required: true },
})

const actions = useActions()
const full = (date) => format.date(date, 'D MMM YYYY')

const range = computed(() => {
  const { expected_start_date: start, expected_end_date: end } = props.doc
  if (!start && !end) return ''
  if (!end) return t('From {0}', [full(start)])
  if (!start) return t('Until {0}', [full(end)])
  const sameYear = dayjs(start).year() === dayjs(end).year()
  return format.date(start, sameYear ? 'D MMM' : 'D MMM YYYY') + ' – ' + full(end)
})

const items = computed(() => {
  const data = props.data
  if (data?.summary?.all_cancelled) return []
  if (data?.delivery) {
    return [data.delivery.status === 'Cancelled' ? cancelled(data.delivery) : delivered(data.delivery)]
  }
  const list = []
  const milestone = data?.summary?.has_tasks && data.milestone
  if (milestone && (milestone.next || milestone.all_met)) list.push(nextMilestone(milestone))
  if (range.value) list.push({ text: range.value })
  return list
})

function delivered({ finished_on, planned_end, days_late }) {
  const item = {
    icon: LucideCircleCheck,
    label: finished_on ? t('Completed {0}', [full(finished_on)]) : 'Completed',
  }
  if (days_late != null) {
    let schedule = 'On time'
    if (days_late > 0) schedule = format.daysLate(days_late)
    else if (days_late < 0) schedule = format.daysEarly(-days_late)
    item.note = schedule + ' · ' + t('planned {0}', [full(planned_end)])
    item.noteError = days_late > 0
  }
  return item
}

function cancelled({ percent_complete }) {
  const notes = [t('{0}% complete', [format.number(percent_complete, percent_complete % 1 ? 1 : 0)])]
  if (range.value) notes.push(t('planned {0}', [range.value]))
  return { icon: LucideCircleX, label: 'Cancelled', note: notes.join(' · ') }
}

function nextMilestone({ next, all_met }) {
  const item = {
    icon: LucideFlag,
    prefix: 'Next milestone',
    label: next ? next.subject : 'All milestones met',
    onClick: () =>
      next ? actions.openTask(next.task) : actions.openList('Task', { project: props.doc.name, is_milestone: 1 }),
  }
  if (next?.due_date) {
    item.note = dueText(next)
    item.noteError = next.days_left < 0
  }
  return item
}

function dueText({ due_date, days_left }) {
  let relative = t('in {0} days', [days_left])
  if (days_left < 0) relative = format.daysLate(-days_left)
  else if (days_left === 0) relative = 'today'
  else if (days_left === 1) relative = 'tomorrow'
  return format.date(due_date, 'D MMM') + ' · ' + relative
}
</script>
