export default function SkeletonCard({ variant = 'card' }) {
  if (variant === 'detail') {
    return (
      <div className="skeleton-card" aria-hidden="true">
        <div
          className="skeleton-block"
          style={{ width: '48%', height: '24px', marginBottom: '20px' }}
        />
        <div
          className="skeleton-block"
          style={{ width: '100%', height: '64px', marginBottom: '20px' }}
        />
        <div
          className="skeleton-block"
          style={{ width: '100%', height: '18px', marginBottom: '12px' }}
        />
        <div
          className="skeleton-block"
          style={{ width: '85%', height: '18px', marginBottom: '12px' }}
        />
        <div
          className="skeleton-block"
          style={{ width: '70%', height: '18px', marginBottom: '24px' }}
        />
        <div className="skeleton-row">
          <div
            className="skeleton-block skeleton-block--pill"
            style={{ width: '48%', height: '44px' }}
          />
          <div
            className="skeleton-block skeleton-block--pill"
            style={{ width: '48%', height: '44px' }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="skeleton-card" aria-hidden="true">
      <div className="skeleton-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1 }}>
          <div
            className="skeleton-block"
            style={{ width: '56px', height: '44px', flexShrink: 0 }}
          />
          <div style={{ flex: 1 }}>
            <div
              className="skeleton-block"
              style={{ width: '60%', height: '18px', marginBottom: '10px' }}
            />
            <div
              className="skeleton-block"
              style={{ width: '42%', height: '14px' }}
            />
          </div>
        </div>
        <div
          className="skeleton-block skeleton-block--pill"
          style={{ width: '120px', height: '44px', flexShrink: 0 }}
        />
      </div>
    </div>
  );
}
