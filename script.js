/* ═══════════════════════════════════════════════════
   Taskflow — Application Logic
   Handles state management, DOM rendering, localStorage
   persistence, and user interactions.
   ═══════════════════════════════════════════════════ */

;(function () {
  'use strict';

  // ─── Constants ───────────────────────────────────
  const STORAGE_KEY = 'taskflow_tasks';

  // ─── DOM References ──────────────────────────────
  const $form          = document.getElementById('task-form');
  const $input         = document.getElementById('task-input');
  const $taskList      = document.getElementById('task-list');
  const $emptyState    = document.getElementById('empty-state');
  const $emptyText     = document.getElementById('empty-state-text');
  const $counter       = document.getElementById('task-counter');
  const $clearBtn      = document.getElementById('clear-completed-btn');
  const $filtersNav    = document.getElementById('filters');

  // ─── Application State ──────────────────────────
  /** @type {{ id: number, text: string, completed: boolean }[]} */
  let tasks = [];

  /** Current active filter: 'all' | 'pending' | 'completed' */
  let currentFilter = 'all';


  /* ═══════════════════════════════════════════════
     Persistence — localStorage helpers
     ═══════════════════════════════════════════════ */

  /**
   * Load tasks from localStorage.
   * Returns an empty array if nothing is stored or data is corrupt.
   */
  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  /** Persist the current tasks array to localStorage. */
  function saveTasks() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }


  /* ═══════════════════════════════════════════════
     Unique ID Generator
     ═══════════════════════════════════════════════ */

  /** Generate a unique numeric ID based on timestamp + random suffix. */
  function generateId() {
    return Date.now() * 1000 + Math.floor(Math.random() * 1000);
  }


  /* ═══════════════════════════════════════════════
     Filtering
     ═══════════════════════════════════════════════ */

  /**
   * Return tasks matching the active filter.
   * @returns {{ id: number, text: string, completed: boolean }[]}
   */
  function getFilteredTasks() {
    switch (currentFilter) {
      case 'pending':   return tasks.filter(t => !t.completed);
      case 'completed': return tasks.filter(t => t.completed);
      default:          return tasks;
    }
  }


  /* ═══════════════════════════════════════════════
     DOM — Build a single task element
     ═══════════════════════════════════════════════ */

  /**
   * Create the DOM element for a task.
   * @param {{ id: number, text: string, completed: boolean }} task
   * @param {boolean} animate — whether to play the entrance animation
   * @returns {HTMLLIElement}
   */
  function createTaskElement(task, animate = false) {
    const li = document.createElement('li');
    li.className = 'task-item' +
      (task.completed ? ' task-item--completed' : '') +
      (animate ? ' task-item--entering' : '');
    li.dataset.id = task.id;

    // ── Checkbox ──
    const label = document.createElement('label');
    label.className = 'task-item__checkbox';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.setAttribute('aria-label', `Mark "${task.text}" as ${task.completed ? 'pending' : 'completed'}`);
    checkbox.addEventListener('change', () => toggleTask(task.id));

    const checkmark = document.createElement('span');
    checkmark.className = 'task-item__checkmark';
    checkmark.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="4 12 10 18 20 6"></polyline></svg>';

    label.append(checkbox, checkmark);

    // ── Text ──
    const span = document.createElement('span');
    span.className = 'task-item__text';
    span.textContent = task.text;

    // ── Delete button ──
    const delBtn = document.createElement('button');
    delBtn.className = 'task-item__delete';
    delBtn.setAttribute('aria-label', `Delete "${task.text}"`);
    delBtn.innerHTML = '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    delBtn.addEventListener('click', () => deleteTask(task.id));

    li.append(label, span, delBtn);
    return li;
  }


  /* ═══════════════════════════════════════════════
     DOM — Full render (used on init & filter change)
     ═══════════════════════════════════════════════ */

  /**
   * Rebuild the entire task list from state.
   * Called on initial load and when the filter changes.
   */
  function renderTasks() {
    const filtered = getFilteredTasks();

    // Clear existing list
    $taskList.innerHTML = '';

    // Append each task
    filtered.forEach(task => {
      $taskList.appendChild(createTaskElement(task, false));
    });

    updateMeta();
  }


  /* ═══════════════════════════════════════════════
     DOM — Incremental updates (efficient)
     ═══════════════════════════════════════════════ */

  /**
   * Append a single task element to the top of the list with animation,
   * without re-rendering the entire list.
   */
  function appendTaskToDOM(task) {
    // If the task doesn't match the current filter, skip DOM update
    if (currentFilter === 'completed' && !task.completed) return;
    if (currentFilter === 'pending' && task.completed) return;

    // Hide empty state immediately
    $emptyState.hidden = true;

    const el = createTaskElement(task, true);
    $taskList.prepend(el);
    updateMeta();
  }

  /**
   * Remove a task element from the DOM with exit animation.
   * @param {number} id
   */
  function removeTaskFromDOM(id) {
    const el = $taskList.querySelector(`[data-id="${id}"]`);
    if (!el) return;

    el.classList.add('task-item--exiting');
    el.addEventListener('animationend', () => {
      el.remove();
      updateMeta();
    }, { once: true });
  }

  /**
   * Update a task element in-place after toggling completion.
   * If the current filter hides it, animate it out instead.
   * @param {number} id
   */
  function updateTaskInDOM(id) {
    const task = tasks.find(t => t.id === id);
    const el = $taskList.querySelector(`[data-id="${id}"]`);
    if (!el || !task) return;

    // If filtered view should hide this task, animate out
    if (
      (currentFilter === 'pending' && task.completed) ||
      (currentFilter === 'completed' && !task.completed)
    ) {
      removeTaskFromDOM(id);
      return;
    }

    // Otherwise update in place
    el.classList.toggle('task-item--completed', task.completed);
    const cb = el.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = task.completed;

    updateMeta();
  }


  /* ═══════════════════════════════════════════════
     Meta — Counter, empty state, clear button
     ═══════════════════════════════════════════════ */

  /** Update the task counter, empty-state visibility, and clear button. */
  function updateMeta() {
    const pending = tasks.filter(t => !t.completed).length;
    const completedCount = tasks.length - pending;
    const filtered = getFilteredTasks();

    // Counter text
    $counter.textContent = `${pending} task${pending !== 1 ? 's' : ''} left`;

    // Clear completed button
    $clearBtn.hidden = completedCount === 0;

    // Empty state
    if (filtered.length === 0) {
      $emptyState.hidden = false;
      if (tasks.length === 0) {
        $emptyText.textContent = 'No tasks yet — add one above!';
      } else if (currentFilter === 'completed') {
        $emptyText.textContent = 'No completed tasks. Keep going!';
      } else if (currentFilter === 'pending') {
        $emptyText.textContent = 'All done! Nothing pending. 🎉';
      }
    } else {
      $emptyState.hidden = true;
    }
  }


  /* ═══════════════════════════════════════════════
     Core Actions
     ═══════════════════════════════════════════════ */

  /**
   * Add a new task from the input field.
   * Validates that the text is non-empty.
   */
  function addTask() {
    const text = $input.value.trim();

    // Validation — shake the input if empty
    if (!text) {
      $input.classList.add('task-input__field--shake');
      $input.addEventListener('animationend', () => {
        $input.classList.remove('task-input__field--shake');
      }, { once: true });
      $input.focus();
      return;
    }

    const task = {
      id: generateId(),
      text,
      completed: false,
    };

    // Prepend to array so newest tasks appear at the top
    tasks.unshift(task);
    saveTasks();

    // Efficient DOM update — only add the new element
    appendTaskToDOM(task);

    // Reset input
    $input.value = '';
    $input.focus();
  }

  /**
   * Delete a task by its ID.
   * @param {number} id
   */
  function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    removeTaskFromDOM(id);
  }

  /**
   * Toggle the completed state of a task.
   * @param {number} id
   */
  function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    task.completed = !task.completed;
    saveTasks();
    updateTaskInDOM(id);
  }

  /**
   * Remove all completed tasks at once.
   */
  function clearCompleted() {
    const completedIds = tasks.filter(t => t.completed).map(t => t.id);

    // Animate each one out
    completedIds.forEach(id => removeTaskFromDOM(id));

    // Update state after a short delay to let animations play
    setTimeout(() => {
      tasks = tasks.filter(t => !t.completed);
      saveTasks();
      updateMeta();
    }, 320);
  }


  /* ═══════════════════════════════════════════════
     Filter Handling
     ═══════════════════════════════════════════════ */

  /**
   * Set the active filter and re-render the list.
   * @param {'all' | 'pending' | 'completed'} filter
   */
  function setFilter(filter) {
    if (filter === currentFilter) return;
    currentFilter = filter;

    // Update active button styling
    $filtersNav.querySelectorAll('.filters__btn').forEach(btn => {
      btn.classList.toggle('filters__btn--active', btn.dataset.filter === filter);
    });

    renderTasks();
  }


  /* ═══════════════════════════════════════════════
     Event Listeners
     ═══════════════════════════════════════════════ */

  // Form submit (button click or Enter key)
  $form.addEventListener('submit', e => {
    e.preventDefault();
    addTask();
  });

  // Filter buttons (event delegation)
  $filtersNav.addEventListener('click', e => {
    const btn = e.target.closest('.filters__btn');
    if (btn) setFilter(btn.dataset.filter);
  });

  // Clear completed button
  $clearBtn.addEventListener('click', clearCompleted);


  /* ═══════════════════════════════════════════════
     Initialisation
     ═══════════════════════════════════════════════ */

  function init() {
    tasks = loadTasks();
    renderTasks();
    $input.focus();
  }

  // Boot the app
  init();

})();
