## Project Board

A Jira-style project management portal for ERPNext Projects, built the same way
as the Frappe HR portal: a Vue 3 + frappe-ui single-page app served by the
Frappe web server at `/project-board`.

It introduces **no custom doctypes**. Every screen reads and writes the native
ERPNext records, so anything you do in the portal shows up in the desk UI and
vice versa:

| Portal concept | Native field / doctype |
| --- | --- |
| Board column | `Task.status` |
| Card priority | `Task.priority` |
| Assignee | `_assign` (ToDo-backed assignment) |
| Epic / parent | `Task.parent_task` + `Task.is_group` |
| Story points | `Task.task_weight` |
| Label | `Task.type` → `Task Type` |
| Due date / start | `Task.exp_end_date` / `Task.exp_start_date` |
| Milestone | `Task.is_milestone` |
| Blocked by | `Task Depends On` |
| Comments | `Comment` |
| Attachments | `File` |
| Time logging | `Timesheet` + `Timesheet Detail` |
| Project team | `Project.users` → `Project User` |
| Progress | `Project.percent_complete` (native % complete method) |
| Labels | `Tag` / `Tag Link` (`_user_tags`) |
| Project templates | `Project Template` + `Project Template Task` |
| Status check-ins | `Project Update` |
| Saved views | `List Filter` (per user) |
| Task history | `Version` (Frappe's audit trail) |
| Costing & billing | `Project` rollups from Timesheet, Sales Order, Purchase Invoice |
| Project overview | ERPNext's own `get_project_overview` (the Project form's Overview tab) |
| Whose work | `Employee.user_id` → the user's assignments |
| Ask Flow | Frappe Flow sessions (`Flow Session`), started in "Ask" approval mode |

### Desk integration

The app adds a **Project Board** tile to the desk's apps screen, shown to users who
can read Projects and Tasks. On install it also repoints the existing ERPNext
**Projects** workspace at `/project-board`. It also enables `track_changes` on Task (via a Property
Setter) so Frappe writes the Version records the task history reads. Both are
reapplied after `bench migrate` and undone by `bench uninstall-app`.

### Screens

- **Home** — greeting, an **Ask Flow** box (Frappe's AI assistant, answering in place),
  today's brief, team workload and upcoming milestones.
- **Work** — every task assigned to you across projects, bucketed by due date. People
  who can read Employee records can pick any active employee to see their work
  (`/project-board/work?employee=HR-EMP-00001`); `/my-work` still redirects here.
- **Projects** — portfolio of projects as cards or a table, with live task rollups.
- **Board** — drag-and-drop Kanban; dropping a card writes `Task.status`.
- **List** — grouped table with inline status / priority editing.
- **Timeline** — Gantt bars from the expected start/end dates.
- **Overview** — ERPNext's Project Overview: open/overdue/hours/unbilled cards, planned
  vs completed, tasks by status, needs attention, open tasks by assignee and
  profitability, from the same data as the Project form; plus project details,
  tasks in review and recent activity.
- **Updates** — post and read native Project Updates as a status timeline.

### Working in it

- **Epics** — `is_group` tasks are containers, not cards. They live in the board's
  epic rail (colour, done/total, progress) and head their own branch in the list
  tree; every child card carries a coloured epic chip that filters the board.
- **Tree list** — the list nests children under their parent to any depth, with
  expand/collapse per branch. Status and flat views are a click away.
- **Swimlanes** — group the board by assignee, priority, type or epic. A column's `+`
  inside a lane adds to that lane: under its epic, for its person, at its priority or type.
- **New tasks under an epic** — with an epic picked in the rail, every New task (header,
  column `+`, `c`) starts under it. Closed epics are skipped: ERPNext refuses open tasks
  under them.
- **Command palette** — `⌘K` to jump to a project, view or task; `?` lists every shortcut.
  Type a question and press **Tab** to ask Flow; on a project or task the question
  carries it as context.
- **Flow** — the sidebar's Flow row (`⌘I`) opens Frappe's Flow panel. Flow asks before it
  changes anything, and approvals can be answered in the answer card.
- **Bulk actions** — multi-select in the list to restatus, reprioritise, reassign or delete.
- **Saved views** — name a filter set; it follows you across devices.
- **Timer** — start/stop on a task, filed as a Timesheet entry on stop.
- **Labels, blockers, attachments** — all editable inline from the task panel.
- **Dark mode** — light / dark / system, remembered per browser.

### On a phone

The portal is responsive down to ~360px, not a separate mobile build:

- the sidebar becomes a slide-in drawer behind a menu button;
- the board keeps its columns, one snapped per screen, and a **long press**
  starts a drag so a normal swipe still scrolls the column;
- the List view collapses from a table into stacked cards;
- board filters collapse into a single row plus a Filters sheet;
- the task detail panel opens as a full-screen sheet;
- "New task" becomes a floating action button;
- `env(safe-area-inset-*)` is honoured for notches and home indicators.

### Requirements

Frappe v16.64 or later and ERPNext v16.62 or later (the Project Overview API and
Flow arrived in those), Python 3.14 and Node 24, as ERPNext 16 itself requires.

Ask Flow shows only once Flow is set up (a model with a key, in Flow's settings) and
for users who may start a Flow chat: the **Flow User** role or System Manager.

### Install

```bash
bench get-app project_board <repo-url>
bench --site <site> install-app project_board
```

### Development

```bash
cd apps/project_board/frontend
yarn install
yarn dev        # vite on :8081, proxying /api to the bench
```

Then open `http://<site>:8081/project-board`.

### Build

```bash
cd apps/project_board/frontend
yarn build
```

The build writes to `project_board/public/frontend` and copies the entry point to
`project_board/www/project-board.html`.

### License

MIT
