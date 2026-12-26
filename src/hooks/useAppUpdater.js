import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

/* global __APP_VERSION__, __BUILD_STAMP__ */
export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.0';
export const APP_BUILD_STAMP =
  typeof __BUILD_STAMP__ !== 'undefined' ? __BUILD_STAMP__ : '';

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function getCanonicalAppUrl() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * Manages Service Worker updates automatically across desktop & mobile PWAs:
 * - Checks on launch, tab focus/visibility, every 5 minutes, and manually.
 * - Compares live version.json (no-store) with the running build stamp.
 * - Exposes a 1-click applyUpdate() that preserves 100% of localStorage data.
 */
export function useAppUpdater() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState(APP_VERSION);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [dismissed, setDismissed] = useState(false);

  const registrationRef = useRef(null);
  const updateSwRef = useRef(null);

  const fetchRemoteVersion = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    try {
      const base = import.meta.env.BASE_URL || '/';
      const res = await fetch(`${base}version.json?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }, []);

  const checkForUpdates = useCallback(
    async ({ manual = false } = {}) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (manual) setStatusMessage('Offline — connect to check for updates.');
        return false;
      }

      if (manual) {
        setChecking(true);
        setStatusMessage('');
      }

      let found = false;
      try {
        const reg = registrationRef.current;
        if (reg && typeof reg.update === 'function') {
          await reg.update();
          if (reg.waiting) found = true;
        }

        const remote = await fetchRemoteVersion();
        if (remote?.buildStamp && APP_BUILD_STAMP && remote.buildStamp !== APP_BUILD_STAMP) {
          found = true;
          if (remote.version) setLatestVersion(remote.version);
          // Ask the Service Worker again to pick up the new hashed assets
          if (reg && typeof reg.update === 'function') {
            await reg.update();
          }
        }

        if (found) {
          setUpdateAvailable(true);
          setDismissed(false);
          if (manual) setStatusMessage('Update ready! Click Update Now.');
        } else if (manual) {
          setStatusMessage(`You are on the latest version (v${APP_VERSION}).`);
        }
      } catch {
        if (manual) setStatusMessage('Could not check right now. Try again shortly.');
      } finally {
        if (manual) setChecking(false);
      }

      return found;
    },
    [fetchRemoteVersion]
  );

  const applyUpdate = useCallback(async () => {
    setStatusMessage('Updating Cadence…');
    try {
      if (updateSwRef.current) {
        await updateSwRef.current(true);
      }
      const reg = registrationRef.current;
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch {
      // Fallback to direct reload below
    }
    setTimeout(() => {
      window.location.reload();
    }, 300);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setUpdateAvailable(true);
        setDismissed(false);
      },
      onRegisteredSW(_swUrl, registration) {
        registrationRef.current = registration || null;
      },
    });
    updateSwRef.current = updateSW;

    const startupTimer = setTimeout(() => {
      checkForUpdates({ manual: false });
    }, 3000);

    const interval = setInterval(() => {
      checkForUpdates({ manual: false });
    }, UPDATE_CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates({ manual: false });
      }
    };
    const onFocus = () => {
      checkForUpdates({ manual: false });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkForUpdates]);

  return {
    appVersion: APP_VERSION,
    latestVersion,
    updateAvailable: updateAvailable && !dismissed,
    hasPendingUpdate: updateAvailable,
    checking,
    statusMessage,
    applyUpdate,
    checkForUpdates: () => checkForUpdates({ manual: true }),
    dismissBanner: () => setDismissed(true),
  };
}
