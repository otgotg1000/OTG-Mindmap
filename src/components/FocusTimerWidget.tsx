import React, { useEffect, useRef, useState } from 'react';
import { IconClock, IconClose, IconPlay } from './Icons';

interface FocusTimerWidgetProps {
  linkedNodeText: string;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const PRESETS = [
  { id: 'focus', label: '25m Focus', seconds: 25 * 60 },
  { id: 'brainstorm', label: '10m Sprint', seconds: 10 * 60 },
  { id: 'break', label: '5m Break', seconds: 5 * 60 },
];

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

export const FocusTimerWidget: React.FC<FocusTimerWidgetProps> = ({
  linkedNodeText,
  onNotify,
  onClose,
}) => {
  const [presetId, setPresetId] = useState('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const notifiedDoneRef = useRef(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (!notifiedDoneRef.current) {
            notifiedDoneRef.current = true;
            playCompletionChime();
            onNotify('Focus timer completed!');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [onNotify, running]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )}`;

  const handleSelectPreset = (id: string, seconds: number) => {
    setRunning(false);
    notifiedDoneRef.current = false;
    setPresetId(id);
    setSecondsLeft(seconds);
  };

  return (
    <div
      role="region"
      aria-label="Focus Timer"
      className="no-print fixed bottom-16 left-4 z-30 w-64 hud-panel rounded-2xl p-3 shadow-xl space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <IconClock size={14} className="text-[var(--accent-primary)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
            Focus Timer
          </span>
        </div>
        <button
          type="button"
          aria-label="Close Focus Timer"
          onClick={onClose}
          className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <IconClose size={13} />
        </button>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handleSelectPreset(p.id, p.seconds)}
            className={`py-1 rounded-lg text-[10px] font-medium border transition-colors ${
              presetId === p.id
                ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                : 'border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Countdown + Active Topic */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-panel)]">
        <div className="min-w-0">
          <div
            data-testid="focus-timer-display"
            className="text-xl font-mono font-bold tabular-nums tracking-tight text-[var(--text-primary)] leading-none"
          >
            {formatted}
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)] truncate">
            Topic: {linkedNodeText.replace(/\r?\n/g, ' ')}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            notifiedDoneRef.current = false;
            setRunning((r) => !r);
          }}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            running
              ? 'bg-amber-500/20 text-amber-400 border border-amber-400/40'
              : 'bg-sky-500 hover:bg-sky-400 text-white'
          }`}
        >
          {!running && <IconPlay size={11} />}
          {running ? 'Pause' : secondsLeft === 0 ? 'Restart' : 'Start'}
        </button>
        <button
          type="button"
          onClick={() => {
            const currentPreset =
              PRESETS.find((p) => p.id === presetId) || PRESETS[0];
            handleSelectPreset(currentPreset.id, currentPreset.seconds);
          }}
          className="py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Reset
        </button>
      </div>
    </div>
  );
};
