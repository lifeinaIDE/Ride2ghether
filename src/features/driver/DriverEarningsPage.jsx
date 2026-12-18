import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getDriverLedger } from '../../utils/rideStorage';
import { useStorageSync } from '../../utils/useStorageSync';
import EmptyState from '../../components/ui/EmptyState';
import { formatFare } from '../../components/ui/RideCard';

export default function DriverEarningsPage() {
  const { user } = useAuth();
  useStorageSync();

  const entries = getDriverLedger(user?.id);
  const totalCredits = entries
    .filter((i) => i.entryType === 'fare_credit')
    .reduce((sum, item) => sum + Math.abs(Number(item.amountPaise) || 0), 0);
  const totalDebits = entries
    .filter((i) => i.entryType === 'refund_debit')
    .reduce((sum, item) => sum + Math.abs(Number(item.amountPaise) || 0), 0);
  const netPaise = totalCredits - totalDebits;

  return (
    <div className="cockpit-stack">
      <div className="inline-warning" role="note">
        <strong>Test Mode · Simulated Cost-Sharing Ledger:</strong> This ledger tracks simulated cost-sharing entries and refund adjustments only. Real bank/UPI payouts to drivers are not integrated in this release.
      </div>

      <section className="cluster-grid" aria-label="Ledger summary">
        <div className="cluster-tile">
          <span className="cluster-tile__label">Gross Cost-Share</span>
          <strong className="cluster-tile__value tabular-nums">
            {formatFare(Math.round(totalCredits / 100))}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Refund Deductions</span>
          <strong className="cluster-tile__value tabular-nums">
            {formatFare(Math.round(totalDebits / 100))}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Net Simulated Balance</span>
          <strong className="cluster-tile__value tabular-nums">
            {formatFare(Math.round(netPaise / 100))}
          </strong>
        </div>
      </section>

      <section className="surface-card" aria-labelledby="ledger-heading">
        <div className="section-heading section-heading--inline">
          <div>
            <h2 id="ledger-heading">Earnings &amp; Refund Ledger</h2>
            <p>Read-only ledger updated automatically on booking confirmation and cancellation.</p>
          </div>
          <Link to="/driver/fare" className="pill-btn pill-btn--ghost pill-btn--sm">
            Fare Calculator
          </Link>
        </div>

        {entries.length === 0 ? (
          <EmptyState
            title="No ledger entries yet"
            description="Once passengers confirm a simulated UPI cost-share payment on your rides, entries appear here."
          />
        ) : (
          <div className="alert-list">
            {entries.map((entry) => {
              const isCredit = entry.entryType !== 'refund_debit';
              const rupees = Math.round(Math.abs(entry.amountPaise) / 100);
              return (
                <div key={entry.id} className="alert-row">
                  <div>
                    <strong>{entry.description || (isCredit ? 'Ride fare credit' : 'Refund debit')}</strong>
                    <div className="field-hint">
                      {new Date(entry.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className={`badge-status ${
                      isCredit ? 'badge-status--ok' : 'badge-status--danger'
                    } tabular-nums`}
                  >
                    {isCredit ? '+' : '−'}₹{rupees}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
