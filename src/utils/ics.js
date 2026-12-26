import { pad2, parseLocalDate } from './date.js';

function escapeIcsText(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcIcsDateTime(date) {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function buildLocalDateTime(dateStr, hhmm) {
  const base = parseLocalDate(dateStr);
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h || 0, m || 0, 0);
}

/**
 * Generates an RFC 5545 .ics calendar string for a single custom event or a reminder
 * (supports yearly recurrence for birthdays, travel, renewals, etc.).
 */
export function generateEventIcs(event) {
  const isReminder = event.entryType === 'reminder';
  const startClock = isReminder ? event.reminderTime || '09:00' : event.startTime || '09:00';
  const start = buildLocalDateTime(event.date, startClock);
  let end = isReminder
    ? new Date(start.getTime() + 15 * 60000)
    : buildLocalDateTime(event.date, event.endTime || event.startTime || '10:00');
  if (end <= start) {
    end = new Date(start.getTime() + 30 * 60000);
  }

  let alarmMinutes = isReminder ? 0 : 15;
  if (!isReminder && event.reminderTime) {
    const reminderDt = buildLocalDateTime(event.date, event.reminderTime);
    const diffMins = Math.round((start.getTime() - reminderDt.getTime()) / 60000);
    alarmMinutes = diffMins >= 0 ? diffMins : 0;
  }

  const categoryTag =
    isReminder && event.category
      ? `[${event.category.charAt(0).toUpperCase()}${event.category.slice(1)}] `
      : '';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence PWA//Personal Productivity//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${isReminder ? 'rem' : 'event'}-${event.id}@cadence.local`,
    `DTSTAMP:${formatUtcIcsDateTime(new Date())}`,
    `DTSTART:${formatUtcIcsDateTime(start)}`,
    `DTEND:${formatUtcIcsDateTime(end)}`,
    ...(isReminder && event.repeatYearly ? ['RRULE:FREQ=YEARLY'] : []),
    `SUMMARY:${escapeIcsText(`${categoryTag}${event.title}`)}`,
    `DESCRIPTION:${escapeIcsText(event.notes || (isReminder ? 'Reminder saved in Cadence' : 'Scheduled in Cadence Productivity PWA'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Reminder: ${event.title}`)}`,
    `TRIGGER:-PT${alarmMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Generates an RFC 5545 .ics calendar string with a daily recurring rule (RRULE:FREQ=DAILY)
 * for a habit reminder.
 */
export function generateHabitIcs(habit, startDateStr) {
  const reminderTime = habit.reminderTime || '09:00';
  const start = buildLocalDateTime(startDateStr, reminderTime);
  const end = new Date(start.getTime() + 15 * 60000);
  const tagLabel = habit.type === 'quit' ? 'Quit Habit Check-in' : 'Build Habit';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence PWA//Personal Productivity//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:habit-${habit.id}@cadence.local`,
    `DTSTAMP:${formatUtcIcsDateTime(new Date())}`,
    `DTSTART:${formatUtcIcsDateTime(start)}`,
    `DTEND:${formatUtcIcsDateTime(end)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeIcsText(`${tagLabel}: ${habit.title}`)}`,
    `DESCRIPTION:${escapeIcsText(`Daily ${habit.type} habit reminder from Cadence`)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Habit Reminder: ${habit.title}`)}`,
    'TRIGGER:-PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Generates an RFC 5545 .ics file for an academic exam, quiz, assessment, or assignment.
 */
export function generateAssessmentIcs(assessment, courseLabel = '') {
  const dueTime = assessment.dueTime || '09:00';
  const start = buildLocalDateTime(assessment.dueDate, dueTime);
  const end = new Date(start.getTime() + 60 * 60000);

  let alarmMinutes = 60;
  if (assessment.reminderTime) {
    const reminderDt = buildLocalDateTime(assessment.dueDate, assessment.reminderTime);
    const diffMins = Math.round((start.getTime() - reminderDt.getTime()) / 60000);
    alarmMinutes = diffMins >= 0 ? diffMins : 0;
  }

  const prefix = courseLabel ? `[${courseLabel}] ` : '';
  const kindLabel = (assessment.kind || 'assignment').toUpperCase();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence PWA//Personal Productivity//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:asmt-${assessment.id}@cadence.local`,
    `DTSTAMP:${formatUtcIcsDateTime(new Date())}`,
    `DTSTART:${formatUtcIcsDateTime(start)}`,
    `DTEND:${formatUtcIcsDateTime(end)}`,
    `SUMMARY:${escapeIcsText(`${prefix}${kindLabel}: ${assessment.title}`)}`,
    `DESCRIPTION:${escapeIcsText(assessment.notes || 'Academic deadline tracked in Cadence')}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Upcoming ${kindLabel}: ${assessment.title}`)}`,
    `TRIGGER:-PT${alarmMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function slugifyFilename(title, fallback = 'calendar-item') {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

export function downloadIcsFile(filename, content) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
