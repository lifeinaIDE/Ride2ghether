import { useEffect, useRef, useState } from 'react';
import PillButton from './PillButton';

export default function Toast({
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = 5000,
}) {
  const [mounted, setMounted] = useState(false);
  const timerRef = useRef(null);
  const remainingRef = useRef(durationMs);
  const startTimeRef = useRef(Date.now());

  function startTimer(ms) {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!message || ms <= 0) return;
    startTimeRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      onDismiss?.();
    }, ms);
  }

  function pauseTimer() {
    if (!timerRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    const elapsed = Date.now() - startTimeRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
  }

  function resumeTimer() {
    startTimer(remainingRef.current);
  }

  useEffect(() => {
    remainingRef.current = durationMs;
    if (message) {
      const frame = requestAnimationFrame(() => setMounted(true));
      startTimer(durationMs);
      return () => {
        cancelAnimationFrame(frame);
        if (timerRef.current) clearTimeout(timerRef.current);
      };
    }
    setMounted(false);
    return undefined;
  }, [message, durationMs]);

  if (!message) return null;

  return (
    <div className="toast-region" role="status" aria-live="polite">
      <div
        className={`toast ${mounted ? 'is-visible' : ''}`}
        onMouseEnter={pauseTimer}
        onMouseLeave={resumeTimer}
        onFocus={pauseTimer}
        onBlur={resumeTimer}
      >
        <span className="toast__message">{message}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {actionLabel && onAction && (
            <PillButton
              variant="secondary"
              size="sm"
              onClick={() => {
                onAction();
                onDismiss?.();
              }}
            >
              {actionLabel}
            </PillButton>
          )}
          <PillButton
            variant="ghost"
            size="sm"
            className="toast__dismiss"
            aria-label="Dismiss notification"
            onClick={onDismiss}
          >
            ✕
          </PillButton>
        </div>
      </div>
    </div>
  );
}
