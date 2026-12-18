import { useEffect, useRef, useState } from 'react';

const HOLD_DURATION_MS = 1200;

export default function HoldToDeleteButton({
  onDelete,
  onHoldStart,
  onHoldTick,
  onHoldCancel,
  label = 'Hold to delete',
  holdingLabel = 'Keep holding…',
  ariaLabel,
}) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef(null);
  const tickIntervalRef = useRef(null);
  const tickCountRef = useRef(0);
  const activeRef = useRef(false);

  function clearTimers() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }

  useEffect(() => clearTimers, []);

  function startHold() {
    if (activeRef.current) return;
    activeRef.current = true;
    tickCountRef.current = 0;
    setHolding(true);
    onHoldStart?.();

    if (onHoldTick) {
      tickIntervalRef.current = setInterval(() => {
        tickCountRef.current += 1;
        onHoldTick(tickCountRef.current);
      }, 200);
    }

    timerRef.current = setTimeout(() => {
      clearTimers();
      activeRef.current = false;
      setHolding(false);
      onDelete?.();
    }, HOLD_DURATION_MS);
  }

  function cancelHold() {
    if (!activeRef.current) return;
    clearTimers();
    activeRef.current = false;
    setHolding(false);
    onHoldCancel?.();
  }

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startHold();
  }

  function handleKeyDown(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) {
        startHold();
      }
    }
  }

  function handleKeyUp(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      cancelHold();
    }
  }

  return (
    <button
      type="button"
      className={`hold-delete-btn ${holding ? 'is-holding' : ''}`}
      aria-label={ariaLabel || `${label} (press and hold for 1.2 seconds)`}
      onPointerDown={handlePointerDown}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={cancelHold}
    >
      <span className="hold-delete-btn__fill" aria-hidden="true" />
      <span className="hold-delete-btn__label">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14H6L5 6" />
        </svg>
        <span>{holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}
