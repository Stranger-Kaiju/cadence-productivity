/**
 * Local-timezone date and time helpers.
 * All date strings use YYYY-MM-DD in the user's local timezone to prevent UTC midnight drift.
 */

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + days);
  const next = new Date(utc);
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

export function diffDays(fromStr, toStr) {
  const [y1, m1, d1] = fromStr.split('-').map(Number);
  const [y2, m2, d2] = toStr.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86400000);
}

export function getCurrentTimeHHMM(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const dt = parseLocalDate(dateStr);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatLongDate(dateStr) {
  if (!dateStr) return '';
  const dt = parseLocalDate(dateStr);
  return dt.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function subtractMinutesFromHHMM(hhmm, mins) {
  if (!hhmm || !hhmm.includes(':')) return '09:00';
  const [h, m] = hhmm.split(':').map(Number);
  const total = ((h * 60 + m - mins) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export function getMonthGridDates(year, monthIndex) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = firstOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
  const firstCellDate = new Date(year, monthIndex, 1 - startOffset);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(
      firstCellDate.getFullYear(),
      firstCellDate.getMonth(),
      firstCellDate.getDate() + i
    );
    cells.push({
      dateStr: getLocalDateStr(dt),
      day: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function getWeekDates(anchorDateStr) {
  const anchor = parseLocalDate(anchorDateStr);
  const dayOfWeek = anchor.getDay();
  const startStr = addDays(anchorDateStr, -dayOfWeek);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dateStr = addDays(startStr, i);
    const dt = parseLocalDate(dateStr);
    days.push({
      dateStr,
      day: dt.getDate(),
      weekdayShort: dt.toLocaleDateString(undefined, { weekday: 'short' }),
      monthShort: dt.toLocaleDateString(undefined, { month: 'short' }),
    });
  }
  return days;
}
