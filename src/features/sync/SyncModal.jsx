import { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Link2,
  RotateCcw,
  Share2,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  applyDecodedSyncData,
  buildShareSyncUrl,
  decodeSyncInput,
  downloadBackupJson,
  encodeSyncCode,
} from '../../utils/sync.js';

export function SyncModal({
  isOpen,
  stateSnapshot,
  onClose,
  onRestoreState,
  onLoadSampleData,
  onResetWorkspace,
}) {
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [copiedMode, setCopiedMode] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  if (!isOpen) return null;

  const handleCopyCode = async () => {
    try {
      const code = encodeSyncCode(stateSnapshot);
      await navigator.clipboard.writeText(code);
      setCopiedMode('code');
      setStatusMsg({ type: 'ok', text: 'Sync code copied! Paste it on your phone to sync.' });
      setTimeout(() => setCopiedMode(''), 2000);
    } catch {
      setStatusMsg({ type: 'err', text: 'Could not access clipboard. Use Download JSON instead.' });
    }
  };

  const handleCopyShareLink = async () => {
    try {
      const url = buildShareSyncUrl(stateSnapshot);
      if (navigator.share) {
        await navigator.share({
          title: 'Cadence Sync Snapshot',
          text: 'Open this link on your device to import my Cadence data.',
          url,
        });
        setStatusMsg({ type: 'ok', text: 'Shared sync link!' });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiedMode('link');
      setStatusMsg({ type: 'ok', text: 'Shareable sync link copied to clipboard.' });
      setTimeout(() => setCopiedMode(''), 2000);
    } catch {
      setStatusMsg({ type: 'err', text: 'Sharing cancelled or clipboard unavailable.' });
    }
  };

  const handleImportCode = (e) => {
    e.preventDefault();
    try {
      const decoded = decodeSyncInput(importText);
      const nextState = applyDecodedSyncData(decoded);
      onRestoreState(nextState);
      setImportText('');
      setStatusMsg({ type: 'ok', text: 'Synced! All habits, college data & rewards restored.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message || 'Invalid sync code or JSON.' });
    }
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const decoded = decodeSyncInput(text);
      const nextState = applyDecodedSyncData(decoded);
      onRestoreState(nextState);
      setStatusMsg({ type: 'ok', text: `Imported backup from ${file.name}.` });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message || 'Failed to read backup file.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sync & Share Across Devices"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="accent-btn flex h-9 w-9 items-center justify-center rounded-xl">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Phone Sync, Share &amp; Backup
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Transfer your offline localStorage data between PC and phone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Export / Send */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              1. Send From This Device
            </h4>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
              Copy a sync code/link to send to your phone (WhatsApp, Telegram, AirDrop), or download a backup JSON file.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                {copiedMode === 'code' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedMode === 'code' ? 'Copied Code' : 'Copy Sync Code'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500/50"
              >
                {copiedMode === 'link' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : navigator.share ? (
                  <Share2 className="h-3.5 w-3.5" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>Share Sync Link</span>
              </button>

              <button
                type="button"
                onClick={() => downloadBackupJson(stateSnapshot)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500/50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Backup .json</span>
              </button>
            </div>
          </div>

          {/* Import */}
          <form
            onSubmit={handleImportCode}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4"
          >
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              2. Restore On This Device
            </h4>
            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste CADENCE2:... sync code or backup JSON here..."
              className="mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500/50">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload .json File</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileImport}
                  className="sr-only"
                />
              </label>

              <button
                type="submit"
                disabled={!importText.trim()}
                className="accent-btn rounded-xl px-4 py-1.5 text-xs font-semibold disabled:opacity-45"
              >
                Import &amp; Replace Data
              </button>
            </div>
          </form>

          {statusMsg && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/15 text-rose-600 dark:text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* Workspace Controls */}
          {(onLoadSampleData || onResetWorkspace) && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                3. Workspace Controls
              </h4>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                Try sample data to explore features, or wipe everything to start fresh from the welcome screen.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {onLoadSampleData && (
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSampleData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500/50"
                  >
                    <Database className="h-3.5 w-3.5" />
                    <span>Load Sample Data</span>
                  </button>
                )}

                {onResetWorkspace && !confirmReset && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Start Fresh &amp; Welcome</span>
                  </button>
                )}

                {onResetWorkspace && confirmReset && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-rose-400">
                      Clear all local data?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetWorkspace();
                        onClose();
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      Yes, Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-xs text-zinc-500 dark:text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Phone Home Screen Reminder */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-zinc-950/40 p-3 text-[11px] text-zinc-600 dark:text-zinc-400">
            <strong className="text-zinc-800 dark:text-zinc-200">
              Tip for Phone Install:
            </strong>{' '}
            Publish to GitHub Pages (workflow included in <code>.github/workflows/deploy.yml</code>), open the HTTPS URL on Android Chrome or iOS Safari, and choose <strong>Add to Home Screen</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}
