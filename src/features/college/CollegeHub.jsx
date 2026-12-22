import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  ASSESSMENT_KIND_META,
  COURSE_COLORS,
  computeCourseAttendanceStats,
  computeOverallAttendance,
  getClassesForDate,
  getUnresolvedAbsences,
  makeAttendanceKey,
} from '../../utils/college.js';
import { addDays, diffDays, formatDisplayDate, formatTime12h } from '../../utils/date.js';
import {
  downloadIcsFile,
  generateAssessmentIcs,
  slugifyFilename,
} from '../../utils/ics.js';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CollegeHub({
  todayStr,
  courses,
  attendance,
  assessments,
  onSaveCourse,
  onDeleteCourse,
  onMarkAttendance,
  onMarkAbsenceCaughtUp,
  onAddCatchUpTask,
  onSaveAssessment,
  onToggleAssessmentStatus,
  onDeleteAssessment,
}) {
  const [rollCallDate, setRollCallDate] = useState(todayStr);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [courseColor, setCourseColor] = useState('indigo');
  const [targetAttendance, setTargetAttendance] = useState('75');
  const [baselinePresent, setBaselinePresent] = useState('0');
  const [baselineAbsent, setBaselineAbsent] = useState('0');
  const [slots, setSlots] = useState([
    { id: 's1', dayOfWeek: 1, startTime: '10:00', endTime: '11:00', room: '' },
  ]);

  const [showAsmtForm, setShowAsmtForm] = useState(false);
  const [asmtFilter, setAsmtFilter] = useState('all');
  const [asmtTitle, setAsmtTitle] = useState('');
  const [asmtKind, setAsmtKind] = useState('assignment');
  const [asmtCourseId, setAsmtCourseId] = useState(courses[0]?.id || '');
  const [asmtDueDate, setAsmtDueDate] = useState(addDays(todayStr, 2));
  const [asmtDueTime, setAsmtDueTime] = useState('23:59');
  const [asmtReminder, setAsmtReminder] = useState('18:00');
  const [asmtNotes, setAsmtNotes] = useState('');

  const attendanceByKey = useMemo(() => {
    const map = new Map();
    for (const rec of attendance) {
      map.set(rec.key, rec);
    }
    return map;
  }, [attendance]);

  const overall = useMemo(
    () => computeOverallAttendance(courses, attendance),
    [courses, attendance]
  );

  const unresolvedAbsences = useMemo(
    () => getUnresolvedAbsences(attendance, courses),
    [attendance, courses]
  );

  const rollCallClasses = useMemo(
    () => getClassesForDate(courses, rollCallDate),
    [courses, rollCallDate]
  );

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseCode('');
    setCourseName('');
    setInstructor('');
    setCourseColor('indigo');
    setTargetAttendance('75');
    setBaselinePresent('0');
    setBaselineAbsent('0');
    setSlots([
      {
        id: `slot_${Date.now()}`,
        dayOfWeek: new Date().getDay(),
        startTime: '10:00',
        endTime: '11:00',
        room: '',
      },
    ]);
    setShowCourseForm(false);
  };

  const handleEditCourse = (course) => {
    setEditingCourseId(course.id);
    setCourseCode(course.code || '');
    setCourseName(course.name || '');
    setInstructor(course.instructor || '');
    setCourseColor(course.color || 'indigo');
    setTargetAttendance(String(course.targetAttendance ?? 75));
    setBaselinePresent(String(course.baselinePresent ?? 0));
    setBaselineAbsent(String(course.baselineAbsent ?? 0));
    setSlots(
      course.slots?.length
        ? course.slots.map((s) => ({ ...s }))
        : [{ id: `slot_${Date.now()}`, dayOfWeek: 1, startTime: '10:00', endTime: '11:00', room: '' }]
    );
    setShowCourseForm(true);
  };

  const handleSubmitCourse = (e) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) return;
    onSaveCourse({
      id: editingCourseId,
      code: courseCode.trim().toUpperCase(),
      name: courseName.trim(),
      instructor: instructor.trim(),
      color: courseColor,
      targetAttendance: Math.min(100, Math.max(1, Number(targetAttendance) || 75)),
      baselinePresent: Math.max(0, Number(baselinePresent) || 0),
      baselineAbsent: Math.max(0, Number(baselineAbsent) || 0),
      slots: slots.map((s, idx) => ({
        ...s,
        id: s.id || `slot_${Date.now()}_${idx}`,
        dayOfWeek: Number(s.dayOfWeek),
      })),
    });
    resetCourseForm();
  };

  const handleAddSlotRow = () => {
    setSlots((prev) => [
      ...prev,
      {
        id: `slot_${Date.now()}_${prev.length}`,
        dayOfWeek: 1,
        startTime: '11:00',
        endTime: '12:00',
        room: '',
      },
    ]);
  };

  const handleSubmitAssessment = (e) => {
    e.preventDefault();
    if (!asmtTitle.trim() || !asmtDueDate) return;
    onSaveAssessment({
      title: asmtTitle.trim(),
      kind: asmtKind,
      courseId: asmtCourseId,
      dueDate: asmtDueDate,
      dueTime: asmtDueTime,
      reminderTime: asmtReminder,
      notes: asmtNotes.trim(),
    });
    setAsmtTitle('');
    setAsmtNotes('');
    setShowAsmtForm(false);
  };

  const filteredAssessments = useMemo(() => {
    return assessments
      .filter((a) => (asmtFilter === 'all' ? true : a.kind === asmtFilter))
      .slice()
      .sort((a, b) => {
        const aDone = a.status === 'completed';
        const bDone = b.status === 'completed';
        if (aDone !== bDone) return aDone ? 1 : -1;
        return (a.dueDate || '').localeCompare(b.dueDate || '');
      });
  }, [assessments, asmtFilter]);

  return (
    <div className="space-y-6">
      {/* Top Attendance Health & Absence Reminders */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Overall Attendance
            </span>
            <GraduationCap className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                overall.overallPct >= 75 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {overall.overallPct}%
            </span>
            <span className="text-xs text-zinc-500 tabular-nums">
              ({overall.totalPresent}/{overall.totalHeld} classes)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            {overall.atRiskCourses.length === 0
              ? 'All subjects are safely above target.'
              : `${overall.atRiskCourses.length} subject${
                  overall.atRiskCourses.length > 1 ? 's' : ''
                } below target %`}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Absence Catch-Ups
            </span>
            <AlertCircle
              className={`h-4 w-4 ${
                unresolvedAbsences.length > 0 ? 'text-rose-500' : 'text-emerald-500'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {unresolvedAbsences.length}
            </span>
            <span className="text-xs text-zinc-500">pending review</span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            {unresolvedAbsences.length > 0
              ? 'Review missed lectures to clear reminders.'
              : 'No unreviewed absences right now.'}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Open Academic Deadlines
            </span>
            <BookOpen className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {assessments.filter((a) => a.status !== 'completed').length}
            </span>
            <span className="text-xs text-zinc-500">exams, quizzes &amp; work</span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Synced automatically with your Calendar.
          </p>
        </div>
      </div>

      {/* Absence Watchlist ("Remind me when I was absent") */}
      {unresolvedAbsences.length > 0 && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4">
          <div className="mb-2.5 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-500" />
            <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
              Missed Class Reminders
            </h3>
          </div>
          <div className="space-y-2">
            {unresolvedAbsences.map((abs) => (
              <div
                key={abs.key}
                className="flex flex-col gap-2 rounded-xl border border-rose-500/25 bg-white/80 dark:bg-zinc-950/75 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Absent in {abs.courseCode} — {abs.courseName}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Missed on {formatDisplayDate(abs.date)}
                    {abs.note ? ` · ${abs.note}` : ' · Ask for notes or review slides'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onAddCatchUpTask(
                        `Catch up ${abs.courseCode} notes (${formatDisplayDate(abs.date)})`,
                        todayStr
                      )
                    }
                    className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                  >
                    + Add Study Task
                  </button>
                  <button
                    type="button"
                    onClick={() => onMarkAbsenceCaughtUp(abs.key)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3 w-3" />
                    <span>Mark Caught Up (+10 XP)</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daily Roll Call + Courses Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Daily Schedule Roll Call */}
        <section
          aria-label="Class Roll Call"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 lg:col-span-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Class Schedule &amp; Roll Call
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Mark Present, Absent, or Cancelled for any date
              </p>
            </div>
            <input
              type="date"
              value={rollCallDate}
              onChange={(e) => setRollCallDate(e.target.value || todayStr)}
              aria-label="Roll call date"
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200"
            />
          </div>

          {rollCallClasses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No classes scheduled on {formatDisplayDate(rollCallDate)}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {rollCallClasses.map((cls) => {
                const key = makeAttendanceKey(rollCallDate, cls.courseId, cls.slotId);
                const rec = attendanceByKey.get(key);
                const status = rec?.status || '';
                const colorMeta = COURSE_COLORS[cls.color] || COURSE_COLORS.indigo;

                return (
                  <div
                    key={key}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${colorMeta.pill}`}
                          >
                            {cls.courseCode}
                          </span>
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {cls.courseName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatTime12h(cls.startTime)} – {formatTime12h(cls.endTime)}
                          </span>
                          {cls.room && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {cls.room}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onMarkAttendance({
                            date: rollCallDate,
                            courseId: cls.courseId,
                            slotId: cls.slotId,
                            status: 'present',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                          status === 'present'
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-emerald-500/60 hover:text-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Present</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onMarkAttendance({
                            date: rollCallDate,
                            courseId: cls.courseId,
                            slotId: cls.slotId,
                            status: 'absent',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                          status === 'absent'
                            ? 'border-rose-500 bg-rose-500 text-white'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-rose-500/60 hover:text-rose-400'
                        }`}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Absent</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onMarkAttendance({
                            date: rollCallDate,
                            courseId: cls.courseId,
                            slotId: cls.slotId,
                            status: 'cancelled',
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          status === 'cancelled'
                            ? 'border-zinc-500 bg-zinc-700 text-white'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Cancelled
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Subjects & Attendance Breakdown */}
        <section
          aria-label="Courses & Attendance"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 lg:col-span-7"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Subjects &amp; Attendance Tracker
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Live attendance percentage, safe skips &amp; recovery calculator
              </p>
            </div>
            <button
              type="button"
              onClick={() => (showCourseForm ? resetCourseForm() : setShowCourseForm(true))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-900"
            >
              {showCourseForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showCourseForm ? 'Close' : 'Add Course'}</span>
            </button>
          </div>

          {showCourseForm && (
            <form
              onSubmit={handleSubmitCourse}
              className="mb-4 space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="Code (e.g. CS201)"
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Course Name"
                  className="sm:col-span-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  value={instructor}
                  onChange={(e) => setInstructor(e.target.value)}
                  placeholder="Professor (optional)"
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  Target %
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={targetAttendance}
                    onChange={(e) => setTargetAttendance(e.target.value)}
                    className="w-16 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  Prior Present
                  <input
                    type="number"
                    min="0"
                    value={baselinePresent}
                    onChange={(e) => setBaselinePresent(e.target.value)}
                    className="w-14 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  Prior Absent
                  <input
                    type="number"
                    min="0"
                    value={baselineAbsent}
                    onChange={(e) => setBaselineAbsent(e.target.value)}
                    className="w-14 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-zinc-500">Color:</span>
                {Object.keys(COURSE_COLORS).map((cKey) => (
                  <button
                    key={cKey}
                    type="button"
                    onClick={() => setCourseColor(cKey)}
                    className={`h-5 w-5 rounded-full ${COURSE_COLORS[cKey].dot} ${
                      courseColor === cKey ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-950' : 'opacity-60'
                    }`}
                    aria-label={`Color ${cKey}`}
                  />
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Weekly Class Slots
                  </span>
                  <button
                    type="button"
                    onClick={handleAddSlotRow}
                    className="text-[11px] font-medium text-indigo-400 hover:underline"
                  >
                    + Add Slot
                  </button>
                </div>
                {slots.map((slot, idx) => (
                  <div key={slot.id} className="flex flex-wrap items-center gap-2">
                    <select
                      value={slot.dayOfWeek}
                      onChange={(e) => {
                        const next = [...slots];
                        next[idx] = { ...slot, dayOfWeek: Number(e.target.value) };
                        setSlots(next);
                      }}
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                    >
                      {WEEKDAY_NAMES.map((d, dIdx) => (
                        <option key={d} value={dIdx}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={slot.startTime}
                      onChange={(e) => {
                        const next = [...slots];
                        next[idx] = { ...slot, startTime: e.target.value };
                        setSlots(next);
                      }}
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                    />
                    <input
                      type="time"
                      value={slot.endTime}
                      onChange={(e) => {
                        const next = [...slots];
                        next[idx] = { ...slot, endTime: e.target.value };
                        setSlots(next);
                      }}
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      value={slot.room}
                      placeholder="Room"
                      onChange={(e) => {
                        const next = [...slots];
                        next[idx] = { ...slot, room: e.target.value };
                        setSlots(next);
                      }}
                      className="w-24 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                    />
                    {slots.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSlots(slots.filter((_, i) => i !== idx))}
                        className="text-zinc-400 hover:text-rose-500"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetCourseForm}
                  className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="accent-btn rounded-lg px-4 py-1.5 text-xs font-semibold"
                >
                  {editingCourseId ? 'Update Course' : 'Save Course'}
                </button>
              </div>
            </form>
          )}

          {courses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-8 text-center text-xs text-zinc-500">
              No courses yet. Add your classes to track timetable &amp; attendance.
            </div>
          ) : (
            <div className="space-y-3">
              {courses.map((course) => {
                const stats = computeCourseAttendanceStats(course, attendance);
                const colorMeta = COURSE_COLORS[course.color] || COURSE_COLORS.indigo;

                return (
                  <div
                    key={course.id}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${colorMeta.pill}`}
                          >
                            {course.code}
                          </span>
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {course.name}
                          </h4>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {course.instructor && <span>{course.instructor}</span>}
                          {(course.slots || []).map((s) => (
                            <span key={s.id} className="tabular-nums">
                              {WEEKDAY_NAMES[s.dayOfWeek]} {formatTime12h(s.startTime)}
                              {s.room ? ` (${s.room})` : ''}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            stats.isBelowTarget ? 'text-rose-500' : 'text-emerald-500'
                          }`}
                        >
                          {stats.percentage}%
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEditCourse(course)}
                          aria-label={`Edit ${course.code}`}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(course.id)}
                          aria-label={`Delete ${course.code}`}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          stats.isBelowTarget ? 'bg-rose-500' : colorMeta.bar
                        }`}
                        style={{ width: `${Math.min(100, stats.percentage)}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-zinc-500 tabular-nums">
                        {stats.present} present &middot; {stats.absent} absent &middot; Target{' '}
                        {stats.targetPct}%
                      </span>
                      {stats.totalHeld > 0 && (
                        <span
                          className={
                            stats.isBelowTarget
                              ? 'font-medium text-rose-500'
                              : 'font-medium text-emerald-500'
                          }
                        >
                          {stats.isBelowTarget
                            ? stats.classesNeeded === Infinity
                              ? 'Target 100% unreachable after absence'
                              : `Attend next ${stats.classesNeeded} in a row to reach ${stats.targetPct}%`
                            : `Safe to miss ${stats.safeSkips} class${
                                stats.safeSkips === 1 ? '' : 'es'
                              }`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Exams, Assessments, Quizzes & Assignments */}
      <section
        aria-label="Exams, Quizzes & Assignments"
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Exams, Assessments, Quizzes &amp; Assignments
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Track academic deadlines, get reminders, and earn bonus XP on completion
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAsmtForm((v) => !v)}
            className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
          >
            {showAsmtForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{showAsmtForm ? 'Close' : 'Add Academic Work'}</span>
          </button>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'exam', label: 'Exams' },
            { id: 'assessment', label: 'Assessments' },
            { id: 'quiz', label: 'Quizzes' },
            { id: 'assignment', label: 'Assignments' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAsmtFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                asmtFilter === tab.id
                  ? 'accent-btn'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {showAsmtForm && (
          <form
            onSubmit={handleSubmitAssessment}
            className="mb-4 space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={asmtTitle}
                onChange={(e) => setAsmtTitle(e.target.value)}
                placeholder="Title (e.g., OS Midterm Exam, Quiz 4)"
                className="sm:col-span-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-sm"
              />
              <select
                value={asmtKind}
                onChange={(e) => setAsmtKind(e.target.value)}
                aria-label="Academic item type"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
              >
                <option value="exam">Exam (+50 XP)</option>
                <option value="assessment">Assessment (+40 XP)</option>
                <option value="quiz">Quiz (+30 XP)</option>
                <option value="assignment">Assignment (+30 XP)</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <select
                value={asmtCourseId}
                onChange={(e) => setAsmtCourseId(e.target.value)}
                aria-label="Course"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
              >
                <option value="">General / No Course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={asmtDueDate}
                onChange={(e) => setAsmtDueDate(e.target.value)}
                aria-label="Due date"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
              />
              <input
                type="time"
                value={asmtDueTime}
                onChange={(e) => setAsmtDueTime(e.target.value)}
                aria-label="Due time"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
              />
              <input
                type="time"
                value={asmtReminder}
                onChange={(e) => setAsmtReminder(e.target.value)}
                aria-label="Reminder time"
                title="Reminder time"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={asmtNotes}
                onChange={(e) => setAsmtNotes(e.target.value)}
                placeholder="Syllabus, room, or submission notes (optional)"
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="accent-btn rounded-lg px-4 py-1.5 text-xs font-semibold"
              >
                Save Deadline
              </button>
            </div>
          </form>
        )}

        {filteredAssessments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-8 text-center text-xs text-zinc-500">
            No items in this category yet.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredAssessments.map((item) => {
              const meta =
                ASSESSMENT_KIND_META[item.kind] || ASSESSMENT_KIND_META.assignment;
              const course = courseMap.get(item.courseId);
              const isDone = item.status === 'completed';
              const daysLeft = diffDays(todayStr, item.dueDate);

              let countdownText = formatDisplayDate(item.dueDate);
              if (daysLeft < 0) countdownText = `Overdue (${Math.abs(daysLeft)}d)`;
              else if (daysLeft === 0) countdownText = 'Due Today';
              else if (daysLeft === 1) countdownText = 'Tomorrow';
              else if (daysLeft <= 7) countdownText = `In ${daysLeft} days`;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleAssessmentStatus(item.id)}
                      aria-label={`Toggle completion for ${item.title}`}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        isDone
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-zinc-400 dark:border-zinc-600 hover:border-indigo-400'
                      }`}
                    >
                      {isDone && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                        {course && (
                          <span className="rounded bg-zinc-200/80 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                            {course.code}
                          </span>
                        )}
                        <span
                          className={`text-sm font-medium ${
                            isDone
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        <span
                          className={
                            !isDone && daysLeft <= 1
                              ? 'font-semibold text-amber-500'
                              : ''
                          }
                        >
                          {countdownText}
                          {item.dueTime ? ` · ${formatTime12h(item.dueTime)}` : ''}
                        </span>
                        {item.notes && <span>&middot; {item.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsFile(
                          `${item.kind}-${slugifyFilename(item.title)}.ics`,
                          generateAssessmentIcs(item, course?.code)
                        )
                      }
                      title="Export to Calendar (.ics)"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:border-indigo-500/50 hover:text-indigo-400"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>.ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAssessment(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
