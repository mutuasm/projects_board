<template>
  <div v-if="hasChat" class="pb-panel overflow-hidden">
    <FlowChatCard surface="home" @new-chat="focusBox" />
  </div>
  <form
    v-else
    aria-label="Ask Flow"
    class="pb-panel flex flex-col gap-2.5 p-3"
    @submit.prevent="send(message)"
  >
    <label for="ask-flow" class="sr-only">Ask Flow</label>
    <textarea
      id="ask-flow"
      ref="boxRef"
      v-model="message"
      rows="3"
      class="w-full resize-none border-0 bg-transparent p-1 text-base text-ink-gray-8 placeholder:text-ink-gray-4 focus:ring-0"
      :placeholder="placeholder"
      @keydown.enter="sendOnEnter"
    />
    <div class="flex items-end gap-2.5">
      <div class="flex min-w-0 flex-1 flex-wrap gap-2">
        <Button v-for="chip in chips" :key="chip" @click="send(chip)">
          <template #prefix><LucideSparkles class="size-3.5 text-ink-gray-5" /></template>
          {{ chip }}
        </Button>
      </div>
      <ChatHistory />
      <Button type="submit" variant="solid" aria-label="Send to Flow" :disabled="!message.trim()">
        <template #icon><LucideArrowUp class="size-4" /></template>
      </Button>
    </div>
  </form>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { Button } from 'frappe-ui'
import ChatHistory from './ChatHistory.vue'
import FlowChatCard from './FlowChatCard.vue'
import { ask, askFlow } from '@/data/flow'

const props = defineProps({
  // team questions for people who run projects; personal ones for everyone else
  team: { type: Boolean, default: false },
  overdue: { type: Number, default: 0 },
})

const message = ref('')
const boxRef = ref(null)

// The chat open here is the one the command palette shows too.
const hasChat = computed(() => Boolean(askFlow.session || askFlow.question))

const placeholder = computed(() =>
  props.team
    ? 'What do you want to get done? For example: which projects are behind schedule'
    : 'What do you want to get done? For example: what should I work on first today',
)

const chips = computed(() => {
  if (props.team)
    return [
      'Which projects are behind schedule?',
      'Who on the team has too much open work?',
      'Summarise what the team finished last week',
    ]
  const chips = ['What should I work on first?', 'What did I finish last week?']
  if (props.overdue === 1) chips.unshift('Help me plan my overdue task')
  if (props.overdue > 1) chips.unshift(`Help me plan my ${props.overdue} overdue tasks`)
  return chips
})

function sendOnEnter(event) {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  send(message.value)
}

// The box turns into the answer; ask reports its own failure in the answer card.
function send(text) {
  if (!text.trim()) return
  ask(text)
  message.value = ''
}

function focusBox() {
  nextTick(() => boxRef.value?.focus())
}
</script>
