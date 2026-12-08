<template>
  <ChartCard class="min-h-[220px]">
    <ChartContainer
      :title="view.title"
      :error="view.rows ? null : 'Could not load tasks'"
      :empty="Boolean(view.rows) && !people.length"
    >
      <template #title-suffix><InfoTip :text="info" /></template>
      <template v-if="view.cut" #actions>
        <Tooltip text="Open task list">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Open task list"
            @click="actions.openTaskList({ is_group: 0 })"
          >
            <template #icon><LucideArrowUpRight class="size-4" /></template>
          </Button>
        </Tooltip>
      </template>
      <template #error>
        <span class="text-sm-medium text-ink-red-7">Could not load tasks</span>
      </template>
      <template #empty>
        <OverviewEmpty :icon="LucideUsers" :title="view.empty" />
      </template>

      <div class="-mx-2.5 flex flex-col">
        <!-- a native button around the row: as="button" would resolve to frappe-ui's
             globally registered Button component -->
        <button
          v-for="(item, index) in people"
          :key="item.user || 'unassigned'"
          type="button"
          class="block w-full text-start focus-visible:outline-none"
          @mouseenter="active = index"
          @mouseleave="active = null"
          @focus="active = index"
          @blur="active = null"
          @click="view.open(item.row)"
        >
        <ItemListRow size="md" :active="active === index">
          <template #prefix>
            <Avatar
              v-if="item.user"
              size="lg"
              :label="item.fullname"
              :image="item.image"
              :theme="avatarTheme(item.fullname)"
            />
            <span
              v-else
              class="flex size-7 items-center justify-center rounded-full border border-dashed border-outline-gray-4 text-base text-ink-gray-5"
              title="Unassigned"
              aria-hidden="true"
            >
              ?
            </span>
          </template>
          <span class="block truncate" :class="item.user ? 'text-ink-gray-8' : 'text-ink-gray-5'">
            {{ item.user ? item.fullname : 'Unassigned' }}
          </span>
          <span class="block text-sm text-ink-gray-5">
            {{ view.count(item.row) }}
            <template v-if="view.note(item.row)">
              · <span class="text-ink-red-7">{{ view.note(item.row) }}</span>
            </template>
          </span>
        </ItemListRow>
        </button>
      </div>
    </ChartContainer>
  </ChartCard>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Avatar, Button, ItemListRow, Tooltip } from 'frappe-ui'
import { ChartCard, ChartContainer } from 'frappe-ui/charts'
import InfoTip from './InfoTip.vue'
import OverviewEmpty from './OverviewEmpty.vue'
import { avatarTheme, person, t, useActions } from '../support'
import LucideUsers from '~icons/lucide/users'

const MAX_ROWS = 5

const props = defineProps({ data: { type: Object, required: true } })

const actions = useActions()

const info =
  'A task shared by several people counts for each of them. Group tasks are left out, as their subtasks carry the work.'

const view = computed(() => {
  if (props.data.delivery) {
    const completed = props.data.completed_by_assignee
    return {
      title: 'Completed by assignee',
      rows: completed?.rows,
      count: (row) => t('{0} completed', [row.completed]),
      note: (row) => (row.late ? t('{0} late', [row.late]) : ''),
      empty: 'No completed tasks',
      open: (row) => actions.openList('Task', { name: ['in', row.tasks] }),
    }
  }
  let rows = props.data.workload?.rows
  const cut = rows && rows.length > MAX_ROWS
  if (cut) {
    const unassigned = rows.find((row) => !row.user)
    rows = unassigned ? [...rows.slice(0, MAX_ROWS - 1), unassigned] : rows.slice(0, MAX_ROWS)
  }
  return {
    title: 'Open tasks by assignee',
    rows,
    cut,
    count: (row) => t('{0} open', [row.open]),
    note: (row) => (row.overdue ? t('{0} overdue', [row.overdue]) : ''),
    empty: 'No open tasks',
    open: (row) => actions.openTaskList({ name: ['in', row.tasks] }),
  }
})

const people = computed(() => (view.value.rows || []).map((row) => ({ row, ...(row.user ? person(row.user) : {}) })))
const active = ref(null)
</script>
