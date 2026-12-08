<template>
  <div class="grid grid-cols-2 gap-4" :class="COLUMNS[cards.length] || 'lg:grid-cols-4'">
    <!-- two plain elements, not <component :is="'button'">: that string resolves to
         frappe-ui's globally registered Button instead of a native button -->
    <template v-for="card in cards" :key="card.label">
      <button
        v-if="card.onClick"
        type="button"
        class="block rounded-lg text-start transition hover:bg-surface-gray-1 focus-visible:ring-2 focus-visible:ring-outline-gray-3"
        @click="card.onClick()"
      >
        <NumberCard class="h-full" :title="card.label" :value="card.value" :color="card.color" :loading="card.loading">
          <template v-if="card.caption" #caption>
            <span :class="card.captionError ? 'text-ink-red-7' : 'text-ink-gray-5'">{{ card.caption }}</span>
          </template>
        </NumberCard>
      </button>
      <div v-else class="block rounded-lg">
        <NumberCard class="h-full" :title="card.label" :value="card.value" :color="card.color" :loading="card.loading">
          <template v-if="card.caption" #caption>
            <span :class="card.captionError ? 'text-ink-red-7' : 'text-ink-gray-5'">{{ card.caption }}</span>
          </template>
        </NumberCard>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { NumberCard } from 'frappe-ui/charts'
import { format, t, useActions } from '../support'

const props = defineProps({
  data: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  project: { type: String, required: true },
})

const actions = useActions()

const cards = computed(() => {
  const stats = props.data?.stats
  const delivery = stats && props.data.delivery
  const cancelled = delivery?.status === 'Cancelled'
  let labels = ['Open tasks', 'Overdue', 'Hours logged']
  if (cancelled) labels = ['Tasks delivered', 'Hours logged']
  else if (delivery) labels = ['Tasks delivered', 'On time', 'Hours logged']

  const failed = () => ({ value: '—', caption: 'Could not load tasks', captionError: true })
  let list = labels.map(() => (props.loading ? { loading: true, value: null } : failed()))
  const hours = stats?.hours && hoursCard(stats)
  if (cancelled) list = [deliveredCard(delivery), hours]
  else if (delivery) list = [deliveredCard(delivery), onTimeCard(delivery), hours]
  else if (stats) list = [openTasksCard(stats), overdueCard(stats), hours]

  list.forEach((card, index) => card && (card.label = labels[index]))
  list = list.filter(Boolean)
  if (stats && props.data.unbilled) list.push(unbilledCard(props.data.unbilled))
  return list
})

function openTasksCard({ open_tasks: { count, due_soon, due_soon_days } }) {
  let caption = 'None open'
  if (count) {
    caption = due_soon
      ? t('{0} due in the next {1} days', [due_soon, due_soon_days])
      : t('None due in the next {0} days', [due_soon_days])
  }
  return { value: format.number(count), caption, onClick: () => actions.openTaskList() }
}

function overdueCard({ overdue: { count, oldest_days_late, tasks } }) {
  return {
    value: format.number(count),
    color: count ? 'var(--ink-red-7)' : undefined,
    caption: count ? t('Oldest {0}', [format.daysLate(oldest_days_late)]) : 'Nothing overdue',
    // by name, as a due-date filter can't leave out tasks still awaiting review
    onClick: count ? () => actions.openList('Task', { name: ['in', tasks] }) : null,
  }
}

function deliveredCard({ total, completed, cancelled, open }) {
  const notes = []
  if (cancelled) notes.push(t('{0} cancelled', [cancelled]))
  if (open) notes.push(t('{0} still open', [open]))
  return {
    value: t('{0} of {1}', [format.number(completed), format.number(total)]),
    caption: notes.length ? notes.join(' · ') : 'All tasks completed',
    onClick: () => actions.openList('Task', { project: props.project, status: 'Completed' }),
  }
}

function onTimeCard({ rated, late }) {
  if (!rated) return { value: '—', caption: 'No expected end dates to compare' }
  let caption = 'Every task finished on time'
  if (late) caption = late === 1 ? '1 task finished late' : t('{0} tasks finished late', [late])
  return {
    value: Math.round(((rated - late) / rated) * 100) + '%',
    caption,
    onClick: () => actions.openList('Task', { project: props.project, status: 'Completed' }),
  }
}

function hoursCard({ hours: { logged, expected } }) {
  let caption = 'No expected time to compare'
  if (expected && logged > expected) {
    caption = t('{0} over {1} expected', [format.hours(logged - expected), format.hours(expected)])
  } else if (expected) {
    caption = t('{0}% of {1} expected', [Math.round((logged / expected) * 100), format.hours(expected)])
  }
  return {
    value: format.hours(logged),
    caption,
    onClick: () => actions.openList('Timesheet', { project: props.project, docstatus: 1 }),
  }
}

function unbilledCard({ amount, hours, currency }) {
  let caption = 'All billable time invoiced'
  if (amount) {
    caption =
      hours == null
        ? 'Billable time not invoiced'
        : t('{0} of billable time not invoiced', [format.hours(hours)])
  }
  return {
    label: 'Unbilled',
    value: format.money(amount, currency),
    caption,
    onClick: () =>
      actions.openList('Timesheet', {
        'Timesheet Detail.project': props.project,
        'Timesheet Detail.is_billable': 1,
        'Timesheet Detail.sales_invoice': ['is', 'not set'],
        docstatus: 1,
      }),
  }
}

const COLUMNS = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' }
</script>
