import { inject, provide } from 'vue'
import { findUser } from '@/data/users'
import { dayjs } from '@/utils/format'
import { openTask } from '@/utils/taskPanel'

/**
 * What ERPNext's Project Overview island gets from the desk - translation, number and
 * date formatting, the user directory, navigation - done the board's way. The
 * components keep the island's structure so they follow its upstream changes easily.
 */

/** `{0}`-style placeholders, as Frappe's `__()` fills them. */
export function t(text, args = []) {
  return String(text).replace(/\{(\d+)\}/g, (_, index) => args[index] ?? '')
}

const number = (value, decimals = 0) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals }).format(value || 0)
const auto = (value) => number(value, value % 1 ? 1 : 0)

export const format = {
  number,
  percent: (value) => `${auto(value)}%`,
  hours: (hours) => t('{0} h', [auto(hours)]),
  money(value, currency) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currency || 'USD',
        maximumFractionDigits: 0,
      }).format(value || 0)
    } catch {
      // an unknown currency code: the number with the code after it
      return `${number(value)} ${currency || ''}`.trim()
    }
  },
  date: (date, pattern) => dayjs(date).format(pattern),
  daysLate: (days) => (days === 1 ? '1 day late' : t('{0} days late', [days])),
  daysEarly: (days) => (days === 1 ? '1 day early' : t('{0} days early', [days])),
}

export const OPEN_TASK_STATUS = ['not in', ['Completed', 'Cancelled', 'Template']]

/** A desk list with filters, as ERPNext's overview opens one; values that aren't text go as JSON. */
export function deskListUrl(doctype, filters = {}) {
  const params = new URLSearchParams()
  for (const [field, value] of Object.entries(filters)) {
    params.set(field, typeof value === 'string' ? value : JSON.stringify(value))
  }
  const slug = doctype.toLowerCase().replace(/ /g, '-')
  const query = params.toString()
  return `/desk/${slug}${query ? `?${query}` : ''}`
}

const ACTIONS = Symbol('overview-actions')

/** Where the overview's rows and cards lead: tasks open in the board's panel, lists in the desk. */
export function createActions(project, { newTask }) {
  const openList = (doctype, filters) => window.open(deskListUrl(doctype, filters), '_blank', 'noopener')
  return {
    openList,
    openTaskList: (filters = {}) =>
      openList('Task', { project: project(), status: OPEN_TASK_STATUS, ...filters }),
    openTask: (name) => openTask(name),
    taskLink: (name) => `/desk/task/${encodeURIComponent(name)}`,
    openCosting: () =>
      window.open(`/desk/project/${encodeURIComponent(project())}`, '_blank', 'noopener'),
    newTask,
  }
}

export const provideActions = (actions) => provide(ACTIONS, actions)
export const useActions = () => inject(ACTIONS)

/** A user's name and picture, from the board's user directory. */
export function person(user) {
  const found = findUser(user)
  return { user, fullname: found?.full_name || user, image: found?.user_image || undefined }
}

// ERPNext's colours for task states and delivery outcomes
export const STATUS_COLORS = {
  Open: 'var(--surface-blue-7)',
  Working: 'var(--surface-blue-5)',
  'Pending Review': 'var(--surface-violet-7)',
  Overdue: 'var(--surface-red-6)',
  Completed: 'var(--surface-green-7)',
  Cancelled: 'var(--surface-gray-5)',
}
export const OTHER_STATUS = 'var(--surface-gray-4)'

export const OUTCOME_COLORS = {
  'On Time': 'var(--surface-green-7)',
  Late: 'var(--surface-red-6)',
  'No Due Date': 'var(--surface-gray-4)',
  'Still Open': 'var(--surface-blue-7)',
  Cancelled: 'var(--surface-gray-6)',
}

const AVATAR_THEMES = ['blue', 'green', 'amber', 'red', 'violet', 'gray']

export function avatarTheme(label = '') {
  let hash = 0
  for (const char of label) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return AVATAR_THEMES[Math.abs(hash) % AVATAR_THEMES.length]
}
