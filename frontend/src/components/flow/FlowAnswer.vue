<template>
  <!-- the markdown goes through DOMPurify before it reaches v-html -->
  <div class="flow-answer text-base leading-relaxed text-ink-gray-8" @click="onClick" v-html="html" />
</template>

<script setup>
import { computed } from 'vue'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import router from '@/router'
import { isPlainClick, linkRecordNames } from '@/data/flow'

const props = defineProps({ text: { type: String, required: true } })
const emit = defineEmits(['navigate'])

const html = computed(() =>
  DOMPurify.sanitize(marked.parse(linkRecordNames(props.text), { gfm: true, async: false })),
)

// A link into the board opens in place; any other opens in a new tab. A click with
// Cmd, Ctrl or Shift is the browser's: a new tab or window.
function onClick(event) {
  const link = event.target.closest('a[href]')
  if (!link || !isPlainClick(event)) return
  event.preventDefault()
  const href = link.getAttribute('href')
  if (href.startsWith('/project-board/')) {
    const target = new URL(href, window.location.origin)
    const task = target.searchParams.get('task')
    const current = router.currentRoute.value
    // a task opens in the panel over whatever page is showing
    if (task) router.push({ ...current, query: { ...current.query, task } })
    else router.push(target.pathname.slice('/project-board'.length))
    emit('navigate')
  } else {
    window.open(href, '_blank', 'noopener')
  }
}
</script>

<style>
.flow-answer > * + * {
  margin-top: 0.5rem;
}
.flow-answer ul {
  list-style: disc;
  padding-inline-start: 1.25rem;
}
.flow-answer ol {
  list-style: decimal;
  padding-inline-start: 1.25rem;
}
.flow-answer a {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.flow-answer table {
  font-size: 0.875rem;
}
.flow-answer th,
.flow-answer td {
  padding: 0.25rem 0.75rem 0.25rem 0;
  text-align: start;
  vertical-align: top;
}
.flow-answer code {
  font-size: 0.85em;
}
.flow-answer pre {
  overflow-x: auto;
}
</style>
