/**
 * TaskFlow – To-Do List Application
 * Vanilla JS (ES6+) | State-driven | localStorage-persisted
 * ──────────────────────────────────────────────────────────
 * Architecture
 *   ┌─ State Management  (state, setState)
 *   ├─ Local Storage     (loadState, saveState)
 *   ├─ Rendering         (render*, buildTaskElement)
 *   └─ Event Handling    (initEventListeners, delegation)
 */

'use strict';

// ── Constants ───────────────────────────────────────────────
const STORAGE_KEY = 'taskflow_tasks';
const THEME_KEY   = 'taskflow_theme';

// ── Initial Application State ───────────────────────────────
let state = {
  tasks:        [],   // Array<Task>
  filter:       'all',// 'all' | 'active' | 'completed'
  searchQuery:  '',
  nextId:       1,
};

/**
 * @typedef {Object} Task
 * @property {number}  id
 * @property {string}  title
 * @property {boolean} completed
 * @property {'high'|'normal'|'low'} priority
 * @property {string|null} dueDate   – ISO date string or null
 * @property {number}  createdAt  – timestamp
 */

// ── DOM References ──────────────────────────────────────────
const dom = {
  form:           () => document.getElementById('task-form'),
  taskInput:      () => document.getElementById('task-input'),
  prioritySelect: () => document.getElementById('task-priority'),
  dueInput:       () => document.getElementById('task-due'),
  inputError:     () => document.getElementById('input-error'),
  taskList:       () => document.getElementById('task-list'),
  emptyState:     () => document.getElementById('empty-state'),
  filterBtns:     () => document.querySelectorAll('.btn-filter'),
  clearCompleted: () => document.getElementById('btn-clear-completed'),
  darkModeBtn:    () => document.getElementById('btn-dark-mode'),
  searchInput:    () => document.getElementById('search-input'),
  statTotal:      () => document.getElementById('stat-total'),
  statActive:     () => document.getElementById('stat-active'),
  statCompleted:  () => document.getElementById('stat-completed'),
  footerYear:     () => document.getElementById('footer-year'),
};

// ═══════════════════════════════════════════════════════════
// LOCAL STORAGE OPERATIONS
// ═══════════════════════════════════════════════════════════

/** Persist tasks array and nextId to localStorage */
const saveState = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      tasks:  state.tasks,
      nextId: state.nextId,
    }));
  } catch (e) {
    console.warn('TaskFlow: Could not save to localStorage.', e);
  }
};

/** Load persisted tasks from localStorage on startup */
const loadState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state.tasks  = Array.isArray(saved.tasks) ? saved.tasks : [];
      state.nextId = typeof saved.nextId === 'number' ? saved.nextId : state.tasks.length + 1;
    }
  } catch (e) {
    console.warn('TaskFlow: Could not load from localStorage.', e);
    state.tasks  = [];
    state.nextId = 1;
  }
};

// ═══════════════════════════════════════════════════════════
// STATE MANAGEMENT
// ═══════════════════════════════════════════════════════════

/**
 * Immutable-style state updater. Merges partial updates,
 * saves to storage if tasks changed, then re-renders.
 * @param {Partial<typeof state>} updates
 */
const setState = (updates) => {
  const tasksChanged = 'tasks' in updates || 'nextId' in updates;
  state = { ...state, ...updates };
  if (tasksChanged) saveState();
  render();
};

// ── Task Operations ─────────────────────────────────────────

/** @param {string} title @param {'high'|'normal'|'low'} priority @param {string|null} dueDate */
const addTask = (title, priority, dueDate) => {
  const newTask = {
    id:        state.nextId,
    title:     title.trim(),
    completed: false,
    priority,
    dueDate:   dueDate || null,
    createdAt: Date.now(),
  };
  setState({
    tasks:  [...state.tasks, newTask],
    nextId: state.nextId + 1,
  });
};

/** @param {number} id */
const toggleTask = (id) => {
  setState({
    tasks: state.tasks.map(t =>
      t.id === id ? { ...t, completed: !t.completed } : t
    ),
  });
};

/** @param {number} id @param {string} newTitle */
const updateTask = (id, newTitle) => {
  if (!newTitle.trim()) return;
  setState({
    tasks: state.tasks.map(t =>
      t.id === id ? { ...t, title: newTitle.trim() } : t
    ),
  });
};

/** @param {number} id */
const deleteTask = (id) => {
  setState({ tasks: state.tasks.filter(t => t.id !== id) });
};

/** Remove all completed tasks */
const clearCompleted = () => {
  setState({ tasks: state.tasks.filter(t => !t.completed) });
};

// ── Derived / Filtered Data ──────────────────────────────────

/** Returns tasks filtered by state.filter AND state.searchQuery */
const getFilteredTasks = () => {
  const q = state.searchQuery.toLowerCase().trim();

  return state.tasks.filter(task => {
    const matchesFilter =
      state.filter === 'all'       ? true :
      state.filter === 'active'    ? !task.completed :
      state.filter === 'completed' ? task.completed : true;

    const matchesSearch = q
      ? task.title.toLowerCase().includes(q)
      : true;

    return matchesFilter && matchesSearch;
  });
};

// ═══════════════════════════════════════════════════════════
// RENDERING
// ═══════════════════════════════════════════════════════════

/**
 * Master render – called after every state change.
 * Updates stats, filter buttons, and task list.
 */
const render = () => {
  renderStats();
  renderFilterButtons();
  renderTaskList();
};

/** Update statistics counters */
const renderStats = () => {
  const total     = state.tasks.length;
  const completed = state.tasks.filter(t => t.completed).length;
  const active    = total - completed;

  dom.statTotal().textContent     = total;
  dom.statActive().textContent    = active;
  dom.statCompleted().textContent = completed;
};

/** Sync aria-pressed + active class on filter buttons */
const renderFilterButtons = () => {
  dom.filterBtns().forEach(btn => {
    const isActive = btn.dataset.filter === state.filter;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
};

/** Re-render the task list from current filtered state */
const renderTaskList = () => {
  const list     = dom.taskList();
  const empty    = dom.emptyState();
  const filtered = getFilteredTasks();

  // Clear existing items
  list.innerHTML = '';

  if (filtered.length === 0) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  // Build and append each task element
  const fragment = document.createDocumentFragment();
  filtered.forEach(task => fragment.appendChild(buildTaskElement(task)));
  list.appendChild(fragment);
};

/**
 * Build a single task <li> element from a Task object.
 * @param {Task} task
 * @returns {HTMLLIElement}
 */
const buildTaskElement = (task) => {
  const li = document.createElement('li');
  li.className = `task-item${task.completed ? ' completed' : ''}`;
  li.dataset.id       = task.id;
  li.dataset.priority = task.priority;
  li.setAttribute('role', 'listitem');

  // ── Checkbox ──────────────────────────────────────────────
  const checkbox = document.createElement('input');
  checkbox.type       = 'checkbox';
  checkbox.className  = 'task-checkbox';
  checkbox.checked    = task.completed;
  checkbox.id         = `task-check-${task.id}`;
  checkbox.setAttribute('aria-label', `Mark "${task.title}" as ${task.completed ? 'active' : 'completed'}`);
  checkbox.dataset.action = 'toggle';

  // ── Body ───────────────────────────────────────────────────
  const body = document.createElement('div');
  body.className = 'task-body';

  const titleEl = document.createElement('span');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  // Priority badge
  const badge = document.createElement('span');
  badge.className = `priority-badge ${task.priority}`;
  badge.textContent = task.priority;
  badge.setAttribute('aria-label', `Priority: ${task.priority}`);

  meta.appendChild(badge);

  // Due date
  if (task.dueDate) {
    const dateEl  = document.createElement('span');
    const today   = new Date().toISOString().split('T')[0];
    const overdue = !task.completed && task.dueDate < today;
    dateEl.className = `task-date${overdue ? ' overdue' : ''}`;
    dateEl.textContent = `📅 ${formatDate(task.dueDate)}${overdue ? ' (overdue)' : ''}`;
    dateEl.setAttribute('aria-label', `Due: ${formatDate(task.dueDate)}${overdue ? ', overdue' : ''}`);
    meta.appendChild(dateEl);
  }

  body.appendChild(titleEl);
  body.appendChild(meta);

  // ── Actions ────────────────────────────────────────────────
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.className  = 'btn-task btn-task-edit';
  editBtn.dataset.action = 'edit';
  editBtn.setAttribute('aria-label', `Edit task: ${task.title}`);
  editBtn.textContent = '✏️';

  const deleteBtn = document.createElement('button');
  deleteBtn.className  = 'btn-task btn-task-delete';
  deleteBtn.dataset.action = 'delete';
  deleteBtn.setAttribute('aria-label', `Delete task: ${task.title}`);
  deleteBtn.textContent = '🗑️';

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  li.appendChild(checkbox);
  li.appendChild(body);
  li.appendChild(actions);

  return li;
};

/**
 * Switch a task item into inline-edit mode.
 * Replaces the title span with an input field + save/cancel buttons.
 * @param {HTMLLIElement} li
 * @param {Task} task
 */
const activateEditMode = (li, task) => {
  const body     = li.querySelector('.task-body');
  const titleEl  = li.querySelector('.task-title');
  const actions  = li.querySelector('.task-actions');

  // Replace title with input
  const editInput = document.createElement('input');
  editInput.type       = 'text';
  editInput.className  = 'task-edit-input';
  editInput.value      = task.title;
  editInput.maxLength  = 200;
  editInput.setAttribute('aria-label', 'Edit task title');
  body.replaceChild(editInput, titleEl);

  // Replace actions with save/cancel
  const saveBtn = document.createElement('button');
  saveBtn.className  = 'btn-task btn-task-save';
  saveBtn.dataset.action = 'save';
  saveBtn.setAttribute('aria-label', 'Save changes');
  saveBtn.textContent = '💾';

  const cancelBtn = document.createElement('button');
  cancelBtn.className  = 'btn-task';
  cancelBtn.dataset.action = 'cancel';
  cancelBtn.setAttribute('aria-label', 'Cancel edit');
  cancelBtn.textContent = '✖️';

  actions.innerHTML = '';
  actions.appendChild(saveBtn);
  actions.appendChild(cancelBtn);

  editInput.focus();
  editInput.select();

  // Save on Enter, cancel on Escape
  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter')  saveEdit(li, task.id, editInput.value);
    if (e.key === 'Escape') render(); // discard → re-render original
  });
};

/** Commit an inline edit */
const saveEdit = (li, taskId, newTitle) => {
  if (newTitle.trim()) {
    updateTask(taskId, newTitle);
  } else {
    render(); // discard empty edits
  }
};

// ── Helpers ─────────────────────────────────────────────────

/** Format ISO date string to locale-friendly display */
const formatDate = (iso) => {
  const [y, m, d] = iso.split('-');
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
};

/** Show or hide the input validation error */
const setInputError = (msg) => {
  const el = dom.inputError();
  if (msg) {
    el.textContent = msg;
    el.hidden = false;
    dom.taskInput().setAttribute('aria-invalid', 'true');
  } else {
    el.hidden = true;
    dom.taskInput().removeAttribute('aria-invalid');
  }
};

// ═══════════════════════════════════════════════════════════
// EVENT HANDLING
// ═══════════════════════════════════════════════════════════

const initEventListeners = () => {

  // ── Form submit (Add Task) ───────────────────────────────
  dom.form().addEventListener('submit', (e) => {
    e.preventDefault();
    const title    = dom.taskInput().value;
    const priority = dom.prioritySelect().value;
    const dueDate  = dom.dueInput().value;

    if (!title.trim()) {
      setInputError('Task title cannot be empty.');
      dom.taskInput().focus();
      return;
    }

    setInputError('');
    addTask(title, priority, dueDate);
    dom.taskInput().value = '';
    dom.dueInput().value  = '';
    dom.prioritySelect().value = 'normal';
    dom.taskInput().focus();
  });

  // ── Task list – event delegation ─────────────────────────
  // Handles: toggle, edit, delete, save, cancel on any task item
  dom.taskList().addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;

    const li     = target.closest('.task-item');
    if (!li) return;

    const taskId = Number(li.dataset.id);
    const task   = state.tasks.find(t => t.id === taskId);
    if (!task) return;

    const action = target.dataset.action;

    switch (action) {
      case 'toggle': toggleTask(taskId);            break;
      case 'delete': deleteTask(taskId);            break;
      case 'edit':   activateEditMode(li, task);    break;
      case 'cancel': render();                      break;
      case 'save': {
        const input = li.querySelector('.task-edit-input');
        saveEdit(li, taskId, input ? input.value : task.title);
        break;
      }
    }
  });

  // Support Enter key on save/cancel buttons inside edit mode
  dom.taskList().addEventListener('keydown', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      target.click();
    }
  });

  // ── Filter buttons ────────────────────────────────────────
  dom.filterBtns().forEach(btn => {
    btn.addEventListener('click', () => {
      setState({ filter: btn.dataset.filter });
    });
  });

  // ── Clear completed ───────────────────────────────────────
  dom.clearCompleted().addEventListener('click', () => {
    const count = state.tasks.filter(t => t.completed).length;
    if (count === 0) return;
    if (confirm(`Remove ${count} completed task${count > 1 ? 's' : ''}?`)) {
      clearCompleted();
    }
  });

  // ── Dark mode toggle ──────────────────────────────────────
  dom.darkModeBtn().addEventListener('click', () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const theme  = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    dom.darkModeBtn().textContent = isDark ? '🌙' : '☀️';
    dom.darkModeBtn().setAttribute('aria-label', `Switch to ${isDark ? 'dark' : 'light'} mode`);
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) { /* ignore */ }
  });

  // ── Search input ──────────────────────────────────────────
  dom.searchInput().addEventListener('input', (e) => {
    setState({ searchQuery: e.target.value });
  });
};

// ── Theme Persistence ────────────────────────────────────────
const initTheme = () => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') {
      document.documentElement.dataset.theme = 'dark';
      dom.darkModeBtn().textContent = '☀️';
      dom.darkModeBtn().setAttribute('aria-label', 'Switch to light mode');
    }
  } catch (_) { /* ignore */ }
};

// ═══════════════════════════════════════════════════════════
// BOOTSTRAP
// ═══════════════════════════════════════════════════════════
const init = () => {
  // Set footer year
  const yearEl = dom.footerYear();
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // Load persisted data
  loadState();

  // Wire up events
  initEventListeners();

  // Apply saved theme
  initTheme();

  // Initial render
  render();
};

// Run on DOMContentLoaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
