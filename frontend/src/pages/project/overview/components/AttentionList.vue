<template>
  <section v-if="section.list?.total !== 0" class="flex flex-col gap-3">
    <div class="flex items-end justify-between gap-2">
      <div class="min-w-0">
        <h2 class="text-base font-semibold text-ink-gray-8">{{ section.title }}</h2>
        <p v-if="section.list" class="mt-0.5 text-sm text-ink-gray-5">{{ section.subtitle }}</p>
      </div>
      <Button size="sm" variant="ghost" @click="actions.openTaskList()">
        Task list
        <template #suffix><LucideArrowUpRight class="size-3.5" /></template>
      </Button>
    </div>

    <p v-if="!section.list" class="text-sm text-ink-red-7">Could not load tasks</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <div class="min-w-[600px]">
        <List
          class="list-row-px-3"
          :columns="['minmax(10rem,1fr)', '104px', '112px', '80px', '80px']"
          :row-height="44"
        >
          <ListHeader>
            <ListHeaderCell>Task</ListHeaderCell>
            <ListHeaderCell>{{ section.badgeLabel }}</ListHeaderCell>
            <ListHeaderCell>Assigned to</ListHeaderCell>
            <ListHeaderCell class="justify-end">Due date</ListHeaderCell>
            <ListHeaderCell class="justify-end">Delayed by</ListHeaderCell>
          </ListHeader>
          <ListRow
            v-for="row in section.list.tasks"
            :key="row.task"
            :href="actions.taskLink(row.task)"
            @click="openLink($event, row.task)"
          >
            <ListCell>
              <span class="truncate text-sm text-ink-gray-8">{{ row.subject }}</span>
            </ListCell>
            <ListCell>
              <Badge size="sm" :label="badge(row.reason).label" :theme="badge(row.reason).theme" />
            </ListCell>
            <ListCell>
              <AssigneeStack :users="row.assigned_to" />
            </ListCell>
            <ListCell class="justify-end">
              <span class="text-sm tabular-nums text-ink-gray-8">{{ dueText(row.due_date) }}</span>
            </ListCell>
            <ListCell class="justify-end">
              <span class="text-sm tabular-nums text-ink-gray-8">{{ delayText(row.days_late) }}</span>
            </ListCell>
          </ListRow>
        </List>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { Badge, Button } from 'frappe-ui'
import { List, ListCell, ListHeader, ListHeaderCell, ListRow } from 'frappe-ui/list'
import { dayjs } from '@/utils/format'
import AssigneeStack from './AssigneeStack.vue'
import { t, useActions } from '../support'

const props = defineProps({ data: { type: Object, required: true } })

const actions = useActions()

const REASONS = {
  Overdue: { label: 'Overdue', theme: 'red' },
  Blocked: { label: 'Blocked', theme: 'amber' },
  Unassigned: { label: 'Unassigned', theme: 'gray' },
  'Due Soon': { label: 'Due soon', theme: 'blue' },
}
const STATUSES = {
  Open: { label: 'Open', theme: 'gray' },
  Working: { label: 'Working', theme: 'blue' },
  'Pending Review': { label: 'Pending review', theme: 'violet' },
}

const section = computed(() => {
  const { delivery } = props.data
  if (delivery) {
    return {
      list: props.data.loose_ends,
      title: 'Loose ends',
      subtitle:
        delivery.status === 'Cancelled'
          ? 'Tasks still open on this cancelled project'
          : 'Tasks still open on this completed project',
      badgeLabel: 'Status',
      badges: STATUSES,
    }
  }
  const list = props.data.needs_attention
  return {
    list,
    title: 'Needs attention',
    subtitle: list && t('Overdue, blocked, unassigned, or due in the next {0} days', [list.due_soon_days]),
    badgeLabel: 'Reason',
    badges: REASONS,
  }
})

const badge = (reason) => section.value.badges[reason] || { label: reason, theme: 'gray' }

const dueText = (date) => {
  if (!date) return ''
  const due = dayjs(date)
  return due.format(due.year() === dayjs().year() ? 'D MMM' : 'D MMM YYYY')
}
const delayText = (days) => (!days ? '' : days === 1 ? '1 day' : t('{0} days', [days]))

// a plain click opens the task in the board's panel; modifier clicks are the browser's
function openLink(event, task) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return
  event.preventDefault()
  actions.openTask(task)
}
</script>
