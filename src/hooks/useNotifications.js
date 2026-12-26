import { useCallback, useEffect, useRef, useState } from 'react';
import {
  doesCalendarItemOccurOnDate,
  getReminderCategoryMeta,
  isReminderItem,
} from '../utils/calendar.js';
import {
  getClassesForDate,
  getUnresolvedAbsences,
} from '../utils/college.js';
import {
  getCurrentTimeHHMM,
  getLocalDateStr,
  subtractMinutesFromHHMM,
} from '../utils/date.js';
import { loadNotifiedMap, saveNotifiedMap } from '../utils/storage.js';
import { getUncheckedHabitsForProtection } from '../utils/streaks.js';

function getPermissionState() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

async function dispatchBrowserNotification(title, body, tag) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const iconUrl = `${import.meta.env.BASE_URL || '/'}icons/icon-192.png`;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: iconUrl,
          badge: iconUrl,
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      tag,
      icon: iconUrl,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Background scheduler checking habit reminders, calendar events,
 * college classes, unresolved absence reminders, assessments, and 8:00 PM streak protection.
 */
export function useNotifications({
  habits,
  events,
  courses = [],
  attendance = [],
  assessments = [],
  onDayChange,
}) {
  const [permission, setPermission] = useState(getPermissionState);
  const [now, setNow] = useState(() => new Date());
  const [lastAlertToast, setLastAlertToast] = useState(null);

  const stateRef = useRef({ habits, events, courses, attendance, assessments });
  const lastDateRef = useRef(getLocalDateStr());

  useEffect(() => {
    stateRef.current = { habits, events, courses, attendance, assessments };
  }, [habits, events, courses, attendance, assessments]);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        await dispatchBrowserNotification(
          'Cadence Notifications Enabled',
          'You will receive habit, class, exam, absence, and 8:00 PM streak alerts.',
          'cadence-welcome'
        );
      }
      return result;
    } catch {
      return getPermissionState();
    }
  }, []);

  const checkSchedule = useCallback(async () => {
    const current = new Date();
    setNow(current);

    const todayStr = getLocalDateStr(current);
    const currentHHMM = getCurrentTimeHHMM(current);

    if (todayStr !== lastDateRef.current) {
      lastDateRef.current = todayStr;
      onDayChange?.(todayStr);
    }

    const notified = loadNotifiedMap();
    let changed = false;

    const markAndSend = async (key, title, body, tag) => {
      if (notified[key]) return;
      notified[key] = true;
      changed = true;
      setLastAlertToast({ id: key, title, body, time: currentHHMM });
      await dispatchBrowserNotification(title, body, tag);
    };

    const {
      habits: curHabits,
      events: curEvents,
      courses: curCourses,
      attendance: curAttendance,
      assessments: curAssessments,
    } = stateRef.current;

    // 1. Habit reminders
    for (const habit of curHabits) {
      if (!habit.reminderTime || habit.reminderTime !== currentHHMM) continue;
      if (
        habit.type === 'build' &&
        Array.isArray(habit.completedDates) &&
        habit.completedDates.includes(todayStr)
      ) {
        continue;
      }
      const key = `${todayStr}:habit:${habit.id}:${habit.reminderTime}`;
      const label =
        habit.type === 'quit'
          ? `Stay strong — check in on "${habit.title}"`
          : `Time for "${habit.title}"`;
      await markAndSend(key, 'Habit Reminder', label, `habit-${habit.id}`);
    }

    // 2. Calendar event & reminder alerts (including yearly repeats like birthdays)
    for (const evt of curEvents) {
      if (!doesCalendarItemOccurOnDate(evt, todayStr)) continue;
      const alertTime = isReminderItem(evt) ? evt.reminderTime || '09:00' : evt.reminderTime;
      if (!alertTime || alertTime !== currentHHMM) continue;
      const key = `${todayStr}:event:${evt.id}:${alertTime}`;
      if (isReminderItem(evt)) {
        const cat = getReminderCategoryMeta(evt.category);
        await markAndSend(
          key,
          `${cat.label} Reminder: ${evt.title}`,
          evt.notes || 'Scheduled in your Cadence Calendar',
          `rem-${evt.id}`
        );
      } else {
        await markAndSend(
          key,
          `Upcoming Event: ${evt.title}`,
          `Starts at ${evt.startTime}${evt.endTime ? ` – ${evt.endTime}` : ''}`,
          `event-${evt.id}`
        );
      }
    }

    // 3. College class 15-min reminders
    const todaysClasses = getClassesForDate(curCourses, todayStr);
    for (const cls of todaysClasses) {
      const alertTime = subtractMinutesFromHHMM(cls.startTime, 15);
      if (alertTime !== currentHHMM) continue;
      const key = `${todayStr}:class:${cls.key}:${alertTime}`;
      await markAndSend(
        key,
        `Class in 15 min: ${cls.courseCode}`,
        `${cls.courseName} starts at ${cls.startTime}${cls.room ? ` in ${cls.room}` : ''}`,
        `class-${cls.courseId}`
      );
    }

    // 4. College assessments / exams / quizzes reminders due today
    for (const asmt of curAssessments) {
      if (asmt.status === 'completed' || asmt.dueDate !== todayStr) continue;
      const remTime = asmt.reminderTime || '09:00';
      if (remTime !== currentHHMM) continue;
      const key = `${todayStr}:asmt:${asmt.id}:${remTime}`;
      await markAndSend(
        key,
        `Due Today (${asmt.kind}): ${asmt.title}`,
        asmt.dueTime ? `Due by ${asmt.dueTime}` : 'Check College Hub for details',
        `asmt-${asmt.id}`
      );
    }

    // 5. Unresolved absence reminder once per day at 09:00+ or 18:00+
    const unresolved = getUnresolvedAbsences(curAttendance, curCourses);
    if (unresolved.length > 0 && current.getHours() >= 9) {
      const key = `${todayStr}:absence-digest`;
      if (!notified[key]) {
        notified[key] = true;
        changed = true;
        await dispatchBrowserNotification(
          'Missed Class Reminder',
          `You have ${unresolved.length} unreviewed absence${
            unresolved.length > 1 ? 's' : ''
          } (${unresolved[0].courseCode}). Catch up on notes in College Hub.`,
          `absence-digest-${todayStr}`
        );
      }
    }

    // 6. 8:00 PM Save Your Streak alert
    const pendingAtCutoff = getUncheckedHabitsForProtection(
      curHabits,
      todayStr,
      current
    );
    if (pendingAtCutoff.length > 0) {
      const key = `${todayStr}:streak-protection-20:00`;
      const names = pendingAtCutoff.map((h) => h.title).join(', ');
      await markAndSend(
        key,
        'Save Your Streak!',
        `It's past 8:00 PM and ${pendingAtCutoff.length} habit${
          pendingAtCutoff.length > 1 ? 's are' : ' is'
        } still pending: ${names}`,
        `streak-protect-${todayStr}`
      );
    }

    if (changed) {
      const pruned = {};
      for (const [k, v] of Object.entries(notified)) {
        if (k.startsWith(todayStr)) pruned[k] = v;
      }
      saveNotifiedMap(pruned);
    }
  }, [onDayChange]);

  useEffect(() => {
    checkSchedule();
    const timer = setInterval(checkSchedule, 15000);
    return () => clearInterval(timer);
  }, [checkSchedule]);

  const dismissToast = useCallback(() => setLastAlertToast(null), []);

  return {
    permission,
    now,
    requestPermission,
    lastAlertToast,
    dismissToast,
  };
}
