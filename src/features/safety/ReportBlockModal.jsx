import { useState } from 'react';
import { blockUserPair, submitUserReport } from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import PillButton from '../../components/ui/PillButton';

const REASONS = [
  'Unsafe driving / rash behaviour',
  'Wrong vehicle or plate mismatch',
  'Harassment or inappropriate conduct',
  'No-show or payment dispute',
];

export default function ReportBlockPanel({
  reporterId,
  targetUserId,
  targetName,
  rideId = null,
  onDone,
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  if (!targetUserId) {
    return (
      <p className="field-hint">
        Demo sample drivers cannot be reported or blocked.
      </p>
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    const res = submitUserReport({
      reporterId,
      reportedUserId: targetUserId,
      rideId,
      reason,
      details,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (alsoBlock) {
      blockUserPair(reporterId, targetUserId);
    }
    playToggleClick();
    setError('');
    setStatusMsg(
      alsoBlock
        ? `Report submitted and ${targetName || 'user'} blocked.`
        : 'Report submitted for admin review.'
    );
    onDone?.();
  }

  return (
    <form onSubmit={handleSubmit} className="safety-subcard">
      <strong>Report or Block {targetName || 'User'}</strong>

      {statusMsg ? (
        <div className="booking-confirmation" role="status">
          {statusMsg}
        </div>
      ) : (
        <>
          <div className="field-group" style={{ marginBottom: '8px' }}>
            <label className="field-label" htmlFor={`rep-reason-${targetUserId}`}>
              Reason
            </label>
            <select
              id={`rep-reason-${targetUserId}`}
              className="field-select"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ marginBottom: '8px' }}>
            <label className="field-label" htmlFor={`rep-details-${targetUserId}`}>
              Details (optional)
            </label>
            <input
              id={`rep-details-${targetUserId}`}
              type="text"
              className="field-input"
              placeholder="Briefly describe what happened…"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </div>

          <label className="checkbox-row" style={{ marginBottom: '8px' }}>
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
            />
            <span>Also block {targetName || 'this user'} (we will never match again)</span>
          </label>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <PillButton type="submit" variant="danger" size="sm">
            Submit Report
          </PillButton>
        </>
      )}
    </form>
  );
}
