import { useEffect, useState } from 'react';
import { CalendarPlus, Clock, Trash2, X } from 'lucide-react';
import {
  formatLongDate,
  formatTime12h,
  subtractMinutesFromHHMM,
} from '../utils/date.js';
import { downloadIcsFile, generateEventIcs, slugifyFilename } from '../utils/ics.js';

export function EventModal({
  isOpen,
  initialDate,
  editingEvent,
  dayEvents,
  dayTasks,
  onClose,
  onSave,
  onDeleteEvent,
}) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate || '');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [reminderTime, setReminderTime] = useState('09:45');
  const [reminderEdited, setReminderEdited] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingEvent) {
      setTitle(editingEvent.title || '');
      setDate(editingEvent.date || initialDate);
      setStartTime(editingEvent.startTime || '10:00');
      setEndTime(editingEvent.endTime || '11:00');
      setReminderTime(
        editingEvent.reminderTime ||
          subtractMinutesFromHHMM(editingEvent.startTime || '10:00', 15)
      );
      setReminderEdited(true);
    } else {
      setTitle('');
      setDate(initialDate || '');
      setStartTime('10:00');
      setEndTime('11:00');
      setReminderTime('09:45');
      setReminderEdited(false);
    }
  }, [isOpen, initialDate, editingEvent]);

  if (!isOpen) return null;

  const handleStartTimeChange = (value) => {
    setStartTime(value);
    if (!reminderEdited) {
      setReminderTime(subtractMinutesFromHHMM(value, 15));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || !date) return;
    onSave({
      id: editingEvent?.id,
      title: trimmed,
      date,
      startTime,
      endTime,
      reminderTime,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingEvent ? 'Edit Event' : 'Add Event'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {editingEvent ? 'Edit Calendar Event' : 'Add Calendar Event'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {date ? formatLongDate(date) : 'Select a date'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Existing schedule snapshot for the clicked date */}
        {!editingEvent && (dayEvents.length > 0 || dayTasks.length > 0) && (
          <div className="mb-4 space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Already on {date}
            </span>
            {dayEvents.map((evt) => (
              <div
                key={evt.id}
                className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200"
              >
                <span className="truncate font-medium">
                  {formatTime12h(evt.startTime)} &middot; {evt.title}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadIcsFile(
                        `event-${slugifyFilename(evt.title)}.ics`,
                        generateEventIcs(evt)
                      )
                    }
                    title="Export to Calendar (.ics)"
                    className="rounded px-1.5 py-0.5 text-[10px] text-indigo-500 hover:bg-indigo-500/10"
                  >
                    .ics
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(evt.id)}
                    aria-label={`Delete ${evt.title}`}
                    className="rounded p-1 text-zinc-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
            {dayTasks.map((t) => (
              <div
                key={t.id}
                className={`text-xs ${
                  t.completed
                    ? 'line-through text-zinc-400'
                    : 'text-amber-600 dark:text-amber-300'
                }`}
              >
                Task Due: {t.title} ({t.priority})
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="event-title"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
            >
              Event Title
            </label>
            <input
              id="event-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Team Sync, Gym Session"
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-date"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                Date
              </label>
              <input
                id="event-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="event-reminder"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                Reminder Time
              </label>
              <input
                id="event-reminder"
                type="time"
                value={reminderTime}
                onChange={(e) => {
                  setReminderEdited(true);
                  setReminderTime(e.target.value);
                }}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-start"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                Start Time
              </label>
              <div className="relative">
                <input
                  id="event-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="event-end"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                End Time
              </label>
              <input
                id="event-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>{editingEvent ? 'Update Event' : 'Save Event'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
