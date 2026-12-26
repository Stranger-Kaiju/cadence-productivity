import { STORAGE_KEYS, exportAllState, importAllState } from './storage.js';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function createSyncPayload(state) {
  return {
    app: 'cadence-pwa',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: exportAllState(state),
  };
}

export function encodeSyncCode(state) {
  const json = JSON.stringify(createSyncPayload(state));
  return `CADENCE2:${utf8ToBase64(json)}`;
}

export function decodeSyncInput(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) throw new Error('Sync data is empty.');

  let parsed;
  if (trimmed.startsWith('CADENCE2:')) {
    const json = base64ToUtf8(trimmed.slice('CADENCE2:'.length));
    parsed = JSON.parse(json);
  } else {
    parsed = JSON.parse(trimmed);
  }

  if (!parsed || parsed.app !== 'cadence-pwa' || !parsed.data) {
    throw new Error('Unrecognized Cadence backup format.');
  }

  return parsed.data;
}

export function applyDecodedSyncData(data) {
  return importAllState(data);
}

function uniqueSortedStrings(a = [], b = []) {
  return Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])).sort();
}

function pickNewerRecord(localItem, incomingItem, tieBreaker) {
  const lt = localItem?.updatedAt || '';
  const it = incomingItem?.updatedAt || '';
  if (lt && it && lt !== it) {
    return lt > it ? localItem : incomingItem;
  }
  if (it && !lt) return incomingItem;
  if (lt && !it) return localItem;
  return tieBreaker ? tieBreaker(localItem, incomingItem) : incomingItem;
}

function sumAwardedField(awardedKeys = {}, field) {
  let total = 0;
  for (const entry of Object.values(awardedKeys || {})) {
    total += Number(entry?.[field]) || 0;
  }
  return total;
}

function mergeHabitRecord(localHabit, incomingHabit) {
  const base = pickNewerRecord(localHabit, incomingHabit, (_l, inc) => inc);
  if (base.type === 'quit' || (localHabit.type === 'quit' && incomingHabit.type === 'quit')) {
    const relapsedDates = uniqueSortedStrings(localHabit.relapsedDates, incomingHabit.relapsedDates);
    const lRel = localHabit.lastRelapsedDate || '';
    const iRel = incomingHabit.lastRelapsedDate || '';
    const lastRelapsedDate = lRel >= iRel ? (lRel || null) : iRel;

    let streakStartDate = localHabit.streakStartDate || incomingHabit.streakStartDate;
    if (lRel > iRel) {
      streakStartDate = localHabit.streakStartDate;
    } else if (iRel > lRel) {
      streakStartDate = incomingHabit.streakStartDate;
    } else if (localHabit.streakStartDate && incomingHabit.streakStartDate) {
      streakStartDate =
        localHabit.streakStartDate <= incomingHabit.streakStartDate
          ? localHabit.streakStartDate
          : incomingHabit.streakStartDate;
    }

    return {
      ...base,
      relapsedDates,
      lastRelapsedDate,
      streakStartDate,
      longestStreak: Math.max(localHabit.longestStreak || 0, incomingHabit.longestStreak || 0),
    };
  }

  return {
    ...base,
    completedDates: uniqueSortedStrings(localHabit.completedDates, incomingHabit.completedDates),
    frozenDates: uniqueSortedStrings(localHabit.frozenDates, incomingHabit.frozenDates),
    longestStreak: Math.max(localHabit.longestStreak || 0, incomingHabit.longestStreak || 0),
  };
}

function mergeByKey(localList = [], incomingList = [], keyFn, mergeFn) {
  const map = new Map();
  for (const item of Array.isArray(localList) ? localList : []) {
    const k = keyFn(item);
    if (k !== undefined && k !== null && k !== '') map.set(k, item);
  }
  let added = 0;
  for (const inc of Array.isArray(incomingList) ? incomingList : []) {
    const k = keyFn(inc);
    if (k === undefined || k === null || k === '') continue;
    if (!map.has(k)) {
      map.set(k, inc);
      added += 1;
    } else {
      map.set(k, mergeFn(map.get(k), inc));
    }
  }
  return { items: Array.from(map.values()), added };
}

function mergeCourseRecord(localCourse, incomingCourse) {
  const base = pickNewerRecord(localCourse, incomingCourse);
  const mergedSlots = mergeByKey(
    localCourse.slots || [],
    incomingCourse.slots || [],
    (s) => s.id,
    (l, inc) => pickNewerRecord(l, inc)
  );
  return {
    ...base,
    slots: mergedSlots.items,
  };
}

function mergeRewards(localRewards = {}, incomingRewards = {}) {
  const localKeys = localRewards.awardedKeys || {};
  const incomingKeys = incomingRewards.awardedKeys || {};
  const mergedKeys = { ...localKeys, ...incomingKeys };

  const localBaseXp = Math.max(0, (localRewards.xp || 0) - sumAwardedField(localKeys, 'xp'));
  const incomingBaseXp = Math.max(0, (incomingRewards.xp || 0) - sumAwardedField(incomingKeys, 'xp'));
  const xp = Math.max(localBaseXp, incomingBaseXp) + sumAwardedField(mergedKeys, 'xp');

  const localBaseGems = Math.max(0, (localRewards.gems || 0) - sumAwardedField(localKeys, 'gems'));
  const incomingBaseGems = Math.max(0, (incomingRewards.gems || 0) - sumAwardedField(incomingKeys, 'gems'));
  const gems = Math.max(localBaseGems, incomingBaseGems) + sumAwardedField(mergedKeys, 'gems');

  return {
    ...localRewards,
    xp,
    gems,
    streakFreezes: Math.max(localRewards.streakFreezes || 0, incomingRewards.streakFreezes || 0),
    activeTheme: localRewards.activeTheme || incomingRewards.activeTheme || 'indigo',
    unlockedThemes: uniqueSortedStrings(
      localRewards.unlockedThemes || ['indigo'],
      incomingRewards.unlockedThemes || ['indigo']
    ),
    activeTitle: localRewards.activeTitle || incomingRewards.activeTitle || 'Focused Builder',
    unlockedTitles: uniqueSortedStrings(
      localRewards.unlockedTitles || ['Focused Builder'],
      incomingRewards.unlockedTitles || ['Focused Builder']
    ),
    awardedKeys: mergedKeys,
    unlockedBadges: uniqueSortedStrings(
      localRewards.unlockedBadges || [],
      incomingRewards.unlockedBadges || []
    ),
  };
}

/**
 * Pure two-way Smart Merge combining new items and streak history from both devices
 * without overwriting entries that only exist on one device.
 */
export function mergeWorkspaceStates(localState, incomingData) {
  const habitsRes = mergeByKey(
    localState.habits,
    incomingData.habits,
    (h) => h.id,
    mergeHabitRecord
  );

  const tasksRes = mergeByKey(
    localState.tasks,
    incomingData.tasks,
    (t) => t.id,
    (l, inc) => {
      const picked = pickNewerRecord(l, inc, (a, b) => ({
        ...b,
        completed: Boolean(a.completed || b.completed),
      }));
      return picked;
    }
  );

  const eventsRes = mergeByKey(
    localState.events,
    incomingData.events,
    (e) => e.id,
    (l, inc) => pickNewerRecord(l, inc)
  );

  const coursesRes = mergeByKey(
    localState.courses,
    incomingData.courses,
    (c) => c.id,
    mergeCourseRecord
  );

  const attendanceRes = mergeByKey(
    localState.attendance,
    incomingData.attendance,
    (r) => r.key,
    (l, inc) => {
      const picked = pickNewerRecord(l, inc);
      if (picked.status === 'absent' && l.status === 'absent' && inc.status === 'absent') {
        return { ...picked, caughtUp: Boolean(l.caughtUp || inc.caughtUp) };
      }
      return picked;
    }
  );

  const assessmentsRes = mergeByKey(
    localState.assessments,
    incomingData.assessments,
    (a) => a.id,
    (l, inc) =>
      pickNewerRecord(l, inc, (a, b) =>
        a.status === 'completed' || b.status === 'completed'
          ? { ...b, status: 'completed' }
          : b
      )
  );

  const rewards = mergeRewards(localState.rewards, incomingData.rewards);
  const localPrefs = localState.prefs || {};
  const incPrefs = incomingData.prefs || {};
  const prefs = {
    ...incPrefs,
    ...localPrefs,
    userName: localPrefs.userName || incPrefs.userName || '',
    onboardingCompleted: true,
  };

  const summary = {
    addedHabits: habitsRes.added,
    addedTasks: tasksRes.added,
    addedEvents: eventsRes.added,
    addedCourses: coursesRes.added,
    addedAttendance: attendanceRes.added,
    addedAssessments: assessmentsRes.added,
    totalAdded:
      habitsRes.added +
      tasksRes.added +
      eventsRes.added +
      coursesRes.added +
      attendanceRes.added +
      assessmentsRes.added,
  };

  return {
    merged: {
      habits: habitsRes.items,
      tasks: tasksRes.items,
      events: eventsRes.items,
      courses: coursesRes.items,
      attendance: attendanceRes.items,
      assessments: assessmentsRes.items,
      rewards,
      prefs,
    },
    summary,
  };
}

export function applyMergedSyncData(localState, incomingData) {
  const { merged, summary } = mergeWorkspaceStates(localState, incomingData);
  const saved = importAllState(merged);
  return { state: saved, summary };
}

export function formatMergeSummaryMessage(summary) {
  if (!summary) return 'Merged successfully!';
  const parts = [];
  if (summary.addedHabits) parts.push(`${summary.addedHabits} habit${summary.addedHabits > 1 ? 's' : ''}`);
  if (summary.addedTasks) parts.push(`${summary.addedTasks} task${summary.addedTasks > 1 ? 's' : ''}`);
  if (summary.addedEvents) parts.push(`${summary.addedEvents} event/reminder${summary.addedEvents > 1 ? 's' : ''}`);
  if (summary.addedCourses) parts.push(`${summary.addedCourses} course${summary.addedCourses > 1 ? 's' : ''}`);
  if (summary.addedAttendance) parts.push(`${summary.addedAttendance} attendance log${summary.addedAttendance > 1 ? 's' : ''}`);
  if (summary.addedAssessments) parts.push(`${summary.addedAssessments} deadline${summary.addedAssessments > 1 ? 's' : ''}`);
  if (parts.length === 0) {
    return 'Smart merged! Streaks, progress & existing entries combined (no brand-new items added).';
  }
  return `Smart merged! Added ${parts.join(', ')} while keeping your existing entries.`;
}

export function downloadBackupJson(state) {
  const payload = JSON.stringify(createSyncPayload(state), null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `cadence-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildShareSyncUrl(state) {
  const code = encodeSyncCode(state);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encodeURIComponent(code)}`;
}

export function clearSyncHashFromUrl() {
  if (
    typeof window !== 'undefined' &&
    (window.location.hash.startsWith('#sync=') || window.location.hash.startsWith('#syncz='))
  ) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

function bytesToBase64Url(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Compresses the workspace snapshot into a compact #syncz=... URL hash suitable for
 * offline Direct QR codes (returns null if the snapshot is too large for a scannable QR).
 */
export async function buildDirectQrSyncUrl(state, maxUrlChars = 1950) {
  if (typeof CompressionStream === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  try {
    const payload = JSON.stringify(createSyncPayload(state));
    const rawBytes = new TextEncoder().encode(payload);
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const gzBuf = await new Response(cs.readable).arrayBuffer();
    const encoded = bytesToBase64Url(new Uint8Array(gzBuf));
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}#syncz=${encoded}`;
    return url.length <= maxUrlChars ? url : null;
  } catch {
    return null;
  }
}

export async function decodeDirectQrSyncHash(hashStr) {
  if (!hashStr || !hashStr.startsWith('#syncz=')) {
    throw new Error('Invalid direct QR sync link.');
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support gzip QR decompression.');
  }
  const b64u = decodeURIComponent(hashStr.slice('#syncz='.length));
  const gzBytes = base64UrlToBytes(b64u);
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(gzBytes);
  writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  const json = new TextDecoder().decode(outBuf);
  const parsed = JSON.parse(json);
  if (!parsed || parsed.app !== 'cadence-pwa' || !parsed.data) {
    throw new Error('Unrecognized Cadence QR backup format.');
  }
  return parsed.data;
}

export { STORAGE_KEYS };
