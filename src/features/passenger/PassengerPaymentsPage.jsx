import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getPassengerPayments } from '../../utils/rideStorage';
import { useStorageSync } from '../../utils/useStorageSync';
import EmptyState from '../../components/ui/EmptyState';

export default function PassengerPaymentsPage() {
  const { user } = useAuth();
  useStorageSync();

  const payments = getPassengerPayments(user?.id);

  return (
    <div className="cockpit-stack">
      <div className="inline-warning" role="note">
        <strong>Test Mode · Simulated UPI Receipts:</strong> Payments below were processed in simulated test mode with ₹0 real charge and never store UPI PINs or card details.
      </div>

      <section className="surface-card" aria-labelledby="receipts-heading">
        <div className="section-heading section-heading--inline">
          <div>
            <h2 id="receipts-heading">Payment History &amp; Receipts</h2>
            <p>Itemised fare receipts and refund statuses for your rides.</p>
          </div>
          <Link to="/passenger/my-trips" className="pill-btn pill-btn--ghost pill-btn--sm">
            My Trips
          </Link>
        </div>

        {payments.length === 0 ? (
          <EmptyState
            title="No payment receipts yet"
            description="Your simulated UPI payment receipts and refund breakdowns will appear here after booking."
          />
        ) : (
          <div className="alert-list">
            {payments.map((pay) => {
              const totalRupees = Math.round((pay.amountPaise || 0) / 100);
              const refundRupees = Math.round((pay.refundAmountPaise || 0) / 100);
              const feeRupees = Math.round((pay.platformFeePaise || 0) / 100);
              return (
                <div key={pay.id} className="alert-row" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <strong>{pay.id}</strong>
                    <div className="field-hint">
                      Fare: ₹{Math.round((pay.fareSubtotalPaise || pay.amountPaise || 0) / 100)} · Platform fee: ₹{feeRupees} · {pay.paymentMode === 'simulated_upi' ? 'Simulated UPI' : pay.paymentMode}
                    </div>
                    <div className="field-hint">
                      {new Date(pay.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="badge-status badge-status--ok tabular-nums">
                      ₹{totalRupees} · {pay.status.toUpperCase()}
                    </span>
                    {refundRupees > 0 && (
                      <div className="field-hint tabular-nums" style={{ marginTop: '4px' }}>
                        Refunded: ₹{refundRupees}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
