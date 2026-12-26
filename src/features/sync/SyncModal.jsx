import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  SYNC_PROTOCOL_VERSION,
  clearPairHashFromUrl,
  formatOtpDisplay,
  normalizeOtp,
  startHostPairingSession,
  startReceiverPairingSession,
  summarizeSyncData,
} from '../../utils/p2pSync.js';
import {
  applyDecodedSyncData,
  applyMergedSyncData,
  buildDirectQrSyncUrl,
  decodeSyncInput,
  downloadBackupJson,
  encodeSyncCode,
  formatMergeSummaryMessage,
} from '../../utils/sync.js';

function formatCountdown(msRemaining) {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function SyncModal({
  isOpen,
  initialMode = 'share',
  incomingPair = null,
  stateSnapshot,
  onClose,
  onRestoreState,
  onLoadSampleData,
  onResetWorkspace,
}) {
  const [mode, setMode] = useState(initialMode); // 'share' | 'receive' | 'backup'
  const [statusMsg, setStatusMsg] = useState(null);

  // Host (Share OTP / QR) state
  const hostSessionRef = useRef(null);
  const [hostState, setHostState] = useState('idle'); // 'idle'|'starting'|'waiting'|'approval'|'sending'|'done'|'expired'|'error'
  const [hostInfo, setHostInfo] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrKind, setQrKind] = useState('pair'); // 'direct' | 'pair'
  const [remainingMs, setRemainingMs] = useState(0);
  const [pendingApproval, setPendingApproval] = useState(null);
  const [copiedOtp, setCopiedOtp] = useState(false);

  // Receiver (Enter OTP / QR scan) state
  const receiverSessionRef = useRef(null);
  const [otpInput, setOtpInput] = useState('');
  const [receiverState, setReceiverState] = useState('idle'); // 'idle'|'connecting'|'preview'|'done'|'error'
  const [receiverStatusText, setReceiverStatusText] = useState('');
  const [receivedPayload, setReceivedPayload] = useState(null);
  const ackFnRef = useRef(null);

  // Backup fallback state
  const [importText, setImportText] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const stopHost = useCallback(() => {
    hostSessionRef.current?.destroy?.();
    hostSessionRef.current = null;
    setPendingApproval(null);
  }, []);

  const stopReceiver = useCallback(() => {
    receiverSessionRef.current?.destroy?.();
    receiverSessionRef.current = null;
    ackFnRef.current = null;
  }, []);

  const handleCloseAll = useCallback(() => {
    stopHost();
    stopReceiver();
    setConfirmReset(false);
    clearPairHashFromUrl();
    onClose();
  }, [stopHost, stopReceiver, onClose]);

  const launchHostSession = useCallback(async () => {
    stopHost();
    setStatusMsg(null);
    setQrDataUrl('');
    setHostInfo(null);
    setHostState('starting');

    // Generate instant offline Direct QR immediately when workspace fits in a QR code
    try {
      const directUrl = await buildDirectQrSyncUrl(stateSnapshot);
      if (directUrl) {
        const QRCode = (await import('qrcode')).default;
        const dataUrl = await QRCode.toDataURL(directUrl, {
          width: 240,
          margin: 2,
          errorCorrectionLevel: 'L',
          color: { dark: '#09090b', light: '#ffffff' },
        });
        setQrKind('direct');
        setQrDataUrl(dataUrl);
      } else {
        setQrKind('pair');
      }
    } catch {
      setQrKind('pair');
    }

    try {
      const session = await startHostPairingSession({
        stateSnapshot,
        onReady: async (info) => {
          setHostInfo(info);
          setRemainingMs(Math.max(0, info.expiresAt - Date.now()));
          setHostState('waiting');
          // Only overwrite QR with Live Pairing QR if snapshot didn't fit in Direct QR
          const directUrl = await buildDirectQrSyncUrl(stateSnapshot);
          if (!directUrl) {
            try {
              const QRCode = (await import('qrcode')).default;
              const dataUrl = await QRCode.toDataURL(info.pairUrl, {
                width: 240,
                margin: 2,
                errorCorrectionLevel: 'M',
                color: { dark: '#09090b', light: '#ffffff' },
              });
              setQrKind('pair');
              setQrDataUrl(dataUrl);
            } catch {
              // Still works with 6-digit OTP even if QR fails
            }
          }
        },
        onPeerWaitingApproval: (approval) => {
          setPendingApproval(approval);
          setHostState('approval');
        },
        onSending: () => {
          setPendingApproval(null);
          setHostState('sending');
        },
        onComplete: () => {
          setHostState('done');
          setStatusMsg({
            type: 'ok',
            text: 'Synced to Device 2! Pairing session closed automatically.',
          });
        },
        onExpired: () => {
          setHostState('expired');
          setPendingApproval(null);
        },
        onError: (msg) => {
          setHostState('error');
          setStatusMsg({ type: 'err', text: msg });
        },
      });
      hostSessionRef.current = session;
    } catch {
      setHostState('error');
      setStatusMsg({
        type: 'err',
        text: 'Unable to start OTP/QR session. Try the Backup (.json) tab.',
      });
    }
  }, [stateSnapshot, stopHost]);

  const launchReceiverSession = useCallback(
    async (otp, token = '', brokerIndex = null) => {
      const clean = normalizeOtp(otp);
      if (clean.length !== 6) {
        setStatusMsg({ type: 'err', text: 'Enter a valid 6-digit OTP code.' });
        return;
      }

      stopReceiver();
      setStatusMsg(null);
      setReceivedPayload(null);
      setReceiverState('connecting');
      setReceiverStatusText('Connecting to paired device…');

      try {
        const session = await startReceiverPairingSession({
          otp: clean,
          token,
          brokerIndex,
          onStatus: (text) => setReceiverStatusText(text),
          onPayload: (payload, acknowledge) => {
            ackFnRef.current = acknowledge;
            setReceivedPayload(payload);
            setReceiverState('preview');
            setReceiverStatusText('Snapshot received! Review and accept below.');
          },
          onError: (errText) => {
            setReceiverState('error');
            setStatusMsg({ type: 'err', text: errText });
          },
        });
        receiverSessionRef.current = session;
      } catch {
        setReceiverState('error');
        setStatusMsg({
          type: 'err',
          text: 'Could not connect to peer. Try again or use Backup (.json).',
        });
      }
    },
    [stopReceiver]
  );

  // Initialize modal state on open
  useEffect(() => {
    if (!isOpen) {
      stopHost();
      stopReceiver();
      return;
    }

    setStatusMsg(null);
    setConfirmReset(false);

    if (incomingPair?.otp) {
      setMode('receive');
      setOtpInput(incomingPair.otp);
      launchReceiverSession(
        incomingPair.otp,
        incomingPair.token || '',
        incomingPair.brokerIndex ?? null
      );
      return;
    }

    setMode(initialMode || 'share');
    if ((initialMode || 'share') === 'share') {
      launchHostSession();
    }
  }, [isOpen, initialMode, incomingPair]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown timer for active OTP
  useEffect(() => {
    if (!isOpen || mode !== 'share' || !hostInfo?.expiresAt) return;
    if (hostState !== 'waiting' && hostState !== 'approval') return;
    const timer = setInterval(() => {
      setRemainingMs(Math.max(0, hostInfo.expiresAt - Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, mode, hostInfo, hostState]);

  const handleSwitchMode = (nextMode) => {
    if (nextMode === mode) return;
    setStatusMsg(null);
    setMode(nextMode);
    if (nextMode === 'share') {
      stopReceiver();
      launchHostSession();
    } else if (nextMode === 'receive') {
      stopHost();
      setReceiverState('idle');
      setReceivedPayload(null);
    } else {
      stopHost();
      stopReceiver();
    }
  };

  const handleAcceptReceived = (strategy = 'merge') => {
    if (!receivedPayload?.data) return;
    let message;
    if (strategy === 'merge') {
      const { state: mergedState, summary } = applyMergedSyncData(
        stateSnapshot,
        receivedPayload.data
      );
      onRestoreState(mergedState);
      message = formatMergeSummaryMessage(summary);
    } else {
      const nextState = applyDecodedSyncData(receivedPayload.data);
      onRestoreState(nextState);
      message = 'Replaced all local data with the incoming snapshot.';
    }
    ackFnRef.current?.();
    ackFnRef.current = null;
    clearPairHashFromUrl();
    setReceiverState('done');
    setReceivedPayload(null);
    setStatusMsg({ type: 'ok', text: message });
  };

  const handleCopyOtp = async () => {
    if (!hostInfo?.otp) return;
    try {
      await navigator.clipboard.writeText(hostInfo.otp);
      setCopiedOtp(true);
      setTimeout(() => setCopiedOtp(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCopyCode = async () => {
    try {
      const code = encodeSyncCode(stateSnapshot);
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setStatusMsg({ type: 'ok', text: 'Offline sync code copied.' });
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setStatusMsg({ type: 'err', text: 'Clipboard blocked. Use Backup .json instead.' });
    }
  };

  const handleImportCode = (e, strategy = 'merge') => {
    e?.preventDefault?.();
    try {
      const decoded = decodeSyncInput(importText);
      if (strategy === 'merge') {
        const { state: mergedState, summary } = applyMergedSyncData(stateSnapshot, decoded);
        onRestoreState(mergedState);
        setStatusMsg({ type: 'ok', text: formatMergeSummaryMessage(summary) });
      } else {
        const nextState = applyDecodedSyncData(decoded);
        onRestoreState(nextState);
        setStatusMsg({ type: 'ok', text: 'Backup replaced local data successfully.' });
      }
      setImportText('');
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message || 'Invalid backup code or JSON.' });
    }
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const decoded = decodeSyncInput(text);
      const { state: mergedState, summary } = applyMergedSyncData(stateSnapshot, decoded);
      onRestoreState(mergedState);
      setStatusMsg({
        type: 'ok',
        text: `${file.name}: ${formatMergeSummaryMessage(summary)}`,
      });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message || 'Failed to read backup file.' });
    } finally {
      e.target.value = '';
    }
  };

  if (!isOpen) return null;

  const previewCounts = receivedPayload?.data
    ? summarizeSyncData(receivedPayload.data)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pair & Sync Devices"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={handleCloseAll}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="accent-btn flex h-9 w-9 items-center justify-center rounded-xl">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-50">
                <span>2-Device Sync (OTP &amp; QR)</span>
                <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono font-medium text-zinc-500 dark:text-zinc-400">
                  {SYNC_PROTOCOL_VERSION}
                </span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                End-to-end encrypted &middot; works on Wi-Fi &amp; mobile data (max 2 devices)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Close sync modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 p-1">
          {[
            { id: 'share', label: 'Show OTP / QR' },
            { id: 'receive', label: 'Enter OTP' },
            { id: 'backup', label: 'File Backup' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSwitchMode(tab.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === tab.id
                  ? 'accent-btn shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* SHARE (HOST OTP + QR) */}
        {mode === 'share' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4 text-center">
              <div className="mb-3 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {hostState === 'approval' || hostState === 'sending' || hostState === 'done'
                    ? '2 / 2 devices paired'
                    : '1 / 2 devices ready'}
                </span>
                {hostInfo && (hostState === 'waiting' || hostState === 'approval') && (
                  <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                    Expires in {formatCountdown(remainingMs)}
                  </span>
                )}
              </div>

              {hostState === 'starting' && (
                <div className="flex flex-col items-center gap-2 py-10 text-xs text-zinc-500">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                  <span>Generating secure 6-digit OTP &amp; QR code…</span>
                </div>
              )}

              {(hostState === 'waiting' || hostState === 'approval') && hostInfo && (
                <div className="space-y-3">
                  {qrDataUrl && (
                    <div className="mx-auto inline-block rounded-2xl bg-white p-2.5 shadow-md">
                      <img
                        src={qrDataUrl}
                        alt="Scan to sync Cadence on another device"
                        className="h-44 w-44"
                      />
                    </div>
                  )}

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      6-Digit Pairing OTP
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-2">
                      <span className="font-mono text-3xl font-bold tracking-[0.2em] text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {formatOtpDisplay(hostInfo.otp)}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyOtp}
                        title="Copy OTP"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        {copiedOtp ? (
                          <Check className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {hostState === 'waiting' && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {qrKind === 'direct'
                        ? 'Scan the instant offline QR with your phone camera (no relay needed!), or enter the 6-digit OTP via Sync → Enter OTP.'
                        : 'Scan the QR code with your phone camera, or tap Sync → Enter OTP on the other device.'}
                    </p>
                  )}

                  {hostState === 'approval' && pendingApproval && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-left">
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                        Device 2 connected using this OTP!
                      </p>
                      <p className="mt-0.5 text-[11px] text-amber-700/90 dark:text-amber-200/80">
                        Confirm to send your snapshot directly (this session is locked to 2 devices).
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={pendingApproval.approveSend}
                          className="accent-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                        >
                          Send Data Now
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            pendingApproval.reject();
                            setHostState('waiting');
                            setPendingApproval(null);
                          }}
                          className="rounded-lg border border-zinc-400/50 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {hostState === 'sending' && (
                <div className="flex flex-col items-center gap-2 py-8 text-xs text-zinc-400">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                  <span>Sending data directly to paired device…</span>
                </div>
              )}

              {hostState === 'done' && (
                <div className="flex flex-col items-center gap-2 py-8">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <Check className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Data Sent &amp; Session Closed
                  </p>
                  <button
                    type="button"
                    onClick={launchHostSession}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Generate New OTP</span>
                  </button>
                </div>
              )}

              {(hostState === 'expired' || hostState === 'error') && (
                <div className="flex flex-col items-center gap-3 py-4">
                  {qrKind === 'direct' && qrDataUrl && (
                    <div className="space-y-1.5">
                      <div className="mx-auto inline-block rounded-2xl bg-white p-2.5 shadow-md">
                        <img
                          src={qrDataUrl}
                          alt="Instant offline QR code to sync Cadence"
                          className="h-44 w-44"
                        />
                      </div>
                      <p className="text-[11px] text-emerald-400">
                        Instant offline QR still works — scan with your phone camera!
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {hostState === 'expired'
                      ? 'This OTP code expired after 5 minutes.'
                      : 'Live OTP relay unavailable right now.'}
                  </p>
                  <button
                    type="button"
                    onClick={launchHostSession}
                    className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate OTP &amp; QR</span>
                  </button>
                </div>
              )}
            </div>

            {(hostState === 'waiting' || hostState === 'approval') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={launchHostSession}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>New Code</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* RECEIVE (ENTER 6-DIGIT OTP) */}
        {mode === 'receive' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4">
              {receiverState !== 'preview' && receiverState !== 'done' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    launchReceiverSession(otpInput, '');
                  }}
                  className="space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    <Smartphone className="h-4 w-4 text-indigo-400" />
                    <span>Enter the 6-digit OTP shown on the other device</span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={7}
                    value={otpInput}
                    onChange={(e) => setOtpInput(normalizeOtp(e.target.value))}
                    placeholder="e.g. 482913"
                    aria-label="6-digit pairing OTP"
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.25em] text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      normalizeOtp(otpInput).length !== 6 || receiverState === 'connecting'
                    }
                    className="accent-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-45"
                  >
                    {receiverState === 'connecting' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{receiverStatusText || 'Connecting…'}</span>
                      </>
                    ) : (
                      <span>Connect &amp; Receive Data</span>
                    )}
                  </button>
                </form>
              )}

              {receiverState === 'preview' && previewCounts && (
                <div className="space-y-3 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Snapshot Ready to Import
                    </h4>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {previewCounts.habits} habits &middot; {previewCounts.tasks} tasks &middot;{' '}
                      {previewCounts.events} events/reminders &middot; {previewCounts.courses} courses &middot;{' '}
                      {previewCounts.assessments} deadlines
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAcceptReceived('merge')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Smart Merge (Keep Both)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAcceptReceived('replace')}
                      className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500/50"
                    >
                      Replace All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopReceiver();
                        clearPairHashFromUrl();
                        setReceivedPayload(null);
                        setReceiverState('idle');
                      }}
                      className="rounded-xl px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Smart Merge keeps new habits, tasks, reminders, classes, and XP from both devices without overwriting.
                  </p>
                </div>
              )}

              {receiverState === 'done' && (
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <Check className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Devices Synced!
                  </p>
                  <button
                    type="button"
                    onClick={handleCloseAll}
                    className="accent-btn mt-1 rounded-xl px-4 py-1.5 text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* BACKUP & WORKSPACE CONTROLS (Offline Fallback) */}
        {mode === 'backup' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Offline File Backup
              </h4>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                If both devices are offline or a firewall blocks direct OTP pairing, export or import a `.json` backup.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadBackupJson(stateSnapshot)}
                  className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Backup .json</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy Code</span>
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Merge .json</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileImport}
                    className="sr-only"
                  />
                </label>
              </div>
              <form onSubmit={(e) => handleImportCode(e, 'merge')} className="mt-3 space-y-2">
                <textarea
                  rows={2}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Or paste CADENCE2:... backup code here..."
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
                />
                {importText.trim() && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Smart Merge Code
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleImportCode(e, 'replace')}
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Replace All
                    </button>
                  </div>
                )}
              </form>
            </div>

            {(onLoadSampleData || onResetWorkspace) && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Workspace Controls
                </h4>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {onLoadSampleData && (
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSampleData();
                        setConfirmReset(false);
                        handleCloseAll();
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
                          handleCloseAll();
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
          </div>
        )}

        {statusMsg && (
          <div
            className={`mt-4 rounded-xl border px-3 py-2 text-xs font-medium ${
              statusMsg.type === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'border-rose-500/35 bg-rose-500/15 text-rose-600 dark:text-rose-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </div>
    </div>
  );
}
