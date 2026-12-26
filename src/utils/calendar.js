/**
 * Calendar item helpers supporting both time-blocked Events and all-day/timed Reminders
 * (birthdays, travel, bill renewals, personal reminders) with optional yearly recurrence.
 */

export const REMINDER_CATEGORIES = {
  birthday: {
    id: 'birthday',
    label: 'Birthday',
    pill: 'bg-pink-500/15 text-pink-600 dark:text-pink-300 border-pink-500/30',
    chip: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
    dot: 'bg-pink-500',
    defaultYearly: true,
  },
  travel: {
    id: 'travel',
    label: 'Travel',
    pill: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
    chip: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    dot: 'bg-teal-500',
    defaultYearly: false,
  },
  bill: {
    id: 'bill',
    label: 'Bill / Renewal',
    pill: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
    chip: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
    dot: 'bg-orange-500',
    defaultYearly: false,
  },
  personal: {
    id: 'personal',
    label: 'Personal',
    pill: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
    chip: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
    dot: 'bg-purple-500',
    defaultYearly: false,
  },
};

export function isReminderItem(item) {
  return item?.entryType === 'reminder';
}

export function getReminderCategoryMeta(category = 'personal') {
  return REMINDER_CATEGORIES[category] || REMINDER_CATEGORIES.personal;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Checks whether an event or reminder occurs on a given YYYY-MM-DD date.
 * Handles yearly recurring reminders (e.g. birthdays) and Feb 29 on non-leap years.
 */
export function doesCalendarItemOccurOnDate(item, dateStr) {
  if (!item?.date || !dateStr) return false;
  if (item.date === dateStr) return true;
  if (!isReminderItem(item) || !item.repeatYearly) return false;

  const targetYear = Number(dateStr.slice(0, 4));
  const itemMonthDay = item.date.slice(5);
  const targetMonthDay = dateStr.slice(5);
  if (itemMonthDay === targetMonthDay) return true;

  // Map Feb 29 yearly reminders to Feb 28 in non-leap years
  if (itemMonthDay === '02-29' && !isLeapYear(targetYear) && targetMonthDay === '02-28') {
    return true;
  }
  return false;
}

/**
 * Returns all events and reminders occurring on a specific YYYY-MM-DD date, sorted cleanly.
 */
export function getCalendarItemsForDate(items = [], dateStr) {
  return items
    .filter((item) => doesCalendarItemOccurOnDate(item, dateStr))
    .sort((a, b) => {
      const aIsRem = isReminderItem(a);
      const bIsRem = isReminderItem(b);
      if (aIsRem !== bIsRem) return aIsRem ? -1 : 1;
      const aTime = aIsRem ? a.reminderTime || '09:00' : a.startTime || '00:00';
      const bTime = bIsRem ? b.reminderTime || '09:00' : b.startTime || '00:00';
      return aTime.localeCompare(bTime);
    });
}
