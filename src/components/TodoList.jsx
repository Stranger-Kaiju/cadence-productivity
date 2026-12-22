import { useState } from 'react';
import {
  Calendar,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatDisplayDate } from '../utils/date.js';

const PRIORITY_STYLES = {
  high: 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-300',
  medium: 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300',
  low: 'border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-300',
};

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function TodoList({
  tasks,
  todayStr,
  hideCompleted,
  onToggleHideCompleted,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState('medium');
  const [editDueDate, setEditDueDate] = useState('');

  const handleAdd = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onAddTask({
      title: trimmed,
      priority,
      dueDate,
    });
    setTitle('');
    setPriority('medium');
    setDueDate('');
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDueDate(task.dueDate || '');
  };

  const saveEdit = (e) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed || !editingId) return;
    onUpdateTask(editingId, {
      title: trimmed,
      priority: editPriority,
      dueDate: editDueDate,
    });
    setEditingId(null);
  };

  const completedCount = tasks.filter((t) => t.completed).length;
  const visibleTasks = tasks
    .filter((t) => (hideCompleted ? !t.completed : true))
    .slice()
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      }
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    });

  return (
    <section
      aria-label="To-Do List"
      className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            To-Do List
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {tasks.length - completedCount} open &middot; {completedCount} completed
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleHideCompleted}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950/70 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition hover:border-zinc-300 dark:hover:border-zinc-700"
        >
          {hideCompleted ? (
            <>
              <Eye className="h-3.5 w-3.5" />
              <span>Show Completed ({completedCount})</span>
            </>
          ) : (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              <span>Hide Completed</span>
            </>
          )}
        </button>
      </div>

      {/* Add Task Form */}
      <form
        onSubmit={handleAdd}
        className="mb-4 space-y-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a task..."
            aria-label="New task title"
            className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Priority:
            </span>
            {['low', 'medium', 'high'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setPriority(lvl)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                  priority === lvl
                    ? PRIORITY_STYLES[lvl]
                    : 'border-transparent bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 sm:ml-auto">
            <label
              htmlFor="new-task-due"
              className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
            >
              Due (optional):
            </label>
            <input
              id="new-task-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs text-zinc-800 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate('')}
                aria-label="Clear due date"
                className="text-zinc-400 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Task List */}
      {visibleTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
          {tasks.length === 0
            ? 'No tasks yet. Add one above to get started.'
            : 'All tasks are hidden because completed tasks are filtered out.'}
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleTasks.map((task) => {
            const isEditing = editingId === task.id;
            const isOverdue = !task.completed && task.dueDate && task.dueDate < todayStr;
            const isDueToday = !task.completed && task.dueDate === todayStr;

            if (isEditing) {
              return (
                <li
                  key={task.id}
                  className="rounded-xl border border-indigo-500/40 bg-zinc-50 dark:bg-zinc-950/80 p-3"
                >
                  <form onSubmit={saveEdit} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value)}
                        aria-label="Edit task priority"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>

                      <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        aria-label="Edit task due date"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200"
                      />

                      <div className="ml-auto flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                </li>
              );
            }

            return (
              <li
                key={task.id}
                className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 px-3.5 py-2.5 transition hover:border-zinc-300 dark:hover:border-zinc-700"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={
                      task.completed
                        ? `Mark "${task.title}" incomplete`
                        : `Complete "${task.title}"`
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                      task.completed
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-zinc-400 dark:border-zinc-600 hover:border-indigo-400'
                    }`}
                  >
                    {task.completed && <Check className="h-3.5 w-3.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium transition ${
                        task.completed
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                          PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium
                        }`}
                      >
                        {task.priority}
                      </span>

                      {task.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                            isOverdue
                              ? 'font-medium text-rose-500'
                              : isDueToday
                              ? 'font-medium text-amber-500'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          <Calendar className="h-3 w-3" />
                          {isOverdue
                            ? `Overdue (${formatDisplayDate(task.dueDate)})`
                            : isDueToday
                            ? 'Due Today'
                            : formatDisplayDate(task.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(task)}
                    aria-label={`Edit "${task.title}"`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete "${task.title}"`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
