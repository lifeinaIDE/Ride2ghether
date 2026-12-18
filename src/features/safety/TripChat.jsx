import { useState } from 'react';
import { maskContactInfo } from '../../utils/rideLogic';
import { getChatMessages, sendChatMessage } from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import PillButton from '../../components/ui/PillButton';

export default function TripChat({
  rideId,
  bookingId,
  currentUser,
  isConfirmed = false,
}) {
  const syncTick = useStorageSync();
  const [localTick, setLocalTick] = useState(0);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const version = syncTick + localTick;
  const messages = version >= 0 ? getChatMessages(bookingId) : [];

  function handleSend(e) {
    e.preventDefault();
    const res = sendChatMessage({
      rideId,
      bookingId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      body: draft,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    playToggleClick();
    setError('');
    setDraft('');
    setLocalTick((t) => t + 1);
  }

  return (
    <div className="safety-subcard" aria-label="In-app trip chat">
      <div className="doc-row__top">
        <strong>In-App Chat</strong>
        {!isConfirmed && (
          <span className="field-hint">
            Phone &amp; emails hidden until booking confirmed
          </span>
        )}
      </div>

      <div className="chat-feed">
        {messages.length === 0 ? (
          <p className="field-hint">No messages yet.</p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`chat-bubble ${
                m.senderId === currentUser.id ? 'chat-bubble--mine' : ''
              }`}
            >
              <span className="chat-bubble__author">{m.senderName}</span>
              <p>{maskContactInfo(m.body, isConfirmed)}</p>
            </div>
          ))
        )}
      </div>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSend} className="chat-form">
        <input
          type="text"
          className="field-input"
          aria-label="Chat message"
          placeholder="Coordinate pickup timing…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <PillButton type="submit" variant="primary" size="sm">
          Send
        </PillButton>
      </form>
    </div>
  );
}
