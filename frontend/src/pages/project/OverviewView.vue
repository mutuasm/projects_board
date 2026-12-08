<template>
  <div class="thin-scrollbar h-full overflow-y-auto px-4 pb-24 pt-4 sm:px-5 sm:pb-6">
    <div class="mx-auto flex max-w-6xl flex-col gap-8">
      <!-- the Project form's Overview from ERPNext: progress, deadlines, workload, costs -->
      <ProjectOverview :project="project" :doc="doc" @new-task="showNewTask = true" />

      <div class="grid gap-5 lg:grid-cols-2">
        <!-- native project fields, read-only summary -->
        <section class="pb-panel p-4">
          <h2 class="text-sm-semibold text-ink-gray-8">Details</h2>
          <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm sm:grid-cols-2">
            <div v-for="item in details" :key="item.label">
              <dt class="text-xs text-ink-gray-5">{{ item.label }}</dt>
              <dd class="text-ink-gray-8">{{ item.value || '—' }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="inReview.length" class="pb-panel p-4">
          <h2 class="flex items-center gap-2 text-sm-semibold text-ink-gray-8">
            <LucideClipboardCheck class="size-4 text-ink-amber-5" />
            In review
            <span class="text-xs tabular-nums text-ink-gray-5">{{ inReview.length }}</span>
          </h2>
          <ul class="mt-3 flex flex-col divide-y divide-outline-gray-1">
            <li
              v-for="task in inReview"
              :key="task.name"
              class="flex cursor-pointer items-center gap-2 py-2 text-sm hover:bg-surface-gray-1"
              @click="openTask(task.name)"
            >
              <span class="min-w-0 flex-1 truncate text-ink-gray-8">{{ task.subject }}</span>
              <AvatarStack :users="task.assignees || []" :max="2" size="xs" />
              <span
                class="w-24 shrink-0 text-right text-xs"
                :class="
                  !task.review_date
                    ? 'text-ink-amber-5'
                    : isPast(task.review_date)
                      ? 'font-medium text-ink-red-5'
                      : 'text-ink-gray-5'
                "
              >
                {{ task.review_date ? `by ${formatDate(task.review_date)}` : 'no review date' }}
              </span>
            </li>
          </ul>
        </section>

        <section class="pb-panel p-4">
          <h2 class="text-sm-semibold text-ink-gray-8">Recent activity</h2>
          <ul class="mt-3 flex flex-col gap-3">
            <li
              v-for="item in activity"
              :key="item.name"
              class="flex gap-2 text-sm"
            >
              <UserAvatar
                :user="{ full_name: item.full_name, user_image: item.user_image }"
                size="sm"
              />
              <div class="min-w-0">
                <!-- Vue drops whitespace between tags on separate lines, so the spaces are explicit -->
                <p class="text-ink-gray-8">
                  <span class="font-medium">{{ item.full_name }}</span>{{ ' ' }}
                  <span class="text-ink-gray-6">{{ verb(item.comment_type) }}</span>{{ ' ' }}
                  <button
                    class="text-left text-ink-gray-8 underline decoration-dotted underline-offset-2 hover:text-ink-gray-9"
                    @click="openTask(item.reference_name)"
                  >
                    {{ item.task_subject }}
                  </button>
                </p>
                <p
                  v-if="item.comment_type === 'Comment' && plainText(item.content)"
                  class="mt-1 line-clamp-2 text-xs text-ink-gray-6"
                >
                  “{{ plainText(item.content, 160) }}”
                </p>
                <p class="mt-0.5 text-xs text-ink-gray-5">{{ timeAgo(item.creation) }}</p>
              </div>
            </li>
            <li v-if="!activity.length" class="text-xs text-ink-gray-5">
              No activity yet.
            </li>
          </ul>
        </section>
      </div>
    </div>

    <CreateTaskDialog v-model="showNewTask" :project="project" @created="onCreated" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import AvatarStack from '@/components/AvatarStack.vue'
import CreateTaskDialog from '@/components/CreateTaskDialog.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import api from '@/data/api'
import { projectDoc as doc, tasks, upsertTask } from '@/data/board'
import { dayjs, formatDate, plainText, timeAgo } from '@/utils/format'
import { openTask } from '@/utils/taskPanel'
import ProjectOverview from './overview/ProjectOverview.vue'

const props = defineProps({ project: { type: String, required: true } })

const showNewTask = ref(false)

/** Waiting for sign-off, oldest review date first; undated ones last. */
const inReview = computed(() =>
  tasks.value
    .filter((t) => t.status === 'Pending Review')
    .sort((a, b) => (a.review_date || '9999').localeCompare(b.review_date || '9999')),
)
const isPast = (date) => dayjs(date).isBefore(dayjs().startOf('day'))
const activity = ref([])

const details = computed(() => [
  { label: 'Status', value: doc.value?.status },
  { label: 'Type', value: doc.value?.project_type },
  { label: '% complete method', value: doc.value?.percent_complete_method },
  { label: 'Expected start', value: formatDate(doc.value?.expected_start_date) },
  { label: 'Expected end', value: formatDate(doc.value?.expected_end_date) },
  { label: 'Actual start', value: formatDate(doc.value?.actual_start_date) },
  { label: 'Actual end', value: formatDate(doc.value?.actual_end_date) },
  { label: 'Customer', value: doc.value?.customer },
  { label: 'Department', value: doc.value?.department },
  { label: 'Company', value: doc.value?.company },
  { label: 'Cost center', value: doc.value?.cost_center },
])

function verb(type) {
  if (type === 'Comment') return 'commented on'
  if (type === 'Created') return 'created'
  if (type === 'Assigned') return 'was assigned'
  if (type === 'Assignment Completed') return 'completed'
  return 'updated'
}

function onCreated(task) {
  upsertTask(task)
}

watch(
  () => props.project,
  async (name) => {
    if (!name) return
    activity.value = []
    activity.value = (await api.getActivity(name, 20).catch(() => [])) || []
  },
  { immediate: true },
)
</script>
