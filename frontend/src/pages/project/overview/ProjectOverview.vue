<template>
  <!-- ERPNext's Project Overview (the Project form's Overview tab), drawn from the
       same erpnext.projects...get_project_overview data, so both show the same figures -->
  <div class="flex flex-col gap-5" :aria-busy="loading">
    <OverviewHeader :data="data" :doc="doc || {}" />

    <template v-if="loading || failed">
      <StatCards :data="null" :loading="loading" :project="project" />
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
        <ChartCard v-for="title in PLACEHOLDERS" :key="title" class="h-[220px]">
          <ChartContainer :title="title" :loading="loading" :error="loading ? null : 'Could not load tasks'">
            <template #error>
              <span class="text-sm-medium text-ink-red-7">Could not load tasks</span>
            </template>
          </ChartContainer>
        </ChartCard>
      </div>
      <div v-if="failed" class="flex items-center gap-3 text-sm text-ink-gray-6">
        <span>Could not load the overview. {{ errorText }}</span>
        <Button size="sm" @click="load">Retry</Button>
      </div>
    </template>

    <OverviewEmpty
      v-else-if="!data.summary.has_tasks"
      :icon="LucideSquareCheck"
      title="No tasks yet"
      description="Progress, deadlines, workload and costs for this project will show up here once tasks are added."
      :actions="permissions.canCreateTask ? [{ label: 'New task', icon: LucidePlus, onClick: actions.newTask }] : []"
    />

    <OverviewEmpty
      v-else-if="data.summary.all_cancelled"
      :icon="LucideCircleX"
      title="All tasks were cancelled"
      :description="`None of this project's ${data.summary.task_count} tasks went ahead, so there is no progress or workload to show.`"
      :actions="[{ label: 'View tasks', onClick: () => actions.openList('Task', { project }) }]"
    />

    <template v-else>
      <StatCards :data="data" :project="project" />

      <template v-if="hasChart">
        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
          <ProgressChart :chart="data.planned_vs_completed" :delivery="data.delivery" />
          <TaskDonut
            :breakdown="data.delivery ? data.tasks_by_delivery : data.tasks_by_status"
            :delivery="Boolean(data.delivery)"
          />
        </div>
        <AttentionList :data="data" />
        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
          <PeopleCard :data="data" />
          <ProfitabilityCard v-if="showProfitability" :profitability="data.profitability" />
        </div>
      </template>

      <template v-else>
        <AttentionList :data="data" />
        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
          <TaskDonut
            :breakdown="data.delivery ? data.tasks_by_delivery : data.tasks_by_status"
            :delivery="Boolean(data.delivery)"
          />
          <ProfitabilityCard v-if="showProfitability" :profitability="data.profitability" />
        </div>
        <PeopleCard :data="data" />
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Button, call } from 'frappe-ui'
import { ChartCard, ChartContainer } from 'frappe-ui/charts'
import { EVENTS, on } from '@/data/bus'
import { batched, onListUpdate } from '@/data/realtime'
import { permissions } from '@/data/session'
import { useUsers } from '@/data/users'
import AttentionList from './components/AttentionList.vue'
import OverviewEmpty from './components/OverviewEmpty.vue'
import OverviewHeader from './components/OverviewHeader.vue'
import PeopleCard from './components/PeopleCard.vue'
import ProfitabilityCard from './components/ProfitabilityCard.vue'
import ProgressChart from './components/ProgressChart.vue'
import StatCards from './components/StatCards.vue'
import TaskDonut from './components/TaskDonut.vue'
import { createActions, provideActions } from './support'
import LucideCircleX from '~icons/lucide/circle-x'
import LucidePlus from '~icons/lucide/plus'
import LucideSquareCheck from '~icons/lucide/square-check'

const OVERVIEW = 'erpnext.projects.doctype.project.project_overview.get_project_overview'

const props = defineProps({
  project: { type: String, required: true },
  doc: { type: Object, default: null },
})
const emit = defineEmits(['new-task'])

// names and pictures for the assignee avatars
useUsers()

const actions = createActions(() => props.project, { newTask: () => emit('new-task') })
provideActions(actions)

const result = ref(null)
const error = ref(null)
let request = 0

async function load() {
  const current = ++request
  const project = props.project
  try {
    const data = await call(OVERVIEW, { project })
    if (current !== request) return
    result.value = data
    error.value = null
  } catch (e) {
    if (current !== request) return
    error.value = e
  }
}

// the page stays mounted when another project opens
const data = computed(() => (result.value?.project === props.project ? result.value : null))
const failed = computed(() => Boolean(error.value || data.value?.errors?.summary))
const loading = computed(() => !failed.value && !data.value)
const errorText = computed(() =>
  error.value?.exc_type === 'PermissionError' || /not permitted/i.test(error.value?.message || '')
    ? "You don't have access to this project's overview."
    : 'Project details are still on the other tabs.',
)

const hasChart = computed(() => {
  const chart = data.value.planned_vs_completed
  return !chart || chart.points.length > 0
})
const showProfitability = computed(() => Boolean(data.value.profitability || data.value.errors.profitability))

const PLACEHOLDERS = ['Planned vs completed', 'Needs attention', 'Tasks by status', 'Open tasks by assignee']

watch(
  () => props.project,
  () => {
    error.value = null
    load()
  },
  { immediate: true },
)

// a task saved here, by someone else or in the desk redraws the figures once things settle
const reloadSoon = batched(() => load(), 1500)
let stops = []
onMounted(() => {
  stops = [
    on(EVENTS.TASK_UPDATED, () => reloadSoon()),
    onListUpdate('Task', () => reloadSoon()),
    onListUpdate('Project', (event) => event?.name === props.project && reloadSoon()),
  ]
})
onUnmounted(() => stops.forEach((stop) => stop()))

defineExpose({ reload: load })
</script>
