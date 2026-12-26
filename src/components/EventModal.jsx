import { useEffect, useState } from 'react';
import { BellPlus, Cake, CalendarPlus, Plane, Receipt, Trash2, X } from 'lucide-react';
import {
  REMINDER_CATEGORIES,
  getReminderCategoryMeta,
  isReminderItem,
} from '../utils/calendar.js';
import {
  formatLongDate,
  formatTime12h,
  subtractMinutesFromHHMM,
} from '../utils/date.js';
import { downloadIcsFile, generateEventIcs, slugifyFilename } from '../utils/ics.js';

const CATEGORY_ICONS = {
  birthday: Cake,
  travel: Plane,
  bill: Receipt,
  personal: BellPlus,
};

export function EventModal({
  isOpen,
  initialDate,
  initialEntryType = 'event',
  editingEvent,
  dayEvents,
  dayTasks,
  onClose,
  onSave,
  onDeleteEvent,
}) {
  const [entryType, setEntryType] = useState(initialEntryType);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate || '');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderEdited, setReminderEdited] = useState(false);
  const [category, setCategory] = useState('birthday');
  const [repeatYearly, setRepeatYearly] = useState(true);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingEvent) {
      const rem = isReminderItem(editingEvent);
      setEntryType(rem ? 'reminder' : 'event');
      setTitle(editingEvent.title || '');
      setDate(editingEvent.date || initialDate);
      setStartTime(editingEvent.startTime || '10:00');
      setEndTime(editingEvent.endTime || '11:00');
      setReminderTime(
        editingEvent.reminderTime ||
          (rem ? '09:00' : subtractMinutesFromHHMM(editingEvent.startTime || '10:00', 15))
      );
      setCategory(editingEvent.category || 'personal');
      setRepeatYearly(Boolean(editingEvent.repeatYearly));
      setNotes(editingEvent.notes || '');
      setReminderEdited(true);
    } else {
      const mode = initialEntryType === 'reminder' ? 'reminder' : 'event';
      setEntryType(mode);
      setTitle('');
      setDate(initialDate || '');
      setStartTime('10:00');
      setEndTime('11:00');
      setReminderTime(mode === 'reminder' ? '09:00' : '09:45');
      setCategory('birthday');
      setRepeatYearly(true);
      setNotes('');
      setReminderEdited(false);
    }
  }, [isOpen, initialDate, initialEntryType, editingEvent]);

  if (!isOpen) return null;

  const isReminder = entryType === 'reminder';

  const handleStartTimeChange = (value) => {
    setStartTime(value);
    if (!reminderEdited && !isReminder) {
      setReminderTime(subtractMinutesFromHHMM(value, 15));
    }
  };

  const handleSelectCategory = (catId) => {
    setCategory(catId);
    const meta = getReminderCategoryMeta(catId);
    if (!editingEvent) {
      setRepeatYearly(meta.defaultYearly);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || !date) return;

    if (isReminder) {
      onSave({
        id: editingEvent?.id,
        entryType: 'reminder',
        title: trimmed,
        date,
        reminderTime: reminderTime || '09:00',
        category,
        repeatYearly,
        notes: notes.trim(),
        startTime: '',
        endTime: '',
      });
    } else {
      onSave({
        id: editingEvent?.id,
        entryType: 'event',
        title: trimmed,
        date,
        startTime,
        endTime,
        reminderTime,
        notes: notes.trim(),
      });
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        editingEvent
          ? isReminder
            ? 'Edit Reminder'
            : 'Edit Event'
          : isReminder
          ? 'Add Reminder'
          : 'Add Event'
      }
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {editingEvent
                ? isReminder
                  ? 'Edit Reminder'
                  : 'Edit Calendar Event'
                : isReminder
                ? 'Add Reminder'
                : 'Add Calendar Event'}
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

        {/* Event vs Reminder Switcher */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => setEntryType('event')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              !isReminder
                ? 'accent-btn shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Event</span>
          </button>
          <button
            type="button"
            onClick={() => setEntryType('reminder')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              isReminder
                ? 'bg-pink-600 text-white shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <BellPlus className="h-3.5 w-3.5" />
            <span>Reminder</span>
          </button>
        </div>

        {/* Existing schedule snapshot for clicked date */}
        {!editingEvent && (dayEvents.length > 0 || dayTasks.length > 0) && (
          <div className="mb-4 space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Already on {date}
            </span>
            {dayEvents.map((evt) => {
              const rem = isReminderItem(evt);
              return (
                <div
                  key={evt.id}
                  className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200"
                >
                  <span className="truncate font-medium">
                    {rem
                      ? `${getReminderCategoryMeta(evt.category).label} · ${evt.title}`
                      : `${formatTime12h(evt.startTime)} · ${evt.title}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsFile(
                          `${rem ? 'reminder' : 'event'}-${slugifyFilename(evt.title)}.ics`,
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
              );
            })}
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
          {isReminder && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                Reminder Type
              </span>
              <div className="grid grid-cols-2 gap-2">
                {Object.values(REMINDER_CATEGORIES).map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.id] || BellPlus;
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        active
                          ? cat.pill
                          : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="event-title"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
            >
              {isReminder ? 'Reminder Title' : 'Event Title'}
            </label>
            <input
              id="event-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isReminder
                  ? category === 'birthday'
                    ? "e.g., Mom's Birthday"
                    : category === 'travel'
                    ? 'e.g., Flight to Delhi / Train home'
                    : category === 'bill'
                    ? 'e.g., Hostel Fee / Recharge Due'
                    : 'e.g., Renew Library Card'
                  : 'e.g., Team Sync, Gym Session'
              }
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
                Alert Time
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

          {!isReminder && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="event-start"
                  className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
                >
                  Start Time
                </label>
                <input
                  id="event-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />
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
          )}

          {isReminder && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-700 dark:text-zinc-200">
              <input
                type="checkbox"
                checked={repeatYearly}
                onChange={(e) => setRepeatYearly(e.target.checked)}
                className="h-4 w-4 rounded accent-pink-500"
              />
              <span>Repeat every year (great for birthdays &amp; anniversaries)</span>
            </label>
          )}

          <div>
            <label
              htmlFor="event-notes"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300"
            >
              Notes <span className="text-zinc-400">(optional)</span>
            </label>
            <input
              id="event-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isReminder
                  ? 'e.g., Gift idea, PNR, gate or venue'
                  : 'e.g., Room / meeting link'
              }
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
            />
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
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition ${
                isReminder
                  ? 'bg-pink-600 hover:bg-pink-500'
                  : 'accent-btn'
              }`}
            >
              {isReminder ? (
                <BellPlus className="h-3.5 w-3.5" />
              ) : (
                <CalendarPlus className="h-3.5 w-3.5" />
              )}
              <span>
                {editingEvent
                  ? isReminder
                    ? 'Update Reminder'
                    : 'Update Event'
                  : isReminder
                  ? 'Save Reminder'
                  : 'Save Event'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
