<template>
  <Popover side="bottom" align="start" @open="onOpen">
    <template #trigger="{ open }">
      <button
        type="button"
        class="flex min-w-0 items-center gap-2 rounded-6 px-1.5 py-1 text-left transition-colors hover:bg-surface-gray-2"
        :class="open && 'bg-surface-gray-2'"
        :aria-label="`Showing ${label}'s work. Choose someone else`"
      >
        <Avatar size="sm" :image="triggerImage" :label="label" />
        <span class="truncate text-base font-medium text-ink-gray-9">{{ label }}</span>
        <LucideChevronDown class="size-4 shrink-0 text-ink-gray-5" />
      </button>
    </template>

    <template #default="{ close }">
      <div class="flex w-80 flex-col gap-1 p-1.5">
        <TextInput
          ref="searchInput"
          v-model="query"
          placeholder="Search employees"
          autocomplete="off"
          @update:model-value="search"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="pickActive(close)"
        >
          <template #prefix><LucideSearch class="size-3.5 text-ink-gray-5" /></template>
        </TextInput>

        <div class="thin-scrollbar max-h-80 overflow-y-auto" role="listbox" aria-label="Employees">
          <button
            v-for="(option, index) in options"
            :key="option.key"
            type="button"
            role="option"
            class="flex w-full items-center gap-2.5 rounded-4 px-2 py-1.5 text-left"
            :class="[
              option.disabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-surface-gray-2',
              index === active && !option.disabled && 'bg-surface-gray-2',
            ]"
            :aria-selected="option.employee === modelValue"
            :disabled="option.disabled"
            :title="option.disabled ? 'No user account: no tasks can be assigned to them' : undefined"
            @mousemove="active = index"
            @click="pick(option, close)"
          >
            <Avatar size="sm" :image="option.image" :label="option.label" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm text-ink-gray-8">{{ option.label }}</span>
              <span v-if="option.description" class="block truncate text-xs text-ink-gray-5">
                {{ option.description }}
              </span>
            </span>
            <LucideCheck
              v-if="(option.employee || null) === (modelValue || null)"
              class="size-3.5 shrink-0 text-ink-gray-7"
            />
          </button>

          <p v-if="loading && !employees.length" class="px-2 py-3 text-sm text-ink-gray-5">Loading…</p>
          <p v-else-if="query && !employees.length" class="px-2 py-3 text-sm text-ink-gray-5">
            No employees match “{{ query }}”
          </p>
        </div>
      </div>
    </template>
  </Popover>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { Avatar, Popover, TextInput, toast } from 'frappe-ui'
import api from '@/data/api'
import { session, user } from '@/data/session'

/**
 * Picks whose work the Work page shows: you, or an active employee. Tasks are
 * assigned to users, so an employee without a user account is listed but can't be
 * picked. `v-model` is the Employee name; null means you.
 */
const props = defineProps({
  modelValue: { type: String, default: null },
  // the picked employee's details, for the trigger, when the page already has them
  selected: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue', 'pick'])

const query = ref('')
const employees = ref([])
const loading = ref(false)
const active = ref(0)
const searchInput = ref(null)
let timer = null
let request = 0

const me = computed(() => session.boot.data?.employee || null)

const label = computed(() => {
  if (!props.modelValue) return user.value?.full_name || 'Me'
  return props.selected?.employee_name || props.modelValue
})
const triggerImage = computed(() =>
  props.modelValue ? props.selected?.image : user.value?.user_image || me.value?.image,
)

const options = computed(() => {
  const mine = {
    key: '__me',
    employee: null,
    label: 'Me',
    description: user.value?.full_name || '',
    image: user.value?.user_image || me.value?.image,
    user: user.value?.name,
  }
  const others = employees.value
    // you are already "Me"
    .filter((e) => e.user_id !== user.value?.name)
    .map((e) => ({
      key: e.name,
      employee: e.name,
      label: e.employee_name || e.name,
      description: [e.designation, e.department].filter(Boolean).join(' · ') || e.name,
      image: e.image,
      user: e.user_id,
      disabled: !e.user_id,
    }))
  return query.value ? others : [mine, ...others]
})

async function load() {
  const current = ++request
  loading.value = true
  try {
    const rows = (await api.getEmployees(query.value.trim())) || []
    if (current === request) employees.value = rows
  } catch (e) {
    if (current === request) employees.value = []
    toast.error(e?.messages?.join(', ') || e?.message || 'Could not load employees')
  } finally {
    if (current === request) loading.value = false
  }
}

function search() {
  active.value = 0
  clearTimeout(timer)
  timer = setTimeout(load, 200)
}

async function onOpen() {
  query.value = ''
  active.value = 0
  load()
  await nextTick()
  searchInput.value?.el?.focus?.() || searchInput.value?.$el?.querySelector?.('input')?.focus()
}

function move(delta) {
  const list = options.value
  if (!list.length) return
  let next = active.value
  for (let i = 0; i < list.length; i++) {
    next = (next + delta + list.length) % list.length
    if (!list[next].disabled) break
  }
  active.value = next
}

function pickActive(close) {
  const option = options.value[active.value]
  if (option) pick(option, close)
}

function pick(option, close) {
  if (option.disabled) return
  close()
  emit('update:modelValue', option.employee)
  emit(
    'pick',
    option.employee
      ? { name: option.employee, employee_name: option.label, image: option.image, user_id: option.user }
      : null,
  )
}
</script>
