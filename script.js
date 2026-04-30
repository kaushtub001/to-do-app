;(function () {
  'use strict';

  const STORAGE_KEY = 'taskflow_tasks';

  const $form          = document.getElementById('task-form');
  const $input         = document.getElementById('task-input');
  const $taskList      = document.getElementById('task-list');
  const $emptyState    = document.getElementById('empty-state');
  const $emptyText     = document.getElementById('empty-state-text');
  const $counter       = document.getElementById('task-counter');
  const $clearBtn      = document.getElementById('clear-completed-btn');
  const $filtersNav    = document.getElementById('filters');

  let tasks = [];

  let currentFilter = 'all';

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveTasks() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }

  function generateId() {
    return Date.now() * 1000 + Math.floor(Math.random() * 1000);
  }

  function getFilteredTasks() {
    switch (currentFilter) {
      case 'pending':   return tasks.filter(t => !t.completed);
      case 'completed': return tasks.filter(t => t.completed);
      default:          return tasks;
    }
  }

  function createTaskElement(task, animate = false) {
    const li = document.createElement('li');
    li.className = 'task-item' +
      (task.completed ? ' task-item--completed' : '') +
      (animate ? ' task-item--entering' : '');
    li.dataset.id = task.id;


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

    const span = document.createElement('span');
    span.className = 'task-item__text';
    span.textContent = task.text;

    const delBtn = document.createElement('button');
    delBtn.className = 'task-item__delete';
    delBtn.setAttribute('aria-label', `Delete "${task.text}"`);
    delBtn.innerHTML = '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    delBtn.addEventListener('click', () => deleteTask(task.id));

    li.append(label, span, delBtn);
    return li;
  }

  function renderTasks() {
    const filtered = getFilteredTasks();

    $taskList.innerHTML = '';

    filtered.forEach(task => {
      $taskList.appendChild(createTaskElement(task, false));
    });

    updateMeta();
  }

  function appendTaskToDOM(task) {

    if (currentFilter === 'completed' && !task.completed) return;
    if (currentFilter === 'pending' && task.completed) return;


    $emptyState.hidden = true;

    const el = createTaskElement(task, true);
    $taskList.prepend(el);
    updateMeta();
  }

  function removeTaskFromDOM(id) {
    const el = $taskList.querySelector(`[data-id="${id}"]`);
    if (!el) return;

    el.classList.add('task-item--exiting');
    el.addEventListener('animationend', () => {
      el.remove();
      updateMeta();
    }, { once: true });
  }

  function updateTaskInDOM(id) {
    const task = tasks.find(t => t.id === id);
    const el = $taskList.querySelector(`[data-id="${id}"]`);
    if (!el || !task) return;

    if (
      (currentFilter === 'pending' && task.completed) ||
      (currentFilter === 'completed' && !task.completed)
    ) {
      removeTaskFromDOM(id);
      return;
    }

    el.classList.toggle('task-item--completed', task.completed);
    const cb = el.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = task.completed;

    updateMeta();
  }

  function updateMeta() {
    const pending = tasks.filter(t => !t.completed).length;
    const completedCount = tasks.length - pending;
    const filtered = getFilteredTasks();

    $counter.textContent = `${pending} task${pending !== 1 ? 's' : ''} left`;

    $clearBtn.hidden = completedCount === 0;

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

  function addTask() {
    const text = $input.value.trim();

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

    tasks.unshift(task);
    saveTasks();

    appendTaskToDOM(task);

    $input.value = '';
    $input.focus();
  }

  function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    removeTaskFromDOM(id);
  }

  function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    task.completed = !task.completed;
    saveTasks();
    updateTaskInDOM(id);
  }

  function clearCompleted() {
    const completedIds = tasks.filter(t => t.completed).map(t => t.id);

    completedIds.forEach(id => removeTaskFromDOM(id));

    setTimeout(() => {
      tasks = tasks.filter(t => !t.completed);
      saveTasks();
      updateMeta();
    }, 320);
  }

  function setFilter(filter) {
    if (filter === currentFilter) return;
    currentFilter = filter;

    $filtersNav.querySelectorAll('.filters__btn').forEach(btn => {
      btn.classList.toggle('filters__btn--active', btn.dataset.filter === filter);
    });

    renderTasks();
  }

  $form.addEventListener('submit', e => {
    e.preventDefault();
    addTask();
  });

  $filtersNav.addEventListener('click', e => {
    const btn = e.target.closest('.filters__btn');
    if (btn) setFilter(btn.dataset.filter);
  });

  $clearBtn.addEventListener('click', clearCompleted);

  function init() {
    tasks = loadTasks();
    renderTasks();
    $input.focus();
  }

  init();

})();
