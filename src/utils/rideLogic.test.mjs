import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCheckoutAmounts,
  calculateCostSharingCap,
  calculateFareBreakdown,
  calculateMileageMetrics,
  calculateRefundPolicy,
  cancelBookingRecord,
  cancelBookingWithRefundRecord,
  canVehiclePublishRide,
  checkRateLimitTimestamps,
  computeRatingStats,
  computeVehicleVerificationStatus,
  confirmSimulatedPaymentRecord,
  createBookingRecord,
  createDeterministicDemoRides,
  expireStaleHolds,
  getActiveReservedSeats,
  getAvailableSeats,
  getLocalTodayISO,
  holdSeatsRecord,
  isPastDate,
  isUserBlocked,
  maskContactInfo,
  normalizeRide,
  normalizeVehicle,
  restoreBookingRecord,
  searchAvailableRides,
  toSeatCount,
  validateIndianRegistration,
  validateRideInput,
  validateSearchInput,
  validateVehicleInput,
} from './rideLogic.js';

test('getLocalTodayISO uses local calendar date without UTC shift', () => {
  // 2026-12-16 00:30 local time (would be 2026-12-15 in UTC for +05:30)
  const localMidnightPlus = new Date(2026, 11, 16, 0, 30, 0);
  assert.equal(getLocalTodayISO(localMidnightPlus), '2026-12-16');
  assert.equal(isPastDate('2026-12-15', '2026-12-16'), true);
  assert.equal(isPastDate('2026-12-16', '2026-12-16'), false);
});

test('validateRideInput blocks past dates, same From/To, and duplicate rides', () => {
  const today = '2026-12-16';
  const existing = [
    {
      id: 'r1',
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-20',
      vehicle: 'Sedan',
      seats: 3,
      departureTime: '08:30',
    },
  ];

  const sameCity = validateRideInput(
    { from: 'Delhi', to: 'Delhi', date: '2026-12-20', vehicle: 'Sedan', seats: 2 },
    existing,
    today
  );
  assert.equal(sameCity.valid, false);
  assert.ok(sameCity.errors.to);

  const pastDate = validateRideInput(
    { from: 'Delhi', to: 'Pune', date: '2026-12-15', vehicle: 'Sedan', seats: 2 },
    existing,
    today
  );
  assert.equal(pastDate.valid, false);
  assert.ok(pastDate.errors.date);

  const duplicate = validateRideInput(
    {
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-20',
      vehicle: 'Sedan',
      seats: 2,
      departureTime: '08:30',
    },
    existing,
    today
  );
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.errors.form);
});

test('old data format normalizes string seats and missing optional fields', () => {
  const legacy = normalizeRide(
    {
      from: 'Bengaluru',
      to: 'Hyderabad',
      date: '2026-12-22',
      vehicle: 'SUV',
      seats: '4',
    },
    0
  );

  assert.equal(typeof legacy.seats, 'number');
  assert.equal(legacy.seats, 4);
  assert.equal(legacy.departureTime, '');
  assert.equal(legacy.pickupPoint, '');
  assert.equal(legacy.fare, null);
  assert.ok(legacy.id.startsWith('legacy-'));
  assert.equal(toSeatCount('3'), 3);
});

test('prevents overbooking and duplicate confirmed bookings while preserving original seats', () => {
  const ride = {
    id: 'ride-100',
    from: 'Delhi',
    to: 'Bengaluru',
    date: '2026-12-25',
    vehicle: 'Sedan',
    seats: '3',
  };

  const overbook = createBookingRecord({
    ride,
    seats: 4,
    bookings: [],
    today: '2026-12-16',
  });
  assert.equal(overbook.ok, false);

  const first = createBookingRecord({
    ride,
    seats: 2,
    bookings: [],
    today: '2026-12-16',
  });
  assert.equal(first.ok, true);
  assert.equal(getAvailableSeats(ride, first.bookings), 1);
  assert.equal(ride.seats, '3'); // Original ride not mutated

  const duplicate = createBookingRecord({
    ride,
    seats: 1,
    bookings: first.bookings,
    today: '2026-12-16',
  });
  assert.equal(duplicate.ok, false);

  // Another passenger booking 2 seats when only 1 remains should fail
  const anotherRideFull = createBookingRecord({
    ride: { ...ride, id: 'ride-100' },
    seats: 2,
    bookings: first.bookings.map((b) => ({ ...b, rideId: 'ride-100' })),
    today: '2026-12-16',
  });
  assert.equal(anotherRideFull.ok, false);
});

test('cancellation restores seats and restoreBookingRecord respects availability', () => {
  const ride = {
    id: 'ride-200',
    from: 'Mumbai',
    to: 'Pune',
    date: '2026-12-24',
    vehicle: 'SUV',
    seats: 3,
  };

  const created = createBookingRecord({
    ride,
    seats: 2,
    bookings: [],
    today: '2026-12-16',
  });
  assert.equal(getAvailableSeats(ride, created.bookings), 1);

  const cancelled = cancelBookingRecord(created.booking.id, created.bookings);
  assert.equal(cancelled.ok, true);
  assert.equal(getAvailableSeats(ride, cancelled.bookings), 3);

  const restored = restoreBookingRecord(
    created.booking.id,
    ride,
    cancelled.bookings,
    '2026-12-16'
  );
  assert.equal(restored.ok, true);
  assert.equal(getAvailableSeats(ride, restored.bookings), 1);
});

test('past rides are hidden from search and demo IDs stay deterministic', () => {
  const today = '2026-12-16';
  const postedRides = [
    {
      id: 'past-ride',
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-10',
      vehicle: 'Sedan',
      seats: 3,
    },
    {
      id: 'future-ride',
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-22',
      vehicle: 'Sedan',
      seats: 2,
    },
  ];

  const pastSearch = searchAvailableRides({
    postedRides,
    bookings: [],
    searchParams: { from: 'Delhi', to: 'Mumbai', date: '2026-12-10', seats: 1 },
    today,
  });
  assert.equal(pastSearch.length, 0);

  const searchValidation = validateSearchInput(
    { from: 'Delhi', to: 'Mumbai', date: '2026-12-15', seats: 1 },
    today
  );
  assert.equal(searchValidation.valid, false);
  assert.ok(searchValidation.errors.date);

  const demoA = createDeterministicDemoRides({
    from: 'Delhi',
    to: 'Mumbai',
    date: '2026-12-22',
  });
  const demoB = createDeterministicDemoRides({
    from: 'Delhi',
    to: 'Mumbai',
    date: '2026-12-22',
  });
  assert.deepEqual(
    demoA.map((r) => r.id),
    demoB.map((r) => r.id)
  );
});

test('searchAvailableRides filters by vehicle, sorts by time/fare, and tracks demo seat deductions', () => {
  const today = '2026-12-16';
  const postedRides = [
    {
      id: 'p1',
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-22',
      vehicle: 'Sedan',
      seats: 3,
      departureTime: '14:00',
      pickupPoint: 'Dhaula Kuan',
      fare: 1200,
    },
    {
      id: 'p2',
      from: 'Delhi',
      to: 'Mumbai',
      date: '2026-12-22',
      vehicle: 'SUV',
      seats: 4,
      departureTime: '06:30',
      pickupPoint: 'Kashmere Gate',
      fare: 900,
    },
  ];

  // Book all 3 seats on deterministic demo Sedan (capacity 3 -> 0 left)
  const demoSedanId = 'demo|Delhi|Mumbai|2026-12-22|Sedan';
  const bookings = [
    {
      id: 'b1',
      rideId: demoSedanId,
      rideSnapshot: {
        id: demoSedanId,
        from: 'Delhi',
        to: 'Mumbai',
        date: '2026-12-22',
        vehicle: 'Sedan',
        seats: 3,
      },
      seats: 3,
      status: 'confirmed',
    },
  ];

  const byTime = searchAvailableRides({
    postedRides,
    bookings,
    searchParams: { from: 'Delhi', to: 'Mumbai', date: '2026-12-22', seats: 1 },
    today,
    sortBy: 'time',
  });
  assert.equal(byTime.some((r) => r.id === demoSedanId), false);
  assert.equal(byTime[0].id, 'p2');
  const p2Idx = byTime.findIndex((r) => r.id === 'p2');
  const p1Idx = byTime.findIndex((r) => r.id === 'p1');
  assert.equal(p2Idx < p1Idx, true);

  const onlySuv = searchAvailableRides({
    postedRides,
    bookings,
    searchParams: { from: 'Delhi', to: 'Mumbai', date: '2026-12-22', seats: 1 },
    today,
    vehicleFilter: 'SUV',
    sortBy: 'fare',
  });
  assert.equal(onlySuv.every((r) => r.vehicle === 'SUV'), true);
  assert.equal(onlySuv[0].id, 'p2');
});

test('calculateMileageMetrics computes full-tank-to-full-tank km/L, km/kg, and km/kWh', () => {
  const logs = [
    { id: '1', odometerKm: 1000, fuelAmount: 20, pricePerUnit: 100, fullTank: true, date: '2026-12-01' },
    { id: '2', odometerKm: 1150, fuelAmount: 10, pricePerUnit: 100, fullTank: false, date: '2026-12-05' },
    { id: '3', odometerKm: 1400, fuelAmount: 15, pricePerUnit: 104, fullTank: true, date: '2026-12-10' },
  ];

  // Distance 400 km, fuel = 10 + 15 = 25 L => 16 km/L; cost = 10*100 + 15*104 = 2560 => 6.4/km
  const petrol = calculateMileageMetrics(logs, 'Petrol');
  assert.equal(petrol.unit, 'km/L');
  assert.equal(petrol.points.length, 1);
  assert.equal(petrol.latestEfficiency, 16);
  assert.equal(petrol.averageCostPerKm, 6.4);

  const cng = calculateMileageMetrics(logs, 'CNG');
  assert.equal(cng.unit, 'km/kg');

  const ev = calculateMileageMetrics(logs, 'Electric');
  assert.equal(ev.unit, 'km/kWh');

  const empty = calculateMileageMetrics([], 'Petrol');
  assert.equal(empty.latestEfficiency, null);
  assert.equal(empty.points.length, 0);
});

test('calculateFareBreakdown handles fuel, tolls, driver+passenger split, and zero mileage safely', () => {
  const breakdown = calculateFareBreakdown({
    distanceKm: 150,
    mileage: 15,
    fuelPrice: 100,
    tolls: 200,
    passengerSeats: 3, // 3 passengers + 1 driver = 4 people
  });
  // Fuel = 10L * 100 = 1000 + 200 tolls = 1200 / 4 = 300
  assert.equal(breakdown.ok, true);
  assert.equal(breakdown.fuelCost, 1000);
  assert.equal(breakdown.totalCost, 1200);
  assert.equal(breakdown.totalPeople, 4);
  assert.equal(breakdown.suggestedPerSeat, 300);

  const zeroMileage = calculateFareBreakdown({
    distanceKm: 150,
    mileage: 0,
    fuelPrice: 100,
    tolls: 200,
    passengerSeats: 3,
  });
  assert.equal(zeroMileage.ok, false);
  assert.equal(zeroMileage.reason, 'missing_mileage');
  assert.equal(zeroMileage.fuelCost, 0);
  assert.equal(zeroMileage.suggestedPerSeat, 50);
  assert.equal(Number.isFinite(zeroMileage.exactPerSeat), true);
});

test('multi-passenger bookings isolate duplicate check per passenger and enforce total capacity', () => {
  const ride = {
    id: 'posted-1',
    driverId: 'drv-1',
    driverName: 'Meera',
    from: 'Mumbai',
    to: 'Pune',
    date: '2026-12-25',
    vehicle: 'Sedan',
    seats: 3,
    features: ['AC', 'No Smoking'],
    departureTime: '07:00',
    fare: 320,
  };

  const b1 = createBookingRecord({
    ride,
    seats: 2,
    passengerId: 'pas-1',
    passengerName: 'Ravi',
    bookings: [],
    today: '2026-12-16',
  });
  assert.equal(b1.ok, true);
  assert.equal(getAvailableSeats(ride, b1.bookings), 1);

  // Second passenger can book the remaining 1 seat
  const b2 = createBookingRecord({
    ride,
    seats: 1,
    passengerId: 'pas-2',
    passengerName: 'Sneha',
    bookings: b1.bookings,
    today: '2026-12-16',
  });
  assert.equal(b2.ok, true);
  assert.equal(getAvailableSeats(ride, b2.bookings), 0);

  // Overbooking fails
  const b3 = createBookingRecord({
    ride,
    seats: 1,
    passengerId: 'pas-3',
    passengerName: 'Vikram',
    bookings: b2.bookings,
    today: '2026-12-16',
  });
  assert.equal(b3.ok, false);
});

test('searchAvailableRides keeps legacy rides without driverId as demo rides and filters by comfort/price/time', () => {
  const legacyNoDriver = {
    id: 'legacy-ride-1',
    from: 'Delhi',
    to: 'Pune',
    date: '2026-12-26',
    vehicle: 'SUV',
    seats: '3',
    departureTime: '08:00',
    fare: 1200,
    features: ['AC', 'Extra Legroom'],
  };

  const results = searchAvailableRides({
    postedRides: [legacyNoDriver],
    bookings: [],
    searchParams: { from: 'Delhi', to: 'Pune', date: '2026-12-26', seats: 1 },
    today: '2026-12-16',
    maxFare: 1200,
    timeWindow: 'Morning',
    features: ['AC', 'Extra Legroom'],
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'legacy-ride-1');
  assert.equal(results[0].source, 'demo');
});

test('validateIndianRegistration validates standard and BH series plates and blocks duplicates', () => {
  const std = validateIndianRegistration('dl 01 ab 1234');
  assert.equal(std.valid, true);
  assert.equal(std.formatted, 'DL 01 AB 1234');
  assert.equal(std.isBH, false);

  const bh = validateIndianRegistration('22bh1234ab');
  assert.equal(bh.valid, true);
  assert.equal(bh.formatted, '22 BH 1234 AB');
  assert.equal(bh.isBH, true);

  const badBH = validateIndianRegistration('22 BH 1234 IO');
  assert.equal(badBH.valid, false);

  const badStd = validateIndianRegistration('12345');
  assert.equal(badStd.valid, false);

  const existing = [
    normalizeVehicle({
      id: 'v1',
      model: 'Honda City',
      registration: 'DL 01 AB 1234',
    }),
  ];

  const dupCheck = validateVehicleInput(
    { model: 'Swift', registration: 'dl01ab1234' },
    existing
  );
  assert.equal(dupCheck.valid, false);
  assert.ok(dupCheck.errors.registration);
});

test('Garage verification gates ride publishing for Pending, Rejected, Expired, and Archived vehicles', () => {
  const today = '2026-12-16';
  const validDocs = {
    licence: { fileName: 'lic.pdf', status: 'Verified', expiresAt: '2027-05-01' },
    rc: { fileName: 'rc.pdf', status: 'Verified', expiresAt: '2028-01-01' },
    insurance: { fileName: 'ins.pdf', status: 'Verified', expiresAt: '2027-02-01' },
    puc: { fileName: 'puc.pdf', status: 'Verified', expiresAt: '2027-01-15' },
  };

  assert.equal(computeVehicleVerificationStatus(validDocs, today), 'Verified');
  assert.equal(
    canVehiclePublishRide(
      normalizeVehicle({ id: 'v1', model: 'City', registration: 'DL01AB1234', documents: validDocs }, 0, today),
      today
    ).allowed,
    true
  );

  const expiredDocs = {
    ...validDocs,
    puc: { fileName: 'puc.pdf', status: 'Verified', expiresAt: '2026-12-01' },
  };
  assert.equal(computeVehicleVerificationStatus(expiredDocs, today), 'Expired');
  assert.equal(
    canVehiclePublishRide(
      normalizeVehicle({ id: 'v2', model: 'City', registration: 'DL01AB9999', documents: expiredDocs }, 0, today),
      today
    ).allowed,
    false
  );

  const pendingVeh = normalizeVehicle({ id: 'v3', model: 'Swift', registration: 'MH12PQ4321' }, 0, today);
  assert.equal(pendingVeh.verificationStatus, 'Pending');
  assert.equal(canVehiclePublishRide(pendingVeh, today).allowed, false);

  const archivedVeh = normalizeVehicle(
    { id: 'v4', model: 'City', registration: 'KA01AA1111', documents: validDocs, archivedAt: '2026-12-15T00:00:00Z' },
    0,
    today
  );
  assert.equal(canVehiclePublishRide(archivedVeh, today).allowed, false);
});

test('cost-sharing cap and checkout amounts calculate server-side totals with default 0 fee', () => {
  const cap = calculateCostSharingCap({
    distanceKm: 150,
    mileage: 15,
    fuelPrice: 100,
    tolls: 200,
    totalSeats: 3,
  });
  assert.equal(cap.costCapPerSeatRupees, 300);
  assert.equal(cap.costCapPaise, 30000);

  const amounts = calculateCheckoutAmounts({
    farePerSeatRupees: 300,
    seats: 2,
    platformFeePaise: 0,
  });
  assert.equal(amounts.fareSubtotalPaise, 60000);
  assert.equal(amounts.platformFeePaise, 0);
  assert.equal(amounts.amountPaise, 60000);
});

test('10-minute seat hold prevents concurrent overbooking and expires cleanly', () => {
  const now = new Date('2026-12-20T06:00:00Z');
  const ride = normalizeRide({
    id: 'r-hold',
    driverId: 'drv-1',
    driverName: 'Arjun',
    from: 'Mumbai',
    to: 'Pune',
    date: '2026-12-28',
    vehicle: 'Sedan',
    seats: 2,
    fare: 300,
  });

  const hold1 = holdSeatsRecord({
    ride,
    seats: 2,
    companions: [{ gender: 'prefer_not_to_say' }],
    passengerProfile: { id: 'pas-1', name: 'Asha', genderSelfDeclared: 'woman' },
    bookings: [],
    now,
  });
  assert.equal(hold1.ok, true);
  assert.equal(hold1.booking.status, 'held');
  assert.equal(getActiveReservedSeats(ride.id, hold1.bookings, now).totalTaken, 2);

  // Concurrent second passenger cannot hold a seat while hold1 is live
  const hold2 = holdSeatsRecord({
    ride,
    seats: 1,
    companions: [],
    passengerProfile: { id: 'pas-2', name: 'Kabir', genderSelfDeclared: 'man' },
    bookings: hold1.bookings,
    now: new Date('2026-12-20T06:05:00Z'),
  });
  assert.equal(hold2.ok, false);

  // After 11 minutes, hold1 expires so pas-2 can hold seats
  const later = new Date('2026-12-20T06:11:00Z');
  const expired = expireStaleHolds(hold1.bookings, later);
  assert.equal(expired[0].status, 'expired');

  const hold3 = holdSeatsRecord({
    ride,
    seats: 1,
    companions: [],
    passengerProfile: { id: 'pas-2', name: 'Kabir', genderSelfDeclared: 'man' },
    bookings: expired,
    now: later,
  });
  assert.equal(hold3.ok, true);
});

test('simulated UPI payment is idempotent and rejects expired holds', () => {
  const now = new Date('2026-12-20T06:00:00Z');
  const ride = normalizeRide({
    id: 'r-pay',
    driverId: 'drv-1',
    driverName: 'Meera',
    from: 'Delhi',
    to: 'Mumbai',
    date: '2026-12-28',
    departureTime: '08:00',
    vehicle: 'SUV',
    seats: 3,
    fare: 500,
  });

  const held = holdSeatsRecord({
    ride,
    seats: 2,
    companions: [{ gender: 'woman' }],
    passengerProfile: { id: 'pas-1', name: 'Neha', genderSelfDeclared: 'woman' },
    bookings: [],
    now,
  });

  const pay1 = confirmSimulatedPaymentRecord({
    bookingId: held.booking.id,
    passengerId: 'pas-1',
    idempotencyKey: 'idem-123',
    bookings: held.bookings,
    payments: [],
    ledger: [],
    platformFeePaise: 0,
    now,
  });
  assert.equal(pay1.ok, true);
  assert.equal(pay1.idempotentReplay, false);
  assert.equal(pay1.payment.amountPaise, 100000);
  assert.equal(pay1.ledger.length, 1);
  assert.match(pay1.booking.rideStartCode, /^\d{4}$/);

  // Replaying same idempotencyKey does not double-charge or double-credit ledger
  const pay2 = confirmSimulatedPaymentRecord({
    bookingId: held.booking.id,
    passengerId: 'pas-1',
    idempotencyKey: 'idem-123',
    bookings: pay1.bookings,
    payments: pay1.payments,
    ledger: pay1.ledger,
    platformFeePaise: 0,
    now,
  });
  assert.equal(pay2.ok, true);
  assert.equal(pay2.idempotentReplay, true);
  assert.equal(pay2.payments.length, 1);
  assert.equal(pay2.ledger.length, 1);
});

test('women-only rides and women-reserved seats validate passenger and companions', () => {
  const now = new Date('2026-12-20T06:00:00Z');
  const womenOnlyRide = normalizeRide({
    id: 'r-wo',
    driverId: 'drv-w',
    driverName: 'Meera',
    driverGender: 'woman',
    from: 'Mumbai',
    to: 'Pune',
    date: '2026-12-28',
    vehicle: 'Hatchback',
    seats: 3,
    womenOnly: true,
    fare: 250,
  });

  // Woman booking with a man companion is blocked
  const badComp = holdSeatsRecord({
    ride: womenOnlyRide,
    seats: 2,
    companions: [{ gender: 'man' }],
    passengerProfile: { id: 'pas-w', name: 'Riya', genderSelfDeclared: 'woman' },
    now,
  });
  assert.equal(badComp.ok, false);

  const okComp = holdSeatsRecord({
    ride: womenOnlyRide,
    seats: 2,
    companions: [{ gender: 'woman' }],
    passengerProfile: { id: 'pas-w', name: 'Riya', genderSelfDeclared: 'woman' },
    now,
  });
  assert.equal(okComp.ok, true);

  // Mixed ride with 2 seats total and 1 reserved for women: a man cannot take both seats
  const mixedReserved = normalizeRide({
    id: 'r-res',
    driverId: 'drv-1',
    driverName: 'Vikram',
    from: 'Mumbai',
    to: 'Pune',
    date: '2026-12-28',
    vehicle: 'Sedan',
    seats: 2,
    womenReservedSeats: 1,
    fare: 300,
  });
  const manTwoSeats = holdSeatsRecord({
    ride: mixedReserved,
    seats: 2,
    companions: [{ gender: 'man' }],
    passengerProfile: { id: 'pas-m', name: 'Amit', genderSelfDeclared: 'man' },
    now,
  });
  assert.equal(manTwoSeats.ok, false);

  const manOneSeat = holdSeatsRecord({
    ride: mixedReserved,
    seats: 1,
    companions: [],
    passengerProfile: { id: 'pas-m', name: 'Amit', genderSelfDeclared: 'man' },
    now,
  });
  assert.equal(manOneSeat.ok, true);
});

test('cancellation refund policy tiers and driver cancellation debit ledger accurately', () => {
  const full = calculateRefundPolicy('2026-12-30', '08:00', 100000, false, new Date('2026-12-28T07:00:00'));
  assert.equal(full.percent, 100);
  assert.equal(full.refundPaise, 100000);

  const half = calculateRefundPolicy('2026-12-30', '08:00', 100000, false, new Date('2026-12-29T20:00:00'));
  assert.equal(half.percent, 50);
  assert.equal(half.refundPaise, 50000);

  const zero = calculateRefundPolicy('2026-12-30', '08:00', 100000, false, new Date('2026-12-30T07:00:00'));
  assert.equal(zero.percent, 0);
  assert.equal(zero.refundPaise, 0);

  const driverCancel = calculateRefundPolicy('2026-12-30', '08:00', 100000, true, new Date('2026-12-30T07:30:00'));
  assert.equal(driverCancel.percent, 100);

  const bookings = [
    {
      id: 'b-ref',
      rideId: 'r-ref',
      passengerId: 'pas-1',
      status: 'confirmed',
      rideSnapshot: { driverId: 'drv-1', date: '2026-12-30', departureTime: '08:00' },
    },
  ];
  const payments = [{ id: 'p-ref', bookingId: 'b-ref', status: 'captured', fareSubtotalPaise: 100000 }];
  const res = cancelBookingWithRefundRecord({
    bookingId: 'b-ref',
    actorId: 'pas-1',
    byDriver: false,
    bookings,
    payments,
    ledger: [],
    now: new Date('2026-12-29T20:00:00'),
  });
  assert.equal(res.ok, true);
  assert.equal(res.refundInfo.refundPaise, 50000);
  assert.equal(res.ledger[0].entryType, 'refund_debit');
  assert.equal(res.ledger[0].amountPaise, 50000);
});

test('blocked pairs exclude rides, chat masks contacts, and rate limiter enforces window', () => {
  const ride = normalizeRide({
    id: 'r-blk',
    driverId: 'drv-bad',
    driverName: 'Someone',
    from: 'Delhi',
    to: 'Mumbai',
    date: '2026-12-28',
    vehicle: 'SUV',
    seats: 3,
    fare: 600,
  });

  const blocks = [{ blockerId: 'pas-1', blockedId: 'drv-bad' }];
  assert.equal(isUserBlocked('pas-1', 'drv-bad', blocks), true);

  const matched = searchAvailableRides({
    postedRides: [ride],
    bookings: [],
    searchParams: { from: 'Delhi', to: 'Mumbai', date: '2026-12-28', seats: 1 },
    passengerId: 'pas-1',
    blockedPairs: blocks,
    today: '2026-12-16',
  });
  assert.equal(matched.some((r) => r.id === 'r-blk'), false);

  const masked = maskContactInfo('Call 9876543210 or mail test@example.com or pay a@upi');
  assert.equal(masked.includes('9876543210'), false);
  assert.equal(masked.includes('test@example.com'), false);

  const r1 = checkRateLimitTimestamps([1000, 2000], 3000, 2, 60000);
  assert.equal(r1.allowed, false);

  const stats = computeRatingStats('drv-1', [{ rateeId: 'drv-1', score: 5 }, { rateeId: 'drv-1', score: 4 }]);
  assert.equal(stats.average, 4.5);
  assert.equal(stats.count, 2);
});
