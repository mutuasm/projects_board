<template>
  <div class="flex flex-col items-start gap-3 pt-3">
    <div class="-ms-1.5 flex items-center gap-0.5">
      <Tooltip text="Copy">
        <Button variant="ghost" size="sm" aria-label="Copy answer" @click="copyAnswer">
          <template #icon>
            <LucideCheck v-if="copied" class="size-3.5" />
            <LucideCopy v-else class="size-3.5" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip :text="askFlow.rating === 'Up' ? 'Undo rating' : 'Good response'">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Good response"
          :class="askFlow.rating === 'Up' && 'bg-surface-gray-3 text-ink-gray-9'"
          :disabled="busy"
          @click="submit(askFlow.rating === 'Up' ? 'None' : 'Up')"
        >
          <template #icon><LucideThumbsUp class="size-3.5" /></template>
        </Button>
      </Tooltip>
      <Tooltip :text="askFlow.rating === 'Down' ? 'Undo rating' : 'Bad response'">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Bad response"
          :class="askFlow.rating === 'Down' && 'bg-surface-gray-3 text-ink-gray-9'"
          :disabled="busy"
          @click="askFlow.rating === 'Down' ? submit('None') : (askingWhy = !askingWhy)"
        >
          <template #icon><LucideThumbsDown class="size-3.5" /></template>
        </Button>
      </Tooltip>
    </div>

    <!-- a thumbs-down comment becomes Flow's memory, so it is asked for, as Flow does -->
    <form
      v-if="askingWhy"
      class="flex w-full flex-col gap-2 rounded-4 border border-outline-gray-2 p-2"
      @submit.prevent="sendWhy"
    >
      <textarea
        ref="whyInput"
        v-model="why"
        rows="2"
        class="w-full resize-none rounded-4 border-0 bg-surface-gray-1 p-2 text-sm text-ink-gray-8 placeholder:text-ink-gray-4 focus:ring-0"
        placeholder="What went wrong? How should it respond instead?"
        @keydown.esc.stop="askingWhy = false"
      />
      <div class="flex justify-end gap-2">
        <Button size="sm" @click="askingWhy = false">Cancel</Button>
        <Button size="sm" variant="solid" type="submit" :loading="busy">Send feedback</Button>
      </div>
    </form>

    <div
      v-if="askFlow.replies.length"
      class="flex max-w-full flex-wrap items-center gap-1.5"
      :aria-label="askFlow.multiSelect ? 'Pick answers' : 'Suggested replies'"
    >
      <Button
        v-for="reply in askFlow.replies"
        :key="reply"
        variant="outline"
        class="min-w-0 max-w-full"
        :title="reply"
        @click="tap(reply)"
      >
        <template v-if="askFlow.multiSelect" #prefix>
          <LucideSquareCheck v-if="picked.includes(reply)" class="size-3.5" />
          <LucideSquare v-else class="size-3.5" />
        </template>
        <span class="truncate">{{ reply }}</span>
      </Button>
      <Button v-if="askFlow.multiSelect && picked.length" variant="solid" @click="sendPicked">
        Send
        <template #suffix><LucideArrowUp class="size-3.5" /></template>
      </Button>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { Button, Tooltip, toast } from 'frappe-ui'
import { askFlow, rate } from '@/data/flow'

const emit = defineEmits(['send'])

const copied = ref(false)
const busy = ref(false)
const picked = ref([])
const askingWhy = ref(false)
const why = ref('')
const whyInput = ref(null)

watch(askingWhy, async (open) => {
  if (!open) return
  await nextTick()
  whyInput.value?.focus()
})

async function copyAnswer() {
  await navigator.clipboard.writeText(askFlow.answer)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

async function sendWhy() {
  await submit('Down', why.value.trim())
  askingWhy.value = false
  why.value = ''
}

async function submit(rating, comment = '') {
  if (busy.value) return
  busy.value = true
  try {
    const result = await rate(rating, comment)
    if (result?.memory) toast.success('Saved to memory: Flow uses it in your chats.')
  } catch (error) {
    toast.error(error?.messages?.[0] || 'Could not save feedback')
  } finally {
    busy.value = false
  }
}

function tap(reply) {
  if (!askFlow.multiSelect) return emit('send', reply)
  picked.value = picked.value.includes(reply)
    ? picked.value.filter((item) => item !== reply)
    : [...picked.value, reply]
}

function sendPicked() {
  const replies = askFlow.replies.filter((reply) => picked.value.includes(reply))
  picked.value = []
  emit('send', replies.join(', '))
}
</script>
