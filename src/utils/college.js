import { parseLocalDate } from './date.js';

export const COURSE_COLORS = {
  indigo: {
    pill: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-500',
  },
  emerald: {
    pill: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
  },
  amber: {
    pill: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
  },
  rose: {
    pill: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
  },
  sky: {
    pill: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
    dot: 'bg-sky-500',
    bar: 'bg-sky-500',
  },
  violet: {
    pill: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
  },
};

export const ASSESSMENT_KIND_META = {
  exam: {
    label: 'Exam',
    badge: 'border-rose-500/35 bg-rose-500/15 text-rose-600 dark:text-rose-300',
    xp: 50,
    gems: 15,
  },
  assessment: {
    label: 'Assessment',
    badge: 'border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300',
    xp: 40,
    gems: 12,
  },
  quiz: {
    label: 'Quiz',
    badge: 'border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300',
    xp: 30,
    gems: 8,
  },
  assignment: {
    label: 'Assignment',
    badge: 'border-sky-500/35 bg-sky-500/15 text-sky-600 dark:text-sky-300',
    xp: 30,
    gems: 10,
  },
};

export function makeAttendanceKey(dateStr, courseId, slotId) {
  return `${dateStr}__${courseId}__${slotId}`;
}

/**
 * Returns all class sessions scheduled for a given dateStr, sorted by startTime.
 */
export function getClassesForDate(courses = [], dateStr) {
  const dayOfWeek = parseLocalDate(dateStr).getDay();
  const sessions = [];
  for (const course of courses) {
    const slots = Array.isArray(course.slots) ? course.slots : [];
    for (const slot of slots) {
      if (Number(slot.dayOfWeek) === dayOfWeek) {
        sessions.push({
          key: makeAttendanceKey(dateStr, course.id, slot.id),
          date: dateStr,
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          color: course.color || 'indigo',
          slotId: slot.id,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room || '',
        });
      }
    }
  }
  return sessions.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
}

/**
 * Calculates attendance percentage, recovery classes needed, or safe skips available.
 */
export function computeCourseAttendanceStats(course, attendanceRecords = []) {
  const basePresent = Math.max(0, Number(course.baselinePresent) || 0);
  const baseAbsent = Math.max(0, Number(course.baselineAbsent) || 0);

  let loggedPresent = 0;
  let loggedAbsent = 0;
  let loggedCancelled = 0;

  for (const rec of attendanceRecords) {
    if (rec.courseId !== course.id) continue;
    if (rec.status === 'present') loggedPresent += 1;
    else if (rec.status === 'absent') loggedAbsent += 1;
    else if (rec.status === 'cancelled') loggedCancelled += 1;
  }

  const present = basePresent + loggedPresent;
  const absent = baseAbsent + loggedAbsent;
  const totalHeld = present + absent;
  const targetPct = Math.min(100, Math.max(1, Number(course.targetAttendance) || 75));
  const target = targetPct / 100;

  const percentage = totalHeld === 0 ? 100 : Math.round((present / totalHeld) * 1000) / 10;
  const isBelowTarget = totalHeld > 0 && percentage < targetPct;

  let classesNeeded = 0;
  let safeSkips = 0;

  if (totalHeld > 0) {
    if (isBelowTarget) {
      if (target >= 1) {
        classesNeeded = Infinity;
      } else {
        classesNeeded = Math.max(0, Math.ceil((target * totalHeld - present) / (1 - target)));
      }
    } else if (target > 0) {
      safeSkips = Math.max(0, Math.floor(present / target - totalHeld));
    }
  }

  return {
    present,
    absent,
    cancelled: loggedCancelled,
    totalHeld,
    targetPct,
    percentage,
    isBelowTarget,
    classesNeeded,
    safeSkips,
  };
}

/**
 * Computes overall attendance summary across all courses.
 */
export function computeOverallAttendance(courses = [], attendanceRecords = []) {
  let totalPresent = 0;
  let totalHeld = 0;
  const atRiskCourses = [];

  for (const course of courses) {
    const stats = computeCourseAttendanceStats(course, attendanceRecords);
    totalPresent += stats.present;
    totalHeld += stats.totalHeld;
    if (stats.isBelowTarget) {
      atRiskCourses.push({ course, stats });
    }
  }

  const overallPct =
    totalHeld === 0 ? 100 : Math.round((totalPresent / totalHeld) * 1000) / 10;

  return {
    totalPresent,
    totalHeld,
    overallPct,
    atRiskCourses,
  };
}

/**
 * Returns unresolved absence records ("remind me when I was absent") newest first.
 */
export function getUnresolvedAbsences(attendanceRecords = [], courses = []) {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  return attendanceRecords
    .filter((rec) => rec.status === 'absent' && !rec.caughtUp)
    .map((rec) => {
      const course = courseMap.get(rec.courseId);
      return {
        ...rec,
        courseCode: course?.code || 'Course',
        courseName: course?.name || 'Class Session',
        color: course?.color || 'rose',
      };
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
