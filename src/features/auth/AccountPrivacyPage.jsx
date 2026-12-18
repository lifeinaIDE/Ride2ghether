import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { GENDERS } from '../../utils/rideLogic';
import { getBlockedPairs, getUserById, unblockUserPair } from '../../utils/rideStorage';
import { playDeleteThud, playHoldTick, playToggleClick } from '../../utils/sfx';
import HoldToDeleteButton from '../../components/ui/HoldToDeleteButton';
import PillButton from '../../components/ui/PillButton';

export default function AccountPrivacyPage() {
  const { user, updateProfile, deleteAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [genderSelfDeclared, setGenderSelfDeclared] = useState(
    user?.genderSelfDeclared || 'prefer_not_to_say'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  if (!user) return null;

  const blockedIds = getBlockedPairs()
    .filter((p) => p.blockerId === user.id)
    .map((p) => p.blockedId)
    .filter((_, idx, arr) => arr.indexOf(_) === idx);
  void tick;

  const homePath =
    user.role === 'driver'
      ? '/driver/dashboard'
      : user.role === 'admin'
        ? '/admin'
        : '/passenger/search';

  function handleSaveProfile(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setError('');
    const res = updateProfile({
      name: name.trim(),
      genderSelfDeclared,
    });
    setSaving(false);
    if (!res?.ok) {
      setError(res?.error || 'Could not save profile.');
      return;
    }
    playToggleClick();
    showToast({ message: 'Profile and privacy preferences updated.' });
  }

  function handleUnblock(blockedId) {
    unblockUserPair(user.id, blockedId);
    playToggleClick();
    setTick((t) => t + 1);
    showToast({ message: 'User removed from your block list.' });
  }

  function handleDeleteAccount() {
    playDeleteThud();
    deleteAccount();
    navigate('/', { replace: true });
  }

  return (
    <div className="container narrow-container" style={{ paddingBlock: '1.5rem' }}>
      <div className="cockpit-stack">
        <div className="section-heading section-heading--inline">
          <div>
            <h2>Account &amp; Privacy</h2>
            <p>Manage your profile, blocked accounts, data retention, and account deletion.</p>
          </div>
          <Link to={homePath} className="pill-btn pill-btn--ghost pill-btn--sm">
            ← Back
          </Link>
        </div>

        <section className="surface-card" aria-labelledby="profile-heading">
          <div className="section-heading">
            <h3 id="profile-heading">Profile &amp; Safety Identity</h3>
            <p>
              Account role (<strong>{user.role}</strong>) and Admin verification status cannot be edited by you.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} noValidate>
            <div className="form-row-equal">
              <div className="field-group">
                <label className="field-label" htmlFor="acct-name">
                  Display Name
                </label>
                <input
                  id="acct-name"
                  type="text"
                  className="field-input"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="acct-gender">
                  Gender (Private · For Women-Only / Reserved Seats)
                </label>
                <select
                  id="acct-gender"
                  className="field-select"
                  value={genderSelfDeclared}
                  onChange={(e) => setGenderSelfDeclared(e.target.value)}
                >
                  {GENDERS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="summary-rows">
              <div className="summary-row">
                <span className="summary-row__label">Contact</span>
                <span className="summary-row__value">{user.contact}</span>
              </div>
              <div className="summary-row">
                <span className="summary-row__label">Gender Check</span>
                <span className="summary-row__value">
                  {user.genderVerified ? 'Verified (Admin reviewed)' : 'Self-declared (unverified)'}
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row__label">Identity Document Policy</span>
                <span className="summary-row__value">
                  No Aadhaar collected or stored
                </span>
              </div>
            </div>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <div style={{ marginTop: '16px' }}>
              <PillButton type="submit" variant="primary" loading={saving}>
                Save Profile
              </PillButton>
            </div>
          </form>
        </section>

        <section className="surface-card" aria-labelledby="blocked-heading">
          <div className="section-heading">
            <h3 id="blocked-heading">Blocked Users ({blockedIds.length})</h3>
            <p>Blocked users never appear in your search results or chats.</p>
          </div>
          {blockedIds.length === 0 ? (
            <p className="field-hint">No blocked accounts.</p>
          ) : (
            <div className="alert-list">
              {blockedIds.map((bid) => {
                const blockedUser = getUserById(bid);
                return (
                  <div key={bid} className="alert-row">
                    <span>{blockedUser?.name || 'RideTogether User'}</span>
                    <PillButton
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnblock(bid)}
                    >
                      Unblock
                    </PillButton>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="surface-card" aria-labelledby="privacy-retention-heading">
          <div className="section-heading">
            <h3 id="privacy-retention-heading">Data Collection &amp; Deletion</h3>
            <p>
              We collect only your name, contact, route history, and driver vehicle documents. Location shares expire cleanly and can be revoked anytime. See our{' '}
              <Link to="/legal/privacy" style={{ fontWeight: 700 }}>
                Draft Privacy Policy
              </Link>
              .
            </p>
          </div>

          <div className="inline-warning">
            Deleting your account permanently removes your profile, vehicles, chats, trip-share tokens, and cancels upcoming holds/bookings. Completed safety/payment audit records are anonymized where required.
          </div>

          <div style={{ marginTop: '14px' }}>
            <HoldToDeleteButton
              label="Hold to delete my account"
              ariaLabel="Hold for 1.2 seconds to permanently delete your account"
              onHoldTick={(step) => playHoldTick(step)}
              onDelete={handleDeleteAccount}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
