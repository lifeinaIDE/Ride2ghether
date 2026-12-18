import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { DOC_TYPES } from '../../utils/rideLogic';
import {
  adminListAllVehicles,
  adminResolveReport,
  adminReviewVehicleDocument,
  adminSetUserSuspension,
  adminVerifyUserGender,
  getAdminAuditLogs,
  getAllReports,
  getUsers,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import AppFooter from '../../components/AppFooter';
import PillButton from '../../components/ui/PillButton';
import SegmentedToggle from '../../components/ui/SegmentedToggle';
import ToggleSwitch from '../../components/ui/ToggleSwitch';

const TABS = [
  { value: 'docs', label: 'Documents' },
  { value: 'reports', label: 'Reports' },
  { value: 'users', label: 'Accounts' },
  { value: 'audit', label: 'Audit Log' },
];

export default function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound, setWorkspace } =
    useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const syncTick = useStorageSync();

  const [tab, setTab] = useState('docs');
  const [tick, setTick] = useState(0);
  const [rejectReasons, setRejectReasons] = useState({});

  useEffect(() => {
    setWorkspace('admin');
  }, [setWorkspace]);

  const version = syncTick + tick;
  const vehicles = adminListAllVehicles(user);
  const reports = getAllReports();
  const users = getUsers().filter((u) => u.role !== 'admin');
  const auditLogs = getAdminAuditLogs();

  function refresh(msg) {
    setTick((t) => t + 1);
    if (msg) showToast({ message: msg, durationMs: 3000 });
  }

  function handleDocDecision(vehId, docType, status) {
    playToggleClick();
    const reason = rejectReasons[`${vehId}-${docType}`] || 'Document unreadable or invalid';
    const res = adminReviewVehicleDocument({
      adminUser: user,
      vehicleId: vehId,
      docType,
      status,
      rejectionReason: reason,
    });
    if (res.ok) refresh(`${docType.toUpperCase()} marked ${status}.`);
  }

  return (
    <div className="page-shell">
      <header className="app-header">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <div className="app-header__inner">
          <Link to="/admin" className="brand-mark">
            <span className="brand-badge" aria-hidden="true">
              ADM
            </span>
            <div className="brand-text">
              <h1 translate="no">RideTogether Admin</h1>
              <p>Verification, Reports &amp; Audit Log · {version > -1 ? user?.name : ''}</p>
            </div>
          </Link>

          <div className="header-controls">
            <ToggleSwitch
              checked={isDark}
              onChange={toggleTheme}
              label={isDark ? 'Dark' : 'Light'}
              ariaLabel="Toggle dark mode"
            />
            <ToggleSwitch
              checked={soundEnabled}
              onChange={toggleSound}
              label={soundEnabled ? 'Sound' : 'Muted'}
              ariaLabel="Toggle sound effects"
            />
            <PillButton
              variant="ghost"
              size="sm"
              onClick={() => {
                logout();
                navigate('/admin/login');
              }}
            >
              Logout
            </PillButton>
          </div>
        </div>

        <div className="app-header__subnav">
          <div className="header-role-wrap header-role-wrap--wide">
            <SegmentedToggle
              ariaLabel="Admin sections"
              options={TABS}
              value={tab}
              onChange={setTab}
            />
          </div>
        </div>
      </header>

      <main id="main-content" className="container cockpit-main">
        {tab === 'docs' && (
          <section className="surface-card" aria-labelledby="admin-docs-h">
            <div className="section-heading">
              <h2 id="admin-docs-h">Vehicle Document Review</h2>
              <p>Verify or reject driver Licence, RC, Insurance, and PUC uploads.</p>
            </div>
            {vehicles.length === 0 ? (
              <p className="field-hint">No vehicles submitted yet.</p>
            ) : (
              <div className="rides-stack">
                {vehicles.map((veh) => (
                  <article key={veh.id} className="bay-card">
                    <div className="bay-card__head">
                      <strong>
                        {veh.model} ({veh.registration})
                      </strong>
                      <span className="chip">{veh.verificationStatus}</span>
                    </div>

                    <div className="docs-drawer" style={{ borderTop: 'none', paddingTop: 0 }}>
                      {DOC_TYPES.map(({ key, label }) => {
                        const doc = veh.documents?.[key];
                        const rKey = `${veh.id}-${key}`;
                        return (
                          <div key={key} className="doc-row">
                            <div className="doc-row__top">
                              <span>
                                <strong>{label}</strong>{' '}
                                <span className="field-hint">
                                  ({doc?.fileName || 'No file uploaded'})
                                </span>
                              </span>
                              <span className="chip">{doc?.status || 'Missing'}</span>
                            </div>

                            {doc?.fileName && (
                              <div className="doc-row__controls">
                                <input
                                  type="text"
                                  className="field-input doc-date-input"
                                  placeholder="Rejection reason (if rejecting)…"
                                  value={rejectReasons[rKey] || ''}
                                  onChange={(e) =>
                                    setRejectReasons((p) => ({
                                      ...p,
                                      [rKey]: e.target.value,
                                    }))
                                  }
                                />
                                <PillButton
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleDocDecision(veh.id, key, 'Verified')}
                                >
                                  Verify
                                </PillButton>
                                <PillButton
                                  variant="danger"
                                  size="sm"
                                  onClick={() => handleDocDecision(veh.id, key, 'Rejected')}
                                >
                                  Reject
                                </PillButton>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'reports' && (
          <section className="surface-card" aria-labelledby="admin-reports-h">
            <div className="section-heading">
              <h2 id="admin-reports-h">Safety Reports</h2>
              <p>Review user-submitted safety and conduct reports.</p>
            </div>
            {reports.length === 0 ? (
              <p className="field-hint">No safety reports filed.</p>
            ) : (
              <div className="rides-stack">
                {reports.map((rep) => (
                  <article key={rep.id} className="compact-log-row">
                    <div>
                      <strong>{rep.reason}</strong>{' '}
                      <span className="chip">{rep.status}</span>
                      <p className="field-hint">
                        Reported user: {rep.reportedUserId} · {rep.details || 'No extra notes'}
                      </p>
                    </div>
                    <div className="ride-card__actions">
                      <PillButton
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          adminResolveReport({
                            adminUser: user,
                            reportId: rep.id,
                            status: 'reviewed',
                          });
                          refresh('Report marked reviewed.');
                        }}
                      >
                        Mark Reviewed
                      </PillButton>
                      <PillButton
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          adminResolveReport({
                            adminUser: user,
                            reportId: rep.id,
                            status: 'resolved',
                          });
                          refresh('Report resolved.');
                        }}
                      >
                        Resolve
                      </PillButton>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'users' && (
          <section className="surface-card" aria-labelledby="admin-users-h">
            <div className="section-heading">
              <h2 id="admin-users-h">Accounts &amp; Verification</h2>
              <p>Verify identity/gender checks or suspend accounts.</p>
            </div>
            <div className="rides-stack">
              {users.map((u) => (
                <article key={u.id} className="compact-log-row">
                  <div>
                    <strong>{u.name}</strong>{' '}
                    <span className="chip">{u.role}</span>{' '}
                    <span className="chip">
                      Gender: {u.genderSelfDeclared || 'unset'}
                      {u.genderVerifiedAt ? ' (Verified)' : ' (Self-declared)'}
                    </span>
                    {u.isSuspended && (
                      <span className="badge-status badge-status--danger">Suspended</span>
                    )}
                    <p className="field-hint">{u.contact}</p>
                  </div>
                  <div className="ride-card__actions">
                    <PillButton
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        adminVerifyUserGender({
                          adminUser: user,
                          userId: u.id,
                          verified: !u.genderVerifiedAt,
                        });
                        refresh(
                          u.genderVerifiedAt
                            ? 'Gender verification cleared.'
                            : 'Gender verified after check.'
                        );
                      }}
                    >
                      {u.genderVerifiedAt ? 'Unverify Gender' : 'Verify Gender'}
                    </PillButton>
                    <PillButton
                      variant={u.isSuspended ? 'primary' : 'danger'}
                      size="sm"
                      onClick={() => {
                        adminSetUserSuspension({
                          adminUser: user,
                          userId: u.id,
                          isSuspended: !u.isSuspended,
                          reason: 'Admin review',
                        });
                        refresh(u.isSuspended ? 'Account reinstated.' : 'Account suspended.');
                      }}
                    >
                      {u.isSuspended ? 'Reinstate' : 'Suspend'}
                    </PillButton>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'audit' && (
          <section className="surface-card" aria-labelledby="admin-audit-h">
            <div className="section-heading">
              <h2 id="admin-audit-h">Admin Audit Log</h2>
              <p>Immutable record of admin reviews, suspensions, and resolutions.</p>
            </div>
            {auditLogs.length === 0 ? (
              <p className="field-hint">No admin actions recorded yet.</p>
            ) : (
              <div className="rides-stack">
                {auditLogs.map((log) => (
                  <div key={log.id} className="compact-log-row">
                    <div>
                      <strong>{log.action}</strong> · {log.targetType} ({log.targetId})
                      <span className="field-hint" style={{ display: 'block' }}>
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
