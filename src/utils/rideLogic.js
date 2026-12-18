export const CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Pune'];

export const VEHICLE_TYPES = ['Sedan', 'SUV', 'Hatchback', 'Bike'];

export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric'];

export const COMFORT_FEATURES = [
  'AC',
  'Extra Legroom',
  'Luggage Space',
  'Music',
  'Pets Allowed',
  'No Smoking',
];

export const BOOKING_STATUSES = [
  'held',
  'confirmed',
  'cancelled',
  'cancelled_by_driver',
  'expired',
  'refunded',
];

export const VEHICLE_COLORS = [
  { name: 'Pearl White', hex: '#F3F4F6' },
  { name: 'Slate Silver', hex: '#94A3B8' },
  { name: 'Highway Green', hex: '#0F6B4F' },
  { name: 'Deep Blue', hex: '#1D4ED8' },
  { name: 'Crimson Red', hex: '#C8372D' },
  { name: 'Milestone Yellow', hex: '#F5B700' },
  { name: 'Midnight Black', hex: '#262930' },
];

export const DOC_TYPES = [
  { key: 'licence', label: 'Driving Licence' },
  { key: 'rc', label: 'Registration (RC)' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'puc', label: 'PUC Certificate' },
];

export const DOC_STATUSES = ['Pending', 'Verified', 'Rejected', 'Expired'];

export function getVehicleColorHex(colorName) {
  const match = VEHICLE_COLORS.find((c) => c.name === colorName);
  return match ? match.hex : '';
}

export function normalizeRegistrationKey(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function validateIndianRegistration(raw) {
  const key = normalizeRegistrationKey(raw);
  if (!key) {
    return { valid: false, key: '', formatted: '', isBH: false, error: 'Enter a registration number.' };
  }

  // BH series: YY BH NNNN XX (I and O excluded per MoRTH rules)
  const bhMatch = key.match(/^(\d{2})BH(\d{4})([A-HJ-NP-Z]{1,2})$/);
  if (bhMatch) {
    return {
      valid: true,
      key,
      formatted: `${bhMatch[1]} BH ${bhMatch[2]} ${bhMatch[3]}`,
      isBH: true,
      error: '',
    };
  }

  // Standard Indian plate: SS DD [SSS] NNNN (e.g. DL 01 AB 1234, MH 12 A 0001)
  const stdMatch = key.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/);
  if (stdMatch && stdMatch[1] !== 'BH') {
    const parts = [stdMatch[1], stdMatch[2], stdMatch[3], stdMatch[4]].filter(Boolean);
    return {
      valid: true,
      key,
      formatted: parts.join(' '),
      isBH: false,
      error: '',
    };
  }

  return {
    valid: false,
    key,
    formatted: key,
    isBH: false,
    error: 'Use a valid Indian plate (e.g. DL 01 AB 1234) or BH series (e.g. 22 BH 1234 AB).',
  };
}

export function computeVehicleVerificationStatus(documents = {}, today = getLocalTodayISO()) {
  const keys = DOC_TYPES.map((d) => d.key);
  let hasRejected = false;
  let hasExpired = false;
  let allVerified = true;

  keys.forEach((docKey) => {
    const doc = documents?.[docKey];
    if (!doc || !doc.fileName) {
      allVerified = false;
      return;
    }
    if (doc.expiresAt && isValidISODate(doc.expiresAt) && isPastDate(doc.expiresAt, today)) {
      hasExpired = true;
      allVerified = false;
      return;
    }
    if (doc.status === 'Expired') {
      hasExpired = true;
      allVerified = false;
      return;
    }
    if (doc.status === 'Rejected') {
      hasRejected = true;
      allVerified = false;
      return;
    }
    if (doc.status !== 'Verified') {
      allVerified = false;
    }
  });

  if (hasExpired) return 'Expired';
  if (hasRejected) return 'Rejected';
  if (allVerified) return 'Verified';
  return 'Pending';
}

export function getDocumentEffectiveStatus(doc, today = getLocalTodayISO()) {
  if (!doc || !doc.fileName) return 'Pending';
  if (doc.expiresAt && isValidISODate(doc.expiresAt) && isPastDate(doc.expiresAt, today)) {
    return 'Expired';
  }
  return DOC_STATUSES.includes(doc.status) ? doc.status : 'Pending';
}

export function normalizeVehicle(vehicle, fallbackIndex = 0, today = getLocalTodayISO()) {
  if (!vehicle || typeof vehicle !== 'object') return null;
  const type = VEHICLE_TYPES.includes(vehicle.type) ? vehicle.type : 'Sedan';
  const seats = type === 'Bike' ? 1 : toSeatCount(vehicle.seats, 3);
  const fuelType = FUEL_TYPES.includes(vehicle.fuelType) ? vehicle.fuelType : 'Petrol';
  const regCheck = validateIndianRegistration(vehicle.registration);
  const documents =
    vehicle.documents && typeof vehicle.documents === 'object' ? vehicle.documents : {};
  const verificationStatus = computeVehicleVerificationStatus(documents, today);

  return {
    ...vehicle,
    id:
      typeof vehicle.id === 'string' && vehicle.id.trim()
        ? vehicle.id
        : `veh-legacy-${fallbackIndex}`,
    type,
    model: String(vehicle.model || '').trim(),
    color: VEHICLE_COLORS.some((c) => c.name === vehicle.color)
      ? vehicle.color
      : VEHICLE_COLORS[0].name,
    registration: regCheck.valid
      ? regCheck.formatted
      : String(vehicle.registration || '').trim().toUpperCase(),
    registrationKey: regCheck.key || normalizeRegistrationKey(vehicle.registration),
    isBH: regCheck.isBH,
    fuelType,
    seats,
    features: normalizeFeatures(vehicle.features),
    isDefault: Boolean(vehicle.isDefault),
    archivedAt: vehicle.archivedAt || null,
    documents,
    verificationStatus,
  };
}

export function validateVehicleInput(input, existingVehicles = []) {
  const errors = {};
  const model = String(input?.model || '').trim();
  if (model.length < 2) {
    errors.model = 'Enter vehicle make and model (at least 2 characters).';
  }

  const regCheck = validateIndianRegistration(input?.registration);
  if (!regCheck.valid) {
    errors.registration = regCheck.error;
  } else {
    const duplicate = existingVehicles.some(
      (v) =>
        v.id !== input?.id &&
        normalizeRegistrationKey(v.registration) === regCheck.key
    );
    if (duplicate) {
      errors.registration = 'This registration number is already in your Garage.';
    }
  }

  const order = ['model', 'registration'];
  const firstErrorField = order.find((k) => Boolean(errors[k])) || null;
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstErrorField,
    normalizedRegistration: regCheck.formatted,
  };
}

export function canVehiclePublishRide(vehicle, today = getLocalTodayISO()) {
  if (!vehicle) {
    return { allowed: false, reason: 'Add and verify a vehicle in Garage first.' };
  }
  if (vehicle.archivedAt) {
    return { allowed: false, reason: 'Archived vehicles cannot publish rides.' };
  }
  const status = computeVehicleVerificationStatus(vehicle.documents, today);
  if (status !== 'Verified') {
    return {
      allowed: false,
      reason: `Vehicle status is ${status}. All 4 documents (Licence, RC, Insurance, PUC) must be Verified and unexpired before publishing.`,
    };
  }
  return { allowed: true, reason: '' };
}

export const TIME_WINDOWS = ['All', 'Morning', 'Afternoon', 'Evening', 'Night'];

// Approximate inter-city highway road distances in km (estimates)
export const ROAD_DISTANCES_KM = {
  'Delhi|Mumbai': 1400,
  'Delhi|Bengaluru': 2150,
  'Delhi|Hyderabad': 1550,
  'Delhi|Pune': 1450,
  'Mumbai|Bengaluru': 980,
  'Mumbai|Hyderabad': 710,
  'Mumbai|Pune': 150,
  'Bengaluru|Hyderabad': 570,
  'Bengaluru|Pune': 840,
  'Hyderabad|Pune': 560,
};

export function getEstimatedRoadDistanceKm(from, to) {
  if (!from || !to || from === to) return 0;
  return (
    ROAD_DISTANCES_KM[`${from}|${to}`] ||
    ROAD_DISTANCES_KM[`${to}|${from}`] ||
    0
  );
}

export function getEfficiencyUnit(fuelType) {
  if (fuelType === 'CNG') return 'km/kg';
  if (fuelType === 'Electric') return 'km/kWh';
  return 'km/L';
}

export function getFuelUnitLabel(fuelType) {
  if (fuelType === 'CNG') return 'kg';
  if (fuelType === 'Electric') return 'kWh';
  return 'litres';
}

export function toSeatCount(value, fallback = 1) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.floor(num);
}

export function toOptionalFare(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

export function getLocalTodayISO(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidISODate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export function isPastDate(dateStr, today = getLocalTodayISO()) {
  if (!isValidISODate(dateStr)) return true;
  return dateStr < today;
}

export function normalizeFeatures(features) {
  if (!Array.isArray(features)) return [];
  return features.filter((item) => COMFORT_FEATURES.includes(item));
}

export function normalizeRide(ride, fallbackIndex = 0) {
  if (!ride || typeof ride !== 'object') return null;
  const vehicle = VEHICLE_TYPES.includes(ride.vehicle) ? ride.vehicle : 'Sedan';
  const rawSeats = toSeatCount(ride.seats, 1);
  const seats = vehicle === 'Bike' ? 1 : rawSeats;
  const hasDriverId = typeof ride.driverId === 'string' && ride.driverId.trim();

  return {
    ...ride,
    id:
      typeof ride.id === 'string' && ride.id.trim()
        ? ride.id
        : `legacy-${ride.from || 'x'}-${ride.to || 'y'}-${ride.date || 'd'}-${fallbackIndex}`,
    driverId: hasDriverId ? ride.driverId.trim() : null,
    driverName:
      typeof ride.driverName === 'string' && ride.driverName.trim()
        ? ride.driverName.trim()
        : hasDriverId
          ? 'Driver'
          : 'Demo Driver',
    driverGender: ride.driverGender || 'prefer_not_to_say',
    driverVerified: Boolean(ride.driverVerified),
    vehicleId: typeof ride.vehicleId === 'string' ? ride.vehicleId : '',
    vehicleModel: typeof ride.vehicleModel === 'string' ? ride.vehicleModel : '',
    color: typeof ride.color === 'string' ? ride.color : 'Pearl White',
    registration: typeof ride.registration === 'string' ? ride.registration : '',
    fuelType: FUEL_TYPES.includes(ride.fuelType) ? ride.fuelType : 'Petrol',
    features: normalizeFeatures(ride.features),
    from: typeof ride.from === 'string' ? ride.from : CITIES[0],
    to: typeof ride.to === 'string' ? ride.to : CITIES[1],
    date: typeof ride.date === 'string' ? ride.date : '',
    vehicle,
    seats,
    womenOnly: Boolean(ride.womenOnly),
    womenReservedSeats: Math.max(0, Number(ride.womenReservedSeats) || 0),
    costCapPaise: Math.max(0, Number(ride.costCapPaise) || 0),
    status: ['open', 'in_progress', 'completed', 'cancelled'].includes(ride.status)
      ? ride.status
      : 'open',
    source: hasDriverId ? 'driver' : 'demo',
    departureTime:
      typeof ride.departureTime === 'string' && ride.departureTime.trim()
        ? ride.departureTime.trim()
        : '',
    pickupPoint:
      typeof ride.pickupPoint === 'string' && ride.pickupPoint.trim()
        ? ride.pickupPoint.trim()
        : '',
    pickupPointExact:
      typeof ride.pickupPointExact === 'string' && ride.pickupPointExact.trim()
        ? ride.pickupPointExact.trim()
        : '',
    fare: toOptionalFare(ride.fare),
  };
}

export function normalizeBooking(booking, fallbackIndex = 0) {
  if (!booking || typeof booking !== 'object') return null;
  const status = BOOKING_STATUSES.includes(booking.status)
    ? booking.status
    : 'confirmed';
  const snapshot = normalizeRide(booking.rideSnapshot, fallbackIndex);
  if (!snapshot) return null;

  return {
    id:
      typeof booking.id === 'string' && booking.id.trim()
        ? booking.id
        : `booking-legacy-${fallbackIndex}`,
    rideId:
      typeof booking.rideId === 'string' && booking.rideId.trim()
        ? booking.rideId
        : snapshot.id,
    passengerId:
      typeof booking.passengerId === 'string' && booking.passengerId.trim()
        ? booking.passengerId.trim()
        : 'legacy-passenger',
    passengerName:
      typeof booking.passengerName === 'string' && booking.passengerName.trim()
        ? booking.passengerName.trim()
        : 'Guest Passenger',
    rideSnapshot: snapshot,
    seats: toSeatCount(booking.seats, 1),
    status,
    createdAt:
      typeof booking.createdAt === 'string' && booking.createdAt
        ? booking.createdAt
        : new Date(0).toISOString(),
  };
}

export function createDeterministicDemoRides({ from, to, date }) {
  const templates = [
    {
      vehicle: 'Sedan',
      vehicleModel: 'Maruti Dzire',
      color: 'Slate Silver',
      registration: 'DL 01 DM 1001',
      seats: 3,
      driverName: 'Aarav Sharma',
      driverGender: 'man',
      driverVerified: false,
      departureTime: '07:30',
      pickupPoint: 'Central Highway Plaza',
      fare: 850,
      features: ['AC', 'Music', 'Luggage Space', 'No Smoking'],
    },
    {
      vehicle: 'SUV',
      vehicleModel: 'Toyota Innova',
      color: 'Pearl White',
      registration: 'MH 02 DM 2002',
      seats: 4,
      driverName: 'Priya Nair',
      driverGender: 'woman',
      driverVerified: false,
      womenOnly: true,
      departureTime: '13:00',
      pickupPoint: 'Metro Express Exit',
      fare: 1050,
      features: ['AC', 'Extra Legroom', 'Luggage Space', 'Pets Allowed'],
    },
    {
      vehicle: 'Hatchback',
      vehicleModel: 'Hyundai i20',
      color: 'Deep Blue',
      registration: 'KA 03 DM 3003',
      seats: 2,
      driverName: 'Rohan Verma',
      driverGender: 'man',
      driverVerified: false,
      departureTime: '18:15',
      pickupPoint: 'Bypass Toll Gate',
      fare: 650,
      features: ['AC', 'No Smoking'],
    },
    {
      vehicle: 'Bike',
      vehicleModel: 'Royal Enfield Hunter',
      color: 'Midnight Black',
      registration: 'TS 09 DM 4004',
      seats: 1,
      driverName: 'Kabir Joshi',
      driverGender: 'man',
      driverVerified: false,
      departureTime: '09:00',
      pickupPoint: 'City Ring Chowk',
      fare: 420,
      features: ['No Smoking'],
    },
  ];

  return templates.map((item) => ({
    id: `demo|${from}|${to}|${date}|${item.vehicle}`,
    driverId: null,
    driverName: item.driverName,
    driverGender: item.driverGender,
    driverVerified: item.driverVerified,
    vehicleModel: item.vehicleModel,
    color: item.color,
    registration: item.registration,
    womenOnly: Boolean(item.womenOnly),
    womenReservedSeats: 0,
    from,
    to,
    date,
    vehicle: item.vehicle,
    seats: item.seats,
    source: 'demo',
    departureTime: item.departureTime,
    pickupPoint: item.pickupPoint,
    fare: item.fare,
    features: item.features,
  }));
}

export function getConfirmedBookedSeats(rideId, bookings = [], now = new Date()) {
  if (!rideId || !Array.isArray(bookings)) return 0;
  const clean = expireStaleHolds(bookings, now);
  return clean.reduce((sum, booking) => {
    if (
      booking?.rideId === rideId &&
      (booking?.status === 'confirmed' || booking?.status === 'held')
    ) {
      return sum + toSeatCount(booking.seats, 0);
    }
    return sum;
  }, 0);
}

export function getAvailableSeats(ride, bookings = [], now = new Date()) {
  if (!ride) return 0;
  const total = toSeatCount(ride.seats, 0);
  const booked = getConfirmedBookedSeats(ride.id, bookings, now);
  return Math.max(0, total - booked);
}

export function getRidePassengers(rideId, bookings = []) {
  if (!rideId || !Array.isArray(bookings)) return [];
  return bookings
    .filter((b) => b.rideId === rideId && b.status === 'confirmed')
    .map((b) => ({
      id: b.id,
      passengerId: b.passengerId,
      passengerName: b.passengerName || 'Passenger',
      seats: toSeatCount(b.seats, 1),
      createdAt: b.createdAt,
    }));
}

export function validateRideInput(
  input,
  existingRides = [],
  today = getLocalTodayISO()
) {
  const errors = {};
  const from = input?.from || '';
  const to = input?.to || '';
  const date = input?.date || '';
  const vehicle = VEHICLE_TYPES.includes(input?.vehicle) ? input.vehicle : 'Sedan';
  const maxSeats = vehicle === 'Bike' ? 1 : 6;
  const seats = Number(input?.seats);

  if (!from || !to || from === to) {
    errors.to = 'Choose a destination city different from your origin.';
  }

  if (!isValidISODate(date) || isPastDate(date, today)) {
    errors.date = 'Choose today or a future journey date.';
  }

  if (!Number.isFinite(seats) || seats < 1 || seats > maxSeats) {
    errors.seats =
      vehicle === 'Bike'
        ? 'Bikes can offer only 1 pillion seat.'
        : 'Seats must be between 1 and 6.';
  }

  if (
    input?.fare !== '' &&
    input?.fare !== null &&
    input?.fare !== undefined
  ) {
    const fareNum = Number(input.fare);
    if (!Number.isFinite(fareNum) || fareNum < 0) {
      errors.fare = 'Enter a valid non-negative fare in ₹.';
    }
  }

  if (!errors.to && !errors.date) {
    const depTime = (input?.departureTime || '').trim();
    const driverId = input?.driverId || null;
    const isDuplicate = existingRides.some((ride) => {
      if (driverId && ride.driverId !== driverId) return false;
      const existingTime = (ride.departureTime || '').trim();
      return (
        ride.from === from &&
        ride.to === to &&
        ride.date === date &&
        ride.vehicle === vehicle &&
        existingTime === depTime
      );
    });

    if (isDuplicate) {
      errors.form =
        'You already posted a matching ride for this route, date, and vehicle.';
    }
  }

  const order = ['to', 'date', 'seats', 'fare', 'form'];
  const firstErrorField = order.find((key) => Boolean(errors[key])) || null;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstErrorField,
  };
}

export function validateSearchInput(input, today = getLocalTodayISO()) {
  const errors = {};
  const from = input?.from || '';
  const to = input?.to || '';
  const date = input?.date || '';
  const seats = Number(input?.seats);

  if (!from || !to || from === to) {
    errors.to = 'Choose a destination city different from your origin.';
  }

  if (!isValidISODate(date) || isPastDate(date, today)) {
    errors.date = 'Choose today or a future travel date.';
  }

  if (!Number.isFinite(seats) || seats < 1 || seats > 4) {
    errors.seats = 'Passengers can request 1 to 4 seats.';
  }

  const order = ['to', 'date', 'seats'];
  const firstErrorField = order.find((key) => Boolean(errors[key])) || null;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstErrorField,
  };
}

export function matchesDepartureWindow(timeStr, windowName = 'All') {
  if (!windowName || windowName === 'All') return true;
  if (!timeStr || typeof timeStr !== 'string' || !/^\d{2}:\d{2}/.test(timeStr)) {
    return false;
  }
  const hour = Number(timeStr.slice(0, 2));
  if (windowName === 'Morning') return hour >= 5 && hour < 12;
  if (windowName === 'Afternoon') return hour >= 12 && hour < 17;
  if (windowName === 'Evening') return hour >= 17 && hour < 21;
  if (windowName === 'Night') return hour >= 21 || hour < 5;
  return true;
}

export function searchAvailableRides({
  postedRides = [],
  bookings = [],
  searchParams,
  passengerId = null,
  blockedPairs = [],
  today = getLocalTodayISO(),
  vehicleFilter = 'All',
  maxFare = null,
  timeWindow = 'All',
  features = [],
  womenOnly = false,
  womenDriver = false,
  verifiedDriver = false,
  sortBy = 'default',
  now = new Date(),
}) {
  if (!searchParams) return [];
  const { from, to, date, seats } = searchParams;
  const requestedSeats = toSeatCount(seats, 1);

  if (!from || !to || from === to || isPastDate(date, today)) {
    return [];
  }

  const normalizedPosted = (Array.isArray(postedRides) ? postedRides : [])
    .map((ride, idx) => normalizeRide(ride, idx))
    .filter(
      (ride) =>
        ride &&
        ride.status !== 'cancelled' &&
        !isPastDate(ride.date, today) &&
        ride.from === from &&
        ride.to === to &&
        ride.date === date &&
        (!passengerId ||
          !ride.driverId ||
          !isUserBlocked(passengerId, ride.driverId, blockedPairs))
    );

  const demoRides = createDeterministicDemoRides({ from, to, date });

  const parsedMaxFare =
    maxFare !== '' && maxFare !== null && maxFare !== undefined
      ? Number(maxFare)
      : null;
  const requiredFeatures = Array.isArray(features) ? features : [];

  const combined = [...normalizedPosted, ...demoRides]
    .map((ride) => {
      const bookedSeats = getConfirmedBookedSeats(ride.id, bookings, now);
      const availableSeats = getAvailableSeats(ride, bookings, now);
      return {
        ...ride,
        bookedSeats,
        availableSeats,
      };
    })
    .filter((ride) => ride.availableSeats >= requestedSeats)
    .filter((ride) =>
      vehicleFilter && vehicleFilter !== 'All'
        ? ride.vehicle === vehicleFilter
        : true
    )
    .filter((ride) => {
      if (parsedMaxFare === null || !Number.isFinite(parsedMaxFare)) return true;
      return typeof ride.fare === 'number' && ride.fare <= parsedMaxFare;
    })
    .filter((ride) => matchesDepartureWindow(ride.departureTime, timeWindow))
    .filter((ride) =>
      requiredFeatures.every((feat) => (ride.features || []).includes(feat))
    )
    .filter((ride) => (womenOnly ? Boolean(ride.womenOnly) : true))
    .filter((ride) => (womenDriver ? ride.driverGender === 'woman' : true))
    .filter((ride) => (verifiedDriver ? Boolean(ride.driverVerified) : true));

  if (sortBy === 'time') {
    combined.sort((a, b) => {
      if (!a.departureTime && !b.departureTime) return 0;
      if (!a.departureTime) return 1;
      if (!b.departureTime) return -1;
      return a.departureTime.localeCompare(b.departureTime);
    });
  } else if (sortBy === 'fare') {
    combined.sort((a, b) => {
      const aHas = typeof a.fare === 'number';
      const bHas = typeof b.fare === 'number';
      if (!aHas && !bHas) return 0;
      if (!aHas) return 1;
      if (!bHas) return -1;
      return a.fare - b.fare;
    });
  }

  return combined;
}

export function createBookingRecord({
  ride,
  seats,
  passengerId = 'legacy-passenger',
  passengerName = 'Guest Passenger',
  bookings = [],
  today = getLocalTodayISO(),
  now = new Date(),
}) {
  const normalizedRide = normalizeRide(ride);
  if (!normalizedRide) {
    return { ok: false, error: 'Ride information is missing or invalid.' };
  }

  if (isPastDate(normalizedRide.date, today)) {
    return { ok: false, error: 'Past rides can no longer be booked.' };
  }

  const existingConfirmed = bookings.some(
    (b) =>
      b.rideId === normalizedRide.id &&
      b.status === 'confirmed' &&
      (b.passengerId || 'legacy-passenger') === passengerId
  );
  if (existingConfirmed) {
    return {
      ok: false,
      error: 'You already have a confirmed booking for this ride.',
    };
  }

  const requestedSeats = toSeatCount(seats, 1);
  if (normalizedRide.vehicle === 'Bike' && requestedSeats > 1) {
    return { ok: false, error: 'Bike rides allow at most 1 passenger seat.' };
  }

  const available = getAvailableSeats(normalizedRide, bookings);
  if (requestedSeats > available) {
    return {
      ok: false,
      error:
        available === 0
          ? 'This ride is now full.'
          : `Only ${available} ${available === 1 ? 'seat is' : 'seats are'} left on this ride.`,
    };
  }

  const booking = {
    id: `booking-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    rideId: normalizedRide.id,
    passengerId,
    passengerName,
    rideSnapshot: normalizedRide,
    seats: requestedSeats,
    status: 'confirmed',
    createdAt: now.toISOString(),
  };

  return {
    ok: true,
    booking,
    bookings: [booking, ...bookings],
  };
}

export function cancelBookingRecord(bookingId, bookings = [], passengerId = null) {
  const target = bookings.find((b) => b.id === bookingId);
  if (!target || target.status !== 'confirmed') {
    return { ok: false, bookings };
  }
  if (passengerId && target.passengerId !== passengerId) {
    return { ok: false, bookings };
  }
  const updated = bookings.map((b) =>
    b.id === bookingId ? { ...b, status: 'cancelled' } : b
  );
  return { ok: true, cancelledBooking: target, bookings: updated };
}

export function restoreBookingRecord(
  bookingId,
  ride,
  bookings = [],
  today = getLocalTodayISO()
) {
  const target = bookings.find((b) => b.id === bookingId);
  if (!target) return { ok: false, error: 'Booking not found.', bookings };

  const targetRide = normalizeRide(ride || target.rideSnapshot);
  if (isPastDate(targetRide.date, today)) {
    return { ok: false, error: 'Past bookings cannot be restored.', bookings };
  }

  const alreadyConfirmed = bookings.some(
    (b) =>
      b.id !== bookingId &&
      b.rideId === target.rideId &&
      b.passengerId === target.passengerId &&
      b.status === 'confirmed'
  );
  if (alreadyConfirmed) {
    return {
      ok: false,
      error: 'You already have another confirmed booking for this ride.',
      bookings,
    };
  }

  const available = getAvailableSeats(targetRide, bookings);
  if (toSeatCount(target.seats, 1) > available) {
    return {
      ok: false,
      error: 'Seats are no longer available to restore this booking.',
      bookings,
    };
  }

  const updated = bookings.map((b) =>
    b.id === bookingId ? { ...b, status: 'confirmed' } : b
  );
  return { ok: true, bookings: updated };
}

export function markBookingsCancelledByDriver(rideId, bookings = []) {
  const affectedIds = [];
  const updated = bookings.map((b) => {
    if (b.rideId === rideId && b.status === 'confirmed') {
      affectedIds.push(b.id);
      return { ...b, status: 'cancelled_by_driver' };
    }
    return b;
  });
  return { affectedIds, bookings: updated };
}

export function restoreDriverCancelledBookings(affectedIds = [], bookings = []) {
  if (!affectedIds.length) return bookings;
  const idSet = new Set(affectedIds);
  return bookings.map((b) =>
    idSet.has(b.id) && b.status === 'cancelled_by_driver'
      ? { ...b, status: 'confirmed' }
      : b
  );
}

export function calculateMileageMetrics(logs = [], fuelType = 'Petrol') {
  const unit = getEfficiencyUnit(fuelType);
  const sorted = (Array.isArray(logs) ? logs : [])
    .filter(
      (item) =>
        item &&
        Number.isFinite(Number(item.odometerKm)) &&
        Number(item.odometerKm) >= 0 &&
        Number.isFinite(Number(item.fuelAmount)) &&
        Number(item.fuelAmount) > 0
    )
    .map((item) => ({
      ...item,
      odometerKm: Number(item.odometerKm),
      fuelAmount: Number(item.fuelAmount),
      pricePerUnit: Math.max(0, Number(item.pricePerUnit) || 0),
      fullTank: Boolean(item.fullTank),
    }))
    .sort((a, b) => a.odometerKm - b.odometerKm);

  const points = [];
  let lastFullIndex = -1;

  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    if (!entry.fullTank) continue;

    if (lastFullIndex !== -1) {
      const prevFull = sorted[lastFullIndex];
      const distance = entry.odometerKm - prevFull.odometerKm;
      if (distance > 0) {
        let fuelSum = 0;
        let costSum = 0;
        for (let j = lastFullIndex + 1; j <= i; j += 1) {
          fuelSum += sorted[j].fuelAmount;
          costSum += sorted[j].fuelAmount * sorted[j].pricePerUnit;
        }
        if (fuelSum > 0) {
          points.push({
            id: entry.id || `pt-${i}`,
            date: entry.date || '',
            odometerKm: entry.odometerKm,
            distanceKm: distance,
            fuelUsed: fuelSum,
            efficiency: Number((distance / fuelSum).toFixed(2)),
            costPerKm: Number((costSum / distance).toFixed(2)),
          });
        }
      }
    }
    lastFullIndex = i;
  }

  const totalDistance = points.reduce((s, p) => s + p.distanceKm, 0);
  const totalFuel = points.reduce((s, p) => s + p.fuelUsed, 0);
  const totalCost = points.reduce((s, p) => s + p.costPerKm * p.distanceKm, 0);

  const latest = points.length > 0 ? points[points.length - 1] : null;
  const averageEfficiency =
    totalFuel > 0 ? Number((totalDistance / totalFuel).toFixed(2)) : null;
  const averageCostPerKm =
    totalDistance > 0 ? Number((totalCost / totalDistance).toFixed(2)) : null;
  const latestPricePerUnit =
    sorted.length > 0 ? sorted[sorted.length - 1].pricePerUnit : 0;

  return {
    unit,
    points,
    latestEfficiency: latest ? latest.efficiency : null,
    averageEfficiency,
    averageCostPerKm,
    latestPricePerUnit,
  };
}

export function calculateFareBreakdown({
  distanceKm,
  mileage,
  fuelPrice,
  tolls = 0,
  passengerSeats = 1,
}) {
  const dist = Math.max(0, Number(distanceKm) || 0);
  const eff = Number(mileage);
  const price = Math.max(0, Number(fuelPrice) || 0);
  const tollAmount = Math.max(0, Number(tolls) || 0);
  const seats = toSeatCount(passengerSeats, 1);
  const totalPeople = seats + 1; // passenger seats + 1 driver

  if (!Number.isFinite(eff) || eff <= 0) {
    const fallbackTotal = tollAmount;
    const rawPerSeat = fallbackTotal / totalPeople;
    const suggestedPerSeat =
      rawPerSeat >= 10
        ? Math.round(rawPerSeat / 10) * 10
        : Math.round(rawPerSeat);

    return {
      ok: false,
      reason: 'missing_mileage',
      distanceKm: dist,
      fuelUsed: 0,
      fuelCost: 0,
      tolls: tollAmount,
      totalCost: Number(fallbackTotal.toFixed(2)),
      totalPeople,
      exactPerSeat: Number(rawPerSeat.toFixed(2)),
      suggestedPerSeat,
    };
  }

  const fuelUsed = dist / eff;
  const fuelCost = fuelUsed * price;
  const totalCost = fuelCost + tollAmount;
  const exactPerSeat = totalCost / totalPeople;
  const suggestedPerSeat =
    exactPerSeat >= 10
      ? Math.round(exactPerSeat / 10) * 10
      : Math.round(exactPerSeat);

  return {
    ok: true,
    reason: null,
    distanceKm: dist,
    fuelUsed: Number(fuelUsed.toFixed(2)),
    fuelCost: Number(fuelCost.toFixed(2)),
    tolls: tollAmount,
    totalCost: Number(totalCost.toFixed(2)),
    totalPeople,
    exactPerSeat: Number(exactPerSeat.toFixed(2)),
    suggestedPerSeat,
  };
}

function diffDaysISO(targetISO, todayISO) {
  if (!isValidISODate(targetISO) || !isValidISODate(todayISO)) return null;
  const [ty, tm, td] = targetISO.split('-').map(Number);
  const [cy, cm, cd] = todayISO.split('-').map(Number);
  const tDate = new Date(ty, tm - 1, td);
  const cDate = new Date(cy, cm - 1, cd);
  return Math.round((tDate - cDate) / (1000 * 60 * 60 * 24));
}

export function evaluateMaintenanceAlerts(record, today = getLocalTodayISO()) {
  if (!record || typeof record !== 'object') return [];
  const alerts = [];

  const dateChecks = [
    { key: 'serviceDueDate', label: 'Service' },
    { key: 'insuranceExpiry', label: 'Insurance' },
    { key: 'pucExpiry', label: 'PUC' },
  ];

  dateChecks.forEach(({ key, label }) => {
    const val = record[key];
    if (!isValidISODate(val)) return;
    const days = diffDaysISO(val, today);
    if (days === null) return;
    if (days < 0) {
      alerts.push({
        key,
        label,
        status: 'overdue',
        detail: `${label} overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}`,
      });
    } else if (days <= 30) {
      alerts.push({
        key,
        label,
        status: 'due_soon',
        detail:
          days === 0
            ? `${label} due today`
            : `${label} due in ${days} day${days === 1 ? '' : 's'}`,
      });
    } else {
      alerts.push({
        key,
        label,
        status: 'ok',
        detail: `${label} valid (${val})`,
      });
    }
  });

  const dueKm = Number(record.serviceDueKm);
  const currentKm = Number(record.currentOdometerKm);
  if (Number.isFinite(dueKm) && dueKm > 0 && Number.isFinite(currentKm) && currentKm >= 0) {
    const remainingKm = dueKm - currentKm;
    if (remainingKm <= 0) {
      alerts.push({
        key: 'serviceDueKm',
        label: 'Service km',
        status: 'overdue',
        detail: `Service overdue by ${Math.abs(remainingKm)} km`,
      });
    } else if (remainingKm <= 500) {
      alerts.push({
        key: 'serviceDueKm',
        label: 'Service km',
        status: 'due_soon',
        detail: `Service due in ${remainingKm} km`,
      });
    } else {
      alerts.push({
        key: 'serviceDueKm',
        label: 'Service km',
        status: 'ok',
        detail: `${remainingKm} km until service`,
      });
    }
  }

  return alerts;
}

// =========================
// SAAS: COST-SHARING, HOLDS, SIMULATED UPI, SAFETY & RATE LIMITS
// =========================

export const GENDERS = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const HOLD_DURATION_MINUTES = 10;

let rawPlatformFee = '0';
try {
  rawPlatformFee = process.env.PLATFORM_FEE_PAISE || '0';
} catch {
  rawPlatformFee = '0';
}

export const DEFAULT_PLATFORM_FEE_PAISE = Math.max(
  0,
  Number(rawPlatformFee) || 0
);

export function checkRateLimitTimestamps(
  timestamps = [],
  nowMs = Date.now(),
  maxAttempts = 5,
  windowMs = 60_000
) {
  const fresh = (Array.isArray(timestamps) ? timestamps : []).filter(
    (ts) => typeof ts === 'number' && nowMs - ts < windowMs
  );
  if (fresh.length >= maxAttempts) {
    const oldest = Math.min(...fresh);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowMs - (nowMs - oldest)) / 1000)
    );
    return { allowed: false, retryAfterSeconds, nextTimestamps: fresh };
  }
  return {
    allowed: true,
    retryAfterSeconds: 0,
    nextTimestamps: [...fresh, nowMs],
  };
}

export function calculateCostSharingCap({
  distanceKm,
  mileage,
  fuelPrice,
  tolls = 0,
  totalSeats = 1,
}) {
  const breakdown = calculateFareBreakdown({
    distanceKm,
    mileage,
    fuelPrice,
    tolls,
    passengerSeats: totalSeats,
  });
  // Cost cap is total trip cost divided by everyone travelling (totalSeats + 1 driver)
  const capRupees = breakdown.ok ? Math.ceil(breakdown.exactPerSeat) : 0;
  return {
    ...breakdown,
    costCapPerSeatRupees: capRupees,
    costCapPaise: capRupees * 100,
  };
}

export function calculateCheckoutAmounts({
  farePerSeatRupees = 0,
  seats = 1,
  platformFeePaise = DEFAULT_PLATFORM_FEE_PAISE,
}) {
  const unitPaise = Math.max(0, Math.round((Number(farePerSeatRupees) || 0) * 100));
  const seatCount = toSeatCount(seats, 1);
  const fareSubtotalPaise = unitPaise * seatCount;
  const feePaise = Math.max(0, Math.round(Number(platformFeePaise) || 0));
  return {
    fareSubtotalPaise,
    platformFeePaise: feePaise,
    amountPaise: fareSubtotalPaise + feePaise,
  };
}

export function isUserBlocked(userA, userB, blockedPairs = []) {
  if (!userA || !userB || !Array.isArray(blockedPairs)) return false;
  return blockedPairs.some(
    (pair) =>
      (pair.blockerId === userA && pair.blockedId === userB) ||
      (pair.blockerId === userB && pair.blockedId === userA)
  );
}

export function expireStaleHolds(bookings = [], now = new Date()) {
  const nowISO = now.toISOString();
  return (Array.isArray(bookings) ? bookings : []).map((b) => {
    if (b.status === 'held' && b.holdExpiresAt && b.holdExpiresAt < nowISO) {
      return { ...b, status: 'expired' };
    }
    return b;
  });
}

export function getActiveReservedSeats(rideId, bookings = [], now = new Date()) {
  const clean = expireStaleHolds(bookings, now);
  return clean.reduce(
    (acc, b) => {
      if (b.rideId !== rideId) return acc;
      if (b.status === 'confirmed' || b.status === 'held') {
        const s = toSeatCount(b.seats, 0);
        const w = Math.max(0, Number(b.womenSeatsCount) || 0);
        return {
          totalTaken: acc.totalTaken + s,
          womenTaken: acc.womenTaken + w,
        };
      }
      return acc;
    },
    { totalTaken: 0, womenTaken: 0 }
  );
}

export function holdSeatsRecord({
  ride,
  seats,
  passengerProfile,
  companions = [],
  bookings = [],
  blockedPairs = [],
  today = getLocalTodayISO(),
  now = new Date(),
}) {
  const normalizedRide = normalizeRide(ride);
  if (!normalizedRide) {
    return { ok: false, error: 'Ride not found.' };
  }
  if (isPastDate(normalizedRide.date, today)) {
    return { ok: false, error: 'Past rides cannot be booked.' };
  }
  if (!passengerProfile?.id) {
    return { ok: false, error: 'Sign in as a passenger to hold seats.' };
  }
  if (passengerProfile.isSuspended) {
    return { ok: false, error: 'Your account is suspended.' };
  }
  if (normalizedRide.driverId && normalizedRide.driverId === passengerProfile.id) {
    return { ok: false, error: 'Drivers cannot book their own ride.' };
  }
  if (
    normalizedRide.driverId &&
    isUserBlocked(passengerProfile.id, normalizedRide.driverId, blockedPairs)
  ) {
    return { ok: false, error: 'Booking unavailable because one user blocked the other.' };
  }

  const cleanBookings = expireStaleHolds(bookings, now);
  const existingActive = cleanBookings.some(
    (b) =>
      b.rideId === normalizedRide.id &&
      b.passengerId === passengerProfile.id &&
      (b.status === 'held' || b.status === 'confirmed')
  );
  if (existingActive) {
    return {
      ok: false,
      error: 'You already have an active hold or confirmed booking on this ride.',
    };
  }

  const requestedSeats = toSeatCount(seats, 1);
  if (normalizedRide.vehicle === 'Bike' && requestedSeats > 1) {
    return { ok: false, error: 'Bike rides allow 1 passenger seat.' };
  }

  const expectedCompanions = Math.max(0, requestedSeats - 1);
  const compList = Array.isArray(companions) ? companions.slice(0, expectedCompanions) : [];
  if (compList.length < expectedCompanions) {
    return { ok: false, error: 'Declare gender for every companion seat.' };
  }

  let womenCount = passengerProfile.genderSelfDeclared === 'woman' ? 1 : 0;
  let nonWomenCount = passengerProfile.genderSelfDeclared === 'woman' ? 0 : 1;
  compList.forEach((comp) => {
    if (comp?.gender === 'woman') {
      womenCount += 1;
    } else {
      nonWomenCount += 1;
    }
  });

  if (normalizedRide.womenOnly && nonWomenCount > 0) {
    return {
      ok: false,
      error: 'This is a women-only ride (woman driver and women passengers only).',
    };
  }

  const { totalTaken, womenTaken } = getActiveReservedSeats(
    normalizedRide.id,
    cleanBookings,
    now
  );
  const available = Math.max(0, normalizedRide.seats - totalTaken);
  if (requestedSeats > available) {
    return {
      ok: false,
      error:
        available === 0
          ? 'This ride is full.'
          : `Only ${available} ${available === 1 ? 'seat' : 'seats'} left.`,
    };
  }

  const womenReserved = Math.max(0, Number(normalizedRide.womenReservedSeats) || 0);
  if (womenReserved > 0) {
    const unreservedTotal = Math.max(0, normalizedRide.seats - womenReserved);
    const nonWomenTaken = Math.max(0, totalTaken - womenTaken);
    const unreservedLeft = Math.max(0, unreservedTotal - nonWomenTaken);
    if (nonWomenCount > unreservedLeft) {
      return {
        ok: false,
        error: 'Remaining seats on this ride are reserved for women passengers.',
      };
    }
  }

  const holdExpiresAt = new Date(
    now.getTime() + HOLD_DURATION_MINUTES * 60 * 1000
  ).toISOString();

  const booking = {
    id: `booking-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    rideId: normalizedRide.id,
    passengerId: passengerProfile.id,
    passengerName: passengerProfile.name || passengerProfile.fullName || 'Passenger',
    rideSnapshot: normalizedRide,
    seats: requestedSeats,
    womenSeatsCount: womenCount,
    companions: compList,
    status: 'held',
    holdExpiresAt,
    rideStartCode: '',
    rideStartedAt: null,
    completedAt: null,
    createdAt: now.toISOString(),
  };

  return {
    ok: true,
    booking,
    bookings: [booking, ...cleanBookings],
  };
}

export function confirmSimulatedPaymentRecord({
  bookingId,
  passengerId,
  idempotencyKey,
  bookings = [],
  payments = [],
  ledger = [],
  platformFeePaise = DEFAULT_PLATFORM_FEE_PAISE,
  now = new Date(),
}) {
  const existingPayment = (Array.isArray(payments) ? payments : []).find(
    (p) => p.idempotencyKey === idempotencyKey && p.status === 'captured'
  );
  if (existingPayment) {
    const existingBooking = bookings.find((b) => b.id === existingPayment.bookingId);
    return {
      ok: true,
      idempotentReplay: true,
      payment: existingPayment,
      booking: existingBooking,
      bookings,
      payments,
      ledger,
    };
  }

  const cleanBookings = expireStaleHolds(bookings, now);
  const booking = cleanBookings.find((b) => b.id === bookingId);
  if (!booking || booking.passengerId !== passengerId) {
    return { ok: false, error: 'Booking hold not found.' };
  }
  if (booking.status === 'expired' || (booking.holdExpiresAt && booking.holdExpiresAt < now.toISOString())) {
    return { ok: false, error: 'Your 10-minute seat hold expired. Please hold seats again.' };
  }
  if (booking.status !== 'held') {
    return { ok: false, error: `Booking is already ${booking.status}.` };
  }

  const amounts = calculateCheckoutAmounts({
    farePerSeatRupees: booking.rideSnapshot?.fare || 0,
    seats: booking.seats,
    platformFeePaise,
  });

  const startCode = String(Math.floor(1000 + Math.random() * 9000));
  const confirmedBooking = {
    ...booking,
    status: 'confirmed',
    holdExpiresAt: null,
    rideStartCode: startCode,
  };

  const payment = {
    id: `pay-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    bookingId: booking.id,
    passengerId,
    idempotencyKey,
    paymentMode: 'simulated_upi',
    fareSubtotalPaise: amounts.fareSubtotalPaise,
    platformFeePaise: amounts.platformFeePaise,
    amountPaise: amounts.amountPaise,
    currency: 'INR',
    status: 'captured',
    refundAmountPaise: 0,
    createdAt: now.toISOString(),
  };

  const ledgerEntry =
    booking.rideSnapshot?.driverId && amounts.fareSubtotalPaise > 0
      ? [
          {
            id: `led-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
            driverId: booking.rideSnapshot.driverId,
            rideId: booking.rideId,
            bookingId: booking.id,
            entryType: 'fare_credit',
            amountPaise: amounts.fareSubtotalPaise,
            createdAt: now.toISOString(),
          },
          ...ledger,
        ]
      : ledger;

  return {
    ok: true,
    idempotentReplay: false,
    payment,
    booking: confirmedBooking,
    bookings: cleanBookings.map((b) => (b.id === booking.id ? confirmedBooking : b)),
    payments: [payment, ...payments],
    ledger: ledgerEntry,
  };
}

export function calculateRefundPolicy(
  rideDate,
  departureTime = '08:00',
  fareSubtotalPaise = 0,
  byDriver = false,
  now = new Date()
) {
  if (byDriver) {
    return {
      percent: 100,
      refundPaise: Math.max(0, fareSubtotalPaise),
      policyLabel: '100% refund (driver cancelled)',
    };
  }
  const timePart = /^\d{2}:\d{2}/.test(departureTime) ? departureTime : '08:00';
  const target = new Date(`${rideDate}T${timePart}:00`);
  if (Number.isNaN(target.getTime())) {
    return { percent: 100, refundPaise: fareSubtotalPaise, policyLabel: '100% refund' };
  }
  const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
  if (hoursUntil >= 24) {
    return {
      percent: 100,
      refundPaise: fareSubtotalPaise,
      policyLabel: '100% refund (24h+ notice)',
    };
  }
  if (hoursUntil >= 2) {
    return {
      percent: 50,
      refundPaise: Math.round(fareSubtotalPaise * 0.5),
      policyLabel: '50% refund (2–24h notice)',
    };
  }
  return {
    percent: 0,
    refundPaise: 0,
    policyLabel: 'No refund (< 2h before departure)',
  };
}

export function cancelBookingWithRefundRecord({
  bookingId,
  actorId,
  byDriver = false,
  bookings = [],
  payments = [],
  ledger = [],
  now = new Date(),
}) {
  const booking = bookings.find((b) => b.id === bookingId);
  if (!booking || booking.status !== 'confirmed') {
    return { ok: false, error: 'Only confirmed bookings can be cancelled.' };
  }
  if (!byDriver && booking.passengerId !== actorId) {
    return { ok: false, error: 'Unauthorized cancellation.' };
  }

  const payment = payments.find(
    (p) => p.bookingId === booking.id && p.status === 'captured'
  );
  const refundInfo = calculateRefundPolicy(
    booking.rideSnapshot?.date,
    booking.rideSnapshot?.departureTime,
    payment?.fareSubtotalPaise || 0,
    byDriver,
    now
  );

  const nextStatus = byDriver ? 'cancelled_by_driver' : 'cancelled';
  const nextBookings = bookings.map((b) =>
    b.id === booking.id ? { ...b, status: nextStatus } : b
  );

  const nextPayments = payment
    ? payments.map((p) =>
        p.id === payment.id
          ? {
              ...p,
              status: refundInfo.refundPaise > 0 ? 'refunded' : p.status,
              refundAmountPaise: refundInfo.refundPaise,
            }
          : p
      )
    : payments;

  const nextLedger =
    booking.rideSnapshot?.driverId && refundInfo.refundPaise > 0
      ? [
          {
            id: `led-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
            driverId: booking.rideSnapshot.driverId,
            rideId: booking.rideId,
            bookingId: booking.id,
            entryType: 'refund_debit',
            amountPaise: refundInfo.refundPaise,
            createdAt: now.toISOString(),
          },
          ...ledger,
        ]
      : ledger;

  return {
    ok: true,
    refundInfo,
    bookings: nextBookings,
    payments: nextPayments,
    ledger: nextLedger,
  };
}

export function maskContactInfo(text, isConfirmed) {
  const raw = String(text || '');
  if (isConfirmed) return raw;
  return raw
    .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[phone hidden until confirmed]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email hidden until confirmed]');
}

export function computeRatingStats(userId, ratings = []) {
  const relevant = (Array.isArray(ratings) ? ratings : []).filter(
    (r) => r.rateeId === userId
  );
  if (relevant.length === 0) return { average: null, count: 0 };
  const total = relevant.reduce((sum, r) => sum + (Number(r.score) || 0), 0);
  return {
    average: Number((total / relevant.length).toFixed(1)),
    count: relevant.length,
  };
}
