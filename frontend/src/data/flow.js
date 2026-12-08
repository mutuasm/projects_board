import { reactive } from 'vue'
import { call } from 'frappe-ui'
import { realtimeSocket } from '@/data/realtime'
import { session } from '@/data/session'

/**
 * Flow, Frappe's AI assistant, asked from Home and the command palette, with the answer
 * shown in place - the way Frappe CRM does it. The chat is Flow's own: a session started
 * by project_board.flow.ask_flow, followed over Flow's event stream, and handed to Flow's
 * panel ("Open in Flow") for anything the card can't draw.
 */

const SUBSCRIBE_TIMEOUT = 15_000
const POLL_INTERVAL = 4_000
const CONTEXT_PREFIX = /^Context: I am looking at [^\n]*\n\n/

// ---------------------------------------------------------------------------
// the launcher: Frappe adds Flow's panel to app pages for users who may use it
// ---------------------------------------------------------------------------

/** Frappe adds the launcher's script only for users who may use Flow, on versions that have it. */
export function hasFlowLauncher() {
  return Boolean(document.querySelector('script[src*="/flow_launcher.bundle."]'))
}

/** The launcher script defers, so `window.flow` may arrive a moment after the app mounts. */
function flowPanel() {
  return window.flow || null
}

export function toggleFlowPanel() {
  flowPanel()?.toggle?.()
}

export function flowSessionUrl(name) {
  return `/flow/s/${encodeURIComponent(name)}`
}

/** Opens a chat in the page's Flow panel; without the panel, on Flow's own page. */
export function openFlowSession(name) {
  try {
    flowPanel().open({ session: name })
    return true
  } catch {
    window.location.assign(flowSessionUrl(name))
    return false
  }
}

/** Whether this user can ask Flow here: decided on the server and sent with the boot. */
export function canAskFlow() {
  return Boolean(session.boot.data?.can_ask_flow)
}

// ---------------------------------------------------------------------------
// the one open chat, shared by Home and the command palette
// ---------------------------------------------------------------------------

const EMPTY_CHAT = {
  session: null,
  earlier: [],
  question: '',
  answer: '',
  status: 'idle', // idle | loading | working | answered | needs_you | error
  label: '',
  error: '',
  seconds: 0,
  startedAt: 0,
  replies: [],
  multiSelect: false,
  rating: null,
  approval: null, // { seq, calls, answers } while a run waits on the user
  context: null,
  useContext: true,
}

export const askFlow = reactive({ open: false, ...structuredClone(EMPTY_CHAT) })

const stream = { socket: null, session: null, cursor: 0, partial: '', echo: null, poll: null }

/** The record the page shows, for Flow to read first: the open task, else the project. */
export function recordContext(route, { projectTitle = '', taskSubject = '' } = {}) {
  if (route?.query?.task) {
    return { doctype: 'Task', name: route.query.task, title: taskSubject || '' }
  }
  if (route?.params?.project) {
    const name = route.params.project
    return { doctype: 'Project', name, title: projectTitle && projectTitle !== name ? projectTitle : '' }
  }
  return null
}

export function messageWithContext(question, context) {
  if (!context) return question
  const title = context.title ? ` (${context.title})` : ''
  return `Context: I am looking at ${context.doctype} ${context.name}${title}.\n\n${question}`
}

export const showAskFlow = () => (askFlow.open = true)
export const hideAskFlow = () => (askFlow.open = false)

/** Clears the open chat, for a new question. */
export function newChat() {
  unfollow()
  Object.assign(askFlow, structuredClone(EMPTY_CHAT))
}

/** Opens one of the user's earlier chats, from Flow's log. */
export async function openChat(name) {
  if (name === askFlow.session) return
  newChat()
  Object.assign(askFlow, { session: name, status: 'loading' })
  await follow(name)
  if (askFlow.session === name && askFlow.status === 'loading') askFlow.status = 'idle'
}

/** The user's Flow chats, newest first, as Flow's own history lists them. */
export function listChats(query = '') {
  return call('frappe.flow.api.list_sessions', { query, limit: 20 })
}

/** Starts a new chat, or continues the shown one when `followUp` is set. */
export async function ask(question, { context = null, followUp = false } = {}) {
  const text = question.trim()
  if (!text || askFlow.status === 'working') return
  if (!followUp) {
    newChat()
    askFlow.context = context
  }
  startTurn(text)
  const message = messageWithContext(text, askFlow.useContext ? askFlow.context : null)
  try {
    if (followUp && askFlow.session) {
      await call('frappe.flow.api.run', { session: askFlow.session, message })
    } else {
      const { session: name } = await call('project_board.flow.ask_flow', { message })
      askFlow.session = name
      await follow(name)
    }
  } catch (error) {
    fail(error?.messages?.[0] || error?.message || 'Could not reach Flow')
  }
}

export function retry() {
  const question = askFlow.question
  // the failed turn is not kept among the earlier ones
  Object.assign(askFlow, { status: 'idle', answer: '' })
  return ask(question, { followUp: Boolean(askFlow.session) })
}

/**
 * Answers one call of the waiting batch with "Approve", "Deny" or what to change, as
 * Flow's panel does. A deny stops the run, so it denies the calls still undecided. The
 * batch goes to Flow once every call has an answer.
 */
export async function answerApproval(callId, answer) {
  const approval = askFlow.approval
  if (!approval) return
  approval.answers[callId] = answer
  if (answer === 'Deny') {
    for (const item of approval.calls) if (!(item.id in approval.answers)) approval.answers[item.id] = 'Deny'
  }
  if (approval.calls.some((item) => !(item.id in approval.answers))) return
  await sendApproval(approval)
}

export function approveAll() {
  const approval = askFlow.approval
  if (!approval) return
  for (const item of approval.calls) if (!(item.id in approval.answers)) approval.answers[item.id] = 'Approve'
  return sendApproval(approval)
}

async function sendApproval(approval) {
  Object.assign(askFlow, { status: 'working', label: 'Working' })
  try {
    await call('frappe.flow.api.resume', {
      session: askFlow.session,
      answers: { ...approval.answers },
      approval_seq: approval.seq,
    })
  } catch (error) {
    // the batch reopens, as Flow's panel does after a failed resume
    approval.answers = {}
    Object.assign(askFlow, { status: 'needs_you', label: '' })
    throw error
  }
}

/** Rates the chat's latest run as Flow's own thumbs do; "None" clears the rating. */
export async function rate(rating, comment = '') {
  const { runs = [] } = await call('frappe.flow.api.session', { session: askFlow.session })
  const run = runs.at(-1)
  if (!run) return
  const result = await call('frappe.flow.api.submit_feedback', { run_name: run.name, rating, comment })
  askFlow.rating = result.rating || null
  return result
}

export async function stop() {
  if (askFlow.status !== 'working' || !askFlow.session) return
  await call('frappe.flow.api.abort', { session: askFlow.session }).catch(() => {})
}

/** Hands the chat to Flow's panel, where approvals and tool screens are drawn. */
export function openInFlow() {
  if (!askFlow.session) return false
  openFlowSession(askFlow.session)
  return true
}

function startTurn(question) {
  keepEarlierTurn(askFlow)
  Object.assign(askFlow, {
    question,
    answer: '',
    status: 'working',
    label: 'Working',
    error: '',
    seconds: 0,
    replies: [],
    rating: null,
  })
  stream.partial = ''
  stream.echo = question
}

function fail(message) {
  Object.assign(askFlow, { status: 'error', error: message, label: '' })
}

// ---------------------------------------------------------------------------
// following a chat: Flow's socket events, or its log on a timer
// ---------------------------------------------------------------------------

function ensureSocket() {
  if (stream.socket) return stream.socket
  const socket = realtimeSocket()
  stream.socket = socket
  socket.on('flow:event', (event) => {
    if (event?.session_id === stream.session) onLiveEvent(event)
  })
  socket.on('flow:resync', (notice) => {
    if (notice?.session === stream.session) fetchEntries()
  })
  socket.on('connect', () => stream.session && follow(stream.session))
  return socket
}

async function follow(name) {
  stream.session = name
  const subscribed = await subscribe(name)
  if (stream.session !== name) return
  await fetchEntries()
  if (!subscribed) startPolling()
}

function unfollow() {
  if (stream.session && stream.socket?.connected) stream.socket.emit('flow:unsubscribe', stream.session)
  clearInterval(stream.poll)
  Object.assign(stream, { session: null, cursor: 0, echo: null, poll: null })
}

function subscribe(name) {
  const socket = ensureSocket()
  if (!socket.connected) return Promise.resolve(false)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), SUBSCRIBE_TIMEOUT)
    socket.emit('flow:subscribe', name, (ack) => {
      clearTimeout(timer)
      resolve(ack?.subscribed === true)
    })
  })
}

// Without realtime (a dev port, a refused subscribe) the log is read on a timer.
function startPolling() {
  clearInterval(stream.poll)
  stream.poll = setInterval(() => {
    if (askFlow.status === 'working') fetchEntries()
  }, POLL_INTERVAL)
}

async function fetchEntries() {
  const name = stream.session
  if (!name) return
  const data = await call('frappe.flow.api.entries', {
    session: name,
    since: stream.cursor,
    // a chat opened from history reads only its current branch
    path: stream.cursor ? 'all' : 'active',
  }).catch(() => null)
  if (!data || stream.session !== name) return
  for (const row of data.entries || []) applyDurable(row)
}

function onLiveEvent(event) {
  if (typeof event.seq !== 'number') return foldFlowEvent(askFlow, stream, event)
  if (event.seq <= stream.cursor) return
  if (event.seq > stream.cursor + 1) return fetchEntries()
  applyDurable(event)
}

function applyDurable(row) {
  if (typeof row.seq !== 'number' || row.seq <= stream.cursor) return
  stream.cursor = row.seq
  foldFlowEvent(askFlow, stream, row)
}

// ---------------------------------------------------------------------------
// folding Flow's events into the card (pure: state in, state out)
// ---------------------------------------------------------------------------

/** The question as the user typed it, without the record context added to it. */
export function questionText(content) {
  const text = Array.isArray(content)
    ? content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
    : String(content || '')
  return text.replace(CONTEXT_PREFIX, '').trim()
}

/**
 * Folds one Flow event into the shown chat: the latest turn's question, answer, live
 * line and status, and the answered turns before it. `turn` holds what the stream
 * tracks between events: the streaming text and the question sent but not yet logged.
 */
export function foldFlowEvent(state, turn, event) {
  switch (event.type) {
    case 'run_started':
      // a new run takes the batch it was resumed with
      Object.assign(state, {
        status: 'working',
        label: 'Working',
        error: '',
        startedAt: event.ts || 0,
        approval: null,
      })
      break
    case 'user_message':
      startLoggedTurn(state, turn, questionText(event.content))
      break
    case 'replies_suggested':
      state.replies = event.replies || []
      state.multiSelect = Boolean(event.multi_select)
      break
    case 'text_delta':
      turn.partial += event.text || ''
      state.answer = turn.partial
      state.label = ''
      break
    case 'assistant_message':
      commitAssistantText(state, turn, event)
      break
    case 'tool_call_started':
    case 'tool_call_display_ready':
      state.label = toolLabel(event)
      break
    case 'approval_required':
      Object.assign(state, {
        status: 'needs_you',
        label: '',
        approval: { seq: event.seq, calls: event.calls || [], answers: {} },
      })
      break
    case 'tool_result':
      dropAnsweredCall(state, event.tool_call_id)
      break
    case 'run_error':
      Object.assign(state, { status: 'error', error: event.message, label: '' })
      break
    case 'run_ended':
      endRun(state, event)
      break
  }
}

/** Moves the shown turn into the earlier ones; a turn without an answer is dropped. */
export function keepEarlierTurn(state) {
  if (state.question && state.answer) state.earlier.push({ question: state.question, answer: state.answer })
}

// The log's copy of a message sent from here only confirms it; any other starts a turn.
function startLoggedTurn(state, turn, question) {
  if (turn.echo) {
    turn.echo = null
  } else {
    keepEarlierTurn(state)
    state.question = question
  }
  Object.assign(state, { answer: '', replies: [], rating: null })
  turn.partial = ''
}

// Only the latest message shows: narration between tool calls gives way to the answer.
function commitAssistantText(state, turn, event) {
  const text = (event.content || [])
    .filter((block) => block.type === 'text' && block.text)
    .map((block) => block.text)
    .join('\n\n')
  turn.partial = ''
  if (!text) return
  state.answer = text
  state.label = ''
}

// A call answered elsewhere (Flow's panel, a cancel) leaves the batch.
function dropAnsweredCall(state, callId) {
  if (!state.approval) return
  const calls = state.approval.calls.filter((item) => item.id !== callId)
  state.approval = calls.length ? { ...state.approval, calls } : null
}

function endRun(state, { reason, ts }) {
  state.label = ''
  if (reason !== 'paused') state.approval = null
  if (ts && state.startedAt) state.seconds = Math.max(1, Math.round(ts - state.startedAt))
  if (reason === 'paused') state.status = 'needs_you'
  else if (state.status !== 'error') state.status = 'answered'
}

/** What a tool call is doing, from its display template or its name. */
export function toolLabel(event) {
  const display = (event.display || []).map((segment) => segment.text).join('')
  if (display.trim()) return display.trim()
  const name = String(event.name || '').replace(/_/g, ' ')
  return name ? name[0].toUpperCase() + name.slice(1) : 'Working'
}

// ---------------------------------------------------------------------------
// what a call waiting for approval will change, as label/value rows
// ---------------------------------------------------------------------------

const CODE_TOOLS = new Set(['execute'])

export function summarizeCall(item) {
  const args = item.args || item.arguments || {}
  const title = String(item.prompt || '').split('\n')[0] || toolLabel(item)
  if (CODE_TOOLS.has(item.name)) return { title, code: true, description: args.description || '', rows: [] }
  return { title, code: false, description: '', rows: rowsFor(item.name, args) }
}

function rowsFor(name, args) {
  if (name === 'create') return createRows(args.records || [])
  if (name === 'update') return [recordsRow(args.names), ...fieldRows(args.values || {})]
  if (name === 'delete') return [recordsRow(args.names)]
  return fieldRows(args)
}

function createRows(records) {
  if (records.length === 1) return fieldRows(records[0])
  return records.map((record, index) => ({
    label: `#${index + 1}`,
    value: Object.entries(record)
      .map(([field, value]) => `${fieldLabel(field)}: ${plainValue(value)}`)
      .join(' · '),
  }))
}

const recordsRow = (names = []) => ({ label: 'Records', value: names.join(', ') })
const fieldRows = (values) =>
  Object.entries(values).map(([field, value]) => ({ label: fieldLabel(field), value: plainValue(value) }))

export function fieldLabel(field) {
  const words = String(field).replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A value as text: rich text loses its tags, nested values read as JSON. */
export function plainValue(value) {
  if (value == null || value === '') return '—'
  if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) return value.join(', ')
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------------------
// answers: task and project names become links
// ---------------------------------------------------------------------------

const RECORD_NAME = /(?<![[\w/-])`?((TASK-\d{4}-\d+)|(PROJ-\d+))`?(?![\w\]])/g

/** Turns bare task and project names in Flow's markdown into links to their pages here. */
export function linkRecordNames(markdown = '') {
  return markdown.replace(RECORD_NAME, (_, name, task) =>
    task
      ? `[${name}](/project-board/home?task=${encodeURIComponent(name)})`
      : `[${name}](/project-board/projects/${encodeURIComponent(name)}/board)`,
  )
}

/** A left click with no key held, which the page may handle as its own navigation. */
export function isPlainClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}
