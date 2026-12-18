import VehicleSvg from './VehicleSvg';

export default function HighwayRouteSvg({
  fromCity = 'Delhi',
  toCity = 'Mumbai',
  vehicle = 'Sedan',
  mode = 'route', // 'route' | 'loop' | 'drive-in' | 'drive-off'
  driveKey = 0,
}) {
  const isLoop = mode === 'loop';
  const isDriveIn = mode === 'drive-in';
  const isDriveOff = mode === 'drive-off';
  const isRouteActive = mode === 'route' && driveKey > 0;
  const isMoving = isLoop || isDriveIn || isDriveOff || isRouteActive;

  const trackClass = isLoop
    ? 'highway-vehicle-track highway-vehicle-track--loop'
    : isDriveIn
      ? 'highway-vehicle-track highway-vehicle-track--drive-in'
      : isDriveOff
        ? 'highway-vehicle-track highway-vehicle-track--drive-off'
        : isRouteActive
          ? 'highway-vehicle-track highway-vehicle-track--route-active'
          : 'highway-vehicle-track highway-vehicle-track--rest';

  return (
    <div
      className="highway-scene"
      aria-label={
        isLoop
          ? 'Indian highway illustration'
          : `Highway route from ${fromCity} to ${toCity}`
      }
    >
      <div className="highway-milestones">
        <div className="milestone-stone">
          <div className="milestone-stone__cap" aria-hidden="true" />
          <div className="milestone-stone__body">
            <span className="milestone-stone__tag">KM 0</span>
            <span className="milestone-stone__city">{fromCity}</span>
          </div>
        </div>

        <div className="highway-signboard" aria-hidden="true">
          <span>NH ROUTE</span>
        </div>

        <div className="milestone-stone">
          <div className="milestone-stone__cap" aria-hidden="true" />
          <div className="milestone-stone__body">
            <span className="milestone-stone__tag">DEST</span>
            <span className="milestone-stone__city">{toCity}</span>
          </div>
        </div>
      </div>

      <div className="highway-road" aria-hidden="true">
        <div className="highway-road__dashes" />
        <div key={`${mode}-${driveKey}`} className={trackClass}>
          <VehicleSvg
            vehicle={vehicle}
            width={68}
            height={38}
            moving={isMoving}
          />
        </div>
      </div>
    </div>
  );
}
