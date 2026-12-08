<template>
  <Dialog v-model="show" size="xl" bare>
    <template #default>
      <!-- Flow's answer takes the palette's place; search stays mounted underneath -->
      <FlowChatCard
        v-if="askFlow.open"
        surface="palette"
        @back="backToSearch"
        @navigate="show = false"
        @handoff="show = false"
      />
      <div v-show="!askFlow.open" class="flex flex-col">
        <div class="flex items-center gap-2 border-b border-outline-gray-2 px-4 py-3">
          <LucideSearch class="size-4 shrink-0 text-ink-gray-4" />
          <input
            ref="input"
            v-model="query"
            type="text"
            placeholder="Search tasks and projects, or jump to a view…"
            class="w-full border-none bg-transparent p-0 text-base text-ink-gray-8 placeholder:text-ink-gray-4 focus:outline-none focus:ring-0"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="onEnter"
            @keydown.tab="onTab"
            @keydown.esc="show = false"
          />
          <LoadingIndicator v-if="searching" class="size-4 text-ink-gray-5" />
          <kbd
            class="hidden rounded-4 border border-outline-gray-2 px-1.5 py-0.5 text-xs text-ink-gray-5 sm:block"
          >
            esc
          </kbd>
        </div>

        <!-- the open Flow chat, pinned above the results -->
        <button
          v-if="chatPinned"
          type="button"
          class="mx-2 mt-2 flex w-[calc(100%-1rem)] items-center gap-2.5 rounded-4 bg-surface-gray-2 px-2.5 py-2 text-start hover:bg-surface-gray-3"
          @mousedown.prevent
          @click="showAskFlow"
        >
          <LucideLoaderCircle
            v-if="askFlow.status === 'working'"
            class="size-3.5 shrink-0 animate-spin text-ink-gray-5"
          />
          <LucideCircleAlert
            v-else-if="['needs_you', 'error'].includes(askFlow.status)"
            class="size-3.5 shrink-0"
            :class="askFlow.status === 'error' ? 'text-ink-red-6' : 'text-ink-amber-6'"
          />
          <FlowIcon v-else class="size-3.5 shrink-0 text-ink-gray-5" />
          <span class="min-w-0 flex-1 truncate text-sm text-ink-gray-8">{{ askFlow.question }}</span>
          <span class="shrink-0 text-xs text-ink-gray-5">{{ chatState }}</span>
        </button>

        <div class="thin-scrollbar max-h-96 overflow-y-auto p-1.5">
          <template v-for="group in groups" :key="group.label">
            <p
              v-if="group.items.length"
              class="px-2.5 pb-1 pt-2 text-xs-medium uppercase tracking-wide text-ink-gray-5"
            >
              {{ group.label }}
            </p>
            <button
              v-for="item in group.items"
              :key="item.key"
              class="flex w-full items-center gap-2.5 rounded-4 px-2.5 py-2 text-left"
              :class="
                flat[cursor]?.key === item.key && (item.key !== 'ask-flow' || arrowed)
                  ? 'bg-surface-gray-3'
                  : 'hover:bg-surface-gray-2'
              "
              @click="run(item)"
              @mousemove="cursor = flat.findIndex((i) => i.key === item.key)"
            >
              <component :is="item.icon" class="size-4 shrink-0 text-ink-gray-5" />
              <span class="min-w-0 flex-1 truncate text-sm text-ink-gray-8">
                {{ item.label }}
              </span>
              <span v-if="item.hint" class="shrink-0 text-xs text-ink-gray-5">
                {{ item.hint }}
              </span>
              <kbd
                v-if="item.key === 'ask-flow'"
                class="shrink-0 rounded-4 bg-surface-gray-3 px-1 py-0.5 font-sans text-xs text-ink-gray-5"
              >
                Tab
              </kbd>
            </button>
          </template>

          <p v-if="!flat.length" class="px-2.5 py-6 text-center text-sm text-ink-gray-5">
            Nothing matches “{{ query }}”
          </p>
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Dialog, LoadingIndicator } from 'frappe-ui'
import FlowChatCard from '@/components/flow/FlowChatCard.vue'
import FlowIcon from '@/components/flow/FlowIcon.vue'
import api from '@/data/api'
import { ask, askFlow, canAskFlow, hideAskFlow, recordContext, showAskFlow } from '@/data/flow'
import { projects } from '@/data/projects'
import { openTask } from '@/utils/taskPanel'
import { debounce } from '@/utils/debounce'

import LucideLayoutGrid from '~icons/lucide/layout-grid'
import LucideHome from '~icons/lucide/home'
import LucideCircleUser from '~icons/lucide/circle-user'
import LucideSquareCheck from '~icons/lucide/square-check'
import LucideFolder from '~icons/lucide/folder'
import LucideCircleAlert from '~icons/lucide/circle-alert'
import LucideLoaderCircle from '~icons/lucide/loader-circle'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue'])

const show = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const router = useRouter()
const input = ref(null)
const query = ref('')
const cursor = ref(0)
const taskResults = ref([])
const searching = ref(false)

const navItems = computed(() =>
  [
    {
      key: 'nav:home',
      label: 'Home',
      icon: LucideHome,
      hint: 'g then h',
      run: () => router.push({ name: 'Home' }),
    },
    {
      key: 'nav:work',
      label: 'Work',
      icon: LucideCircleUser,
      hint: 'g then w',
      run: () => router.push({ name: 'Work' }),
    },
    {
      key: 'nav:projects',
      label: 'All projects',
      icon: LucideLayoutGrid,
      hint: 'g then p',
      run: () => router.push({ name: 'Projects' }),
    },
  ].filter((item) => matches(item.label)),
)

const projectItems = computed(() =>
  projects.value
    .filter((p) => matches(p.project_name))
    .slice(0, 6)
    .map((p) => ({
      key: `project:${p.name}`,
      label: p.project_name,
      icon: LucideFolder,
      hint: `${p.open_tasks} open`,
      run: () => router.push({ name: 'Board', params: { project: p.name } }),
    })),
)

const taskItems = computed(() =>
  taskResults.value.map((t) => ({
    key: `task:${t.name}`,
    label: t.subject,
    icon: LucideSquareCheck,
    hint: t.status,
    run: () => openTask(t.name),
  })),
)

/**
 * "Ask Flow" for the typed text, from three characters. It is the last row, so Enter
 * never sends half a question; Tab asks.
 */
const MIN_QUESTION = 3
const route = useRoute()
const askItems = computed(() => {
  const question = query.value.trim()
  if (!canAskFlow() || question.length < MIN_QUESTION) return []
  const context = currentContext()
  return [
    {
      key: 'ask-flow',
      label: `Ask Flow: ${question}`,
      icon: FlowIcon,
      hint: context ? `About ${context.title || context.name}` : '',
      keepOpen: true,
      run: () => askQuestion(question, context),
    },
  ]
})

function currentContext() {
  const project = projects.value.find((p) => p.name === route.params.project)
  return recordContext(route, { projectTitle: project?.project_name || '' })
}

function askQuestion(question, context) {
  showAskFlow()
  ask(question, { context })
}

/** Tab asks Flow whatever is typed, wherever the cursor is. */
function onTab(event) {
  const item = askItems.value[0]
  if (!item) return
  event.preventDefault()
  item.run()
}

const chatPinned = computed(() => canAskFlow() && Boolean(askFlow.session || askFlow.question))
const CHAT_STATES = { working: 'Answering…', needs_you: 'Needs approval', error: 'Failed' }
const chatState = computed(() => CHAT_STATES[askFlow.status] || 'Answered')

function backToSearch() {
  query.value = ''
  nextTick(() => input.value?.focus())
}

const groups = computed(() => [
  { label: 'Go to', items: navItems.value },
  { label: 'Projects', items: projectItems.value },
  { label: 'Tasks', items: taskItems.value },
  { label: 'Ask', items: askItems.value },
])

const flat = computed(() => groups.value.flatMap((g) => g.items))

function matches(text) {
  const q = query.value.trim().toLowerCase()
  return !q || String(text).toLowerCase().includes(q)
}

const searchTasks = debounce(async (txt) => {
  if (!txt || txt.length < 2) {
    taskResults.value = []
    searching.value = false
    return
  }
  searching.value = true
  try {
    taskResults.value = (await api.searchTasks({ txt, limit: 8 })) || []
  } finally {
    searching.value = false
  }
}, 250)

watch(query, (value) => {
  cursor.value = 0
  arrowed.value = false
  searchTasks(value.trim())
})

watch(show, async (open) => {
  // the chat stays open for next time; the palette reopens on its search
  if (!open) return hideAskFlow()
  query.value = ''
  taskResults.value = []
  cursor.value = 0
  await nextTick()
  input.value?.focus()
})

// Ask Flow is only ever picked on purpose: by Tab, a click, or arrowing onto it.
const arrowed = ref(false)

function move(delta) {
  if (!flat.value.length) return
  arrowed.value = true
  cursor.value = (cursor.value + delta + flat.value.length) % flat.value.length
}

function onEnter() {
  const item = flat.value[cursor.value]
  if (item?.key === 'ask-flow' && !arrowed.value) return
  run(item)
}

function run(item) {
  if (!item) return
  if (!item.keepOpen) show.value = false
  item.run()
}
</script>
