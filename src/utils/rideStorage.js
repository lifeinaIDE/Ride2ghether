import {
  CITIES,
  COMFORT_FEATURES,
  DEFAULT_PLATFORM_FEE_PAISE,
  FUEL_TYPES,
  VEHICLE_TYPES,
  cancelBookingRecord,
  cancelBookingWithRefundRecord,
  checkRateLimitTimestamps,
  confirmSimulatedPaymentRecord,
  createBookingRecord,
  expireStaleHolds,
  getLocalTodayISO,
  holdSeatsRecord,
  markBookingsCancelledByDriver,
  normalizeBooking,
  normalizeFeatures,
  normalizeRide,
  normalizeVehicle,
  restoreBookingRecord,
  restoreDriverCancelledBookings,
  searchAvailableRides,
  toSeatCount,
  validateVehicleInput,
} from './rideLogic';

export { CITIES, COMFORT_FEATURES, FUEL_TYPES, VEHICLE_TYPES, getLocalTodayISO };

export const SKELETON_DELAY_MS = 600;
const CURRENT_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  SCHEMA_VERSION: 'rt_schema_version',
  USERS: 'rt_users',
  VEHICLES: 'rt_vehicles',
  MILEAGE_LOGS: 'rt_mileage_logs',
  MAINTENANCE: 'rt_maintenance',
  FARE_DRAFT: 'rt_fare_draft',
  LAST_RIDE: 'lastRide',
  POSTED_RIDES: 'postedRides',
  SEARCH_RESULTS: 'searchResults',
  SELECTED_RIDE: 'selectedRide',
  BOOKINGS: 'bookings',
  LAST_SEARCH: 'rt_last_search',
  PASSENGER_PREFS: 'rt_passenger_prefs',
  RESULTS_PREFS: 'rt_results_prefs',
  THEME_DRIVER: 'rt_theme_driver',
  THEME_PASSENGER: 'rt_theme_passenger',
  THEME_ADMIN: 'rt_theme_admin',
  THEME_PUBLIC: 'rt_theme',
  SOUND: 'rt_sound',
  DEMO_SEED_DONE: 'rt_demo_seed_done',
  PAYMENTS: 'rt_payments',
  LEDGER: 'rt_driver_ledger',
  TRIP_SHARES: 'rt_trip_shares',
  CHAT_MESSAGES: 'rt_chat_messages',
  REPORTS: 'rt_reports',
  USER_BLOCKS: 'rt_user_blocks',
  RATINGS: 'rt_ratings',
  AUDIT_LOGS: 'rt_admin_audit_logs',
  NOTIFICATIONS: 'rt_notifications',
  RATE_LIMITS: 'rt_rate_limits',
  LEGACY_IS_LOGGED_IN: 'isLoggedIn',
  LEGACY_ROLE: 'role',
};

const SESSION_KEY = 'rt_session';

function safeGetItem(key, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetItem(
  key,
  value,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(
  key,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function safeReadJSON(key, fallback, storage) {
  try {
    const raw = safeGetItem(key, storage);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJSON(key, value, storage) {
  try {
    return safeSetItem(key, JSON.stringify(value), storage);
  } catch {
    return false;
  }
}

// Non-destructive migration for existing RideTogether localStorage data
export function migrateStorageIfNeeded() {
  const current = Number(safeGetItem(STORAGE_KEYS.SCHEMA_VERSION)) || 0;
  if (current >= CURRENT_SCHEMA_VERSION) return;

  const existingRides = safeReadJSON(STORAGE_KEYS.POSTED_RIDES, []);
  if (Array.isArray(existingRides) && existingRides.length > 0) {
    const migratedRides = existingRides
      .map((ride, idx) => normalizeRide(ride, idx))
      .filter(Boolean);
    safeWriteJSON(STORAGE_KEYS.POSTED_RIDES, migratedRides);
  }

  const existingBookings = safeReadJSON(STORAGE_KEYS.BOOKINGS, []);
  if (Array.isArray(existingBookings) && existingBookings.length > 0) {
    const migratedBookings = existingBookings
      .map((b, idx) => normalizeBooking(b, idx))
      .filter(Boolean);
    safeWriteJSON(STORAGE_KEYS.BOOKINGS, migratedBookings);
  }

  safeRemoveItem(STORAGE_KEYS.LEGACY_IS_LOGGED_IN);
  safeRemoveItem(STORAGE_KEYS.LEGACY_ROLE);
  safeSetItem(STORAGE_KEYS.SCHEMA_VERSION, String(CURRENT_SCHEMA_VERSION));
}

export function subscribeStorageUpdates(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (event) => {
    if (!event.key || Object.values(STORAGE_KEYS).includes(event.key)) {
      callback(event.key);
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

/* =========================
   SESSION (Per-tab sessionStorage)
========================= */
export function getSessionUser() {
  migrateStorageIfNeeded();
  const sStore = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  const session = safeReadJSON(SESSION_KEY, null, sStore);
  if (!session || !session.userId || !session.role) return null;
  return session;
}

export function saveSessionUser(user) {
  const sStore = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  if (!user) {
    safeRemoveItem(SESSION_KEY, sStore);
    return;
  }
  const role =
    user.role === 'admin'
      ? 'admin'
      : user.role === 'passenger'
        ? 'passenger'
        : 'driver';
  safeWriteJSON(
    SESSION_KEY,
    {
      userId: user.id,
      role,
      name: user.name,
      contact: user.contact,
      genderSelfDeclared: user.genderSelfDeclared || 'prefer_not_to_say',
      genderVerified: Boolean(user.genderVerifiedAt),
    },
    sStore
  );
}

export function getDemoSeedDone() {
  return safeGetItem(STORAGE_KEYS.DEMO_SEED_DONE) === 'true';
}

export function markDemoSeedDone() {
  safeSetItem(STORAGE_KEYS.DEMO_SEED_DONE, 'true');
}

export function clearSessionUser() {
  const sStore = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  safeRemoveItem(SESSION_KEY, sStore);
}

/* =========================
   ACCOUNTS (rt_users)
========================= */
export function getUsers() {
  migrateStorageIfNeeded();
  const raw = safeReadJSON(STORAGE_KEYS.USERS, []);
  return Array.isArray(raw) ? raw : [];
}

export function findUserByContact(contact, role = null) {
  return getUsers().find(
    (u) => u.contact === contact && (role ? u.role === role : true)
  );
}

export function createUserAccount({
  role,
  name,
  contact,
  passwordHash,
  salt,
  iterations,
  genderSelfDeclared = 'prefer_not_to_say',
  privacyConsentAt = null,
}) {
  const users = getUsers();
  if (users.some((u) => u.contact === contact)) {
    return {
      ok: false,
      error: 'An account with this email or phone already exists.',
    };
  }

  const assignedRole = role === 'admin' ? 'admin' : role === 'driver' ? 'driver' : 'passenger';

  const user = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: assignedRole,
    name: String(name || '').trim(),
    contact,
    genderSelfDeclared,
    genderVerifiedAt: null,
    genderVerificationMethod: null,
    isSuspended: false,
    privacyConsentAt: privacyConsentAt || new Date().toISOString(),
    passwordHash,
    salt,
    iterations,
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.USERS, [...users, user]);
  return { ok: true, user };
}

export function getUserById(userId) {
  if (!userId) return null;
  return getUsers().find((u) => u.id === userId) || null;
}

export function updateOwnProfile(userId, patch) {
  if (!userId) return { ok: false, error: 'Not signed in.' };
  const users = getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: 'Profile not found.' };

  // Users cannot escalate role, suspension, or gender verification status
  const updated = {
    ...target,
    name:
      typeof patch.name === 'string' && patch.name.trim().length >= 2
        ? patch.name.trim()
        : target.name,
    genderSelfDeclared: patch.genderSelfDeclared || target.genderSelfDeclared || 'prefer_not_to_say',
  };
  safeWriteJSON(
    STORAGE_KEYS.USERS,
    users.map((u) => (u.id === userId ? updated : u))
  );
  const currentSession = getSessionUser();
  if (currentSession && currentSession.userId === userId) {
    saveSessionUser(updated);
  }
  return { ok: true, user: updated };
}

/* =========================
   THEME & SOUND PREFERENCES
========================= */
export function getWorkspaceTheme(workspace = 'public') {
  const key =
    workspace === 'driver'
      ? STORAGE_KEYS.THEME_DRIVER
      : workspace === 'passenger'
        ? STORAGE_KEYS.THEME_PASSENGER
        : workspace === 'admin'
          ? STORAGE_KEYS.THEME_ADMIN
          : STORAGE_KEYS.THEME_PUBLIC;
  const saved = safeGetItem(key);
  if (saved === 'light' || saved === 'dark') return saved;
  return workspace === 'driver' ? 'dark' : 'light';
}

export function saveWorkspaceTheme(workspace, theme) {
  const key =
    workspace === 'driver'
      ? STORAGE_KEYS.THEME_DRIVER
      : workspace === 'passenger'
        ? STORAGE_KEYS.THEME_PASSENGER
        : workspace === 'admin'
          ? STORAGE_KEYS.THEME_ADMIN
          : STORAGE_KEYS.THEME_PUBLIC;
  safeSetItem(key, theme === 'dark' ? 'dark' : 'light');
}

export function getSoundPreference() {
  return safeGetItem(STORAGE_KEYS.SOUND) !== 'false';
}

export function saveSoundPreference(enabled) {
  safeSetItem(STORAGE_KEYS.SOUND, String(Boolean(enabled)));
}

/* =========================
   GARAGE (rt_vehicles)
========================= */
function getAllVehicles() {
  const raw = safeReadJSON(STORAGE_KEYS.VEHICLES, []);
  if (!Array.isArray(raw)) return [];
  const today = getLocalTodayISO();
  return raw.map((v, idx) => normalizeVehicle(v, idx, today)).filter(Boolean);
}

export function getDriverVehicles(driverId, { includeArchived = false } = {}) {
  if (!driverId) return [];
  return getAllVehicles()
    .filter((v) => v.driverId === driverId && (includeArchived || !v.archivedAt))
    .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
}

export function saveDriverVehicle(driverId, vehicleData) {
  if (!driverId) {
    return { ok: false, error: 'Sign in as a driver to save vehicles.' };
  }

  const all = getAllVehicles();
  const driverVehicles = all.filter((v) => v.driverId === driverId);
  const validation = validateVehicleInput(vehicleData, driverVehicles);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors, error: Object.values(validation.errors)[0] };
  }

  const type = VEHICLE_TYPES.includes(vehicleData.type)
    ? vehicleData.type
    : 'Sedan';
  const seats = type === 'Bike' ? 1 : toSeatCount(vehicleData.seats, 3);
  const fuelType = FUEL_TYPES.includes(vehicleData.fuelType)
    ? vehicleData.fuelType
    : 'Petrol';

  const activeOthers = driverVehicles.filter((v) => !v.archivedAt && v.id !== vehicleData.id);
  const shouldBeDefault = Boolean(vehicleData.isDefault) || activeOthers.length === 0;

  let savedVehicle = null;
  let nextAll = [];

  if (vehicleData.id) {
    const existing = driverVehicles.find((v) => v.id === vehicleData.id);
    if (!existing) {
      return { ok: false, error: 'Vehicle not found in your garage.' };
    }
    savedVehicle = normalizeVehicle({
      ...existing,
      type,
      model: String(vehicleData.model || '').trim(),
      color: vehicleData.color || existing.color,
      registration: validation.normalizedRegistration,
      fuelType,
      seats,
      features: normalizeFeatures(vehicleData.features),
      isDefault: existing.archivedAt ? false : shouldBeDefault,
      documents: vehicleData.documents || existing.documents || {},
    });
    nextAll = all.map((v) => {
      if (v.id === existing.id) return savedVehicle;
      if (shouldBeDefault && v.driverId === driverId) return { ...v, isDefault: false };
      return v;
    });
  } else {
    savedVehicle = normalizeVehicle({
      id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      driverId,
      type,
      model: String(vehicleData.model || '').trim(),
      color: vehicleData.color || 'Pearl White',
      registration: validation.normalizedRegistration,
      fuelType,
      seats,
      features: normalizeFeatures(vehicleData.features),
      isDefault: shouldBeDefault,
      archivedAt: null,
      documents: vehicleData.documents || {},
      createdAt: new Date().toISOString(),
    });
    const clearedDefaults = shouldBeDefault
      ? all.map((v) => (v.driverId === driverId ? { ...v, isDefault: false } : v))
      : all;
    nextAll = [savedVehicle, ...clearedDefaults];
  }

  const wrote = safeWriteJSON(STORAGE_KEYS.VEHICLES, nextAll);
  if (!wrote) {
    return { ok: false, error: 'Could not persist vehicle to browser storage.' };
  }
  return { ok: true, vehicle: savedVehicle };
}

export function setDefaultDriverVehicle(driverId, vehicleId) {
  if (!driverId || !vehicleId) return false;
  const all = getAllVehicles();
  const target = all.find(
    (v) => v.id === vehicleId && v.driverId === driverId && !v.archivedAt
  );
  if (!target) return false;
  const nextAll = all.map((v) =>
    v.driverId === driverId ? { ...v, isDefault: v.id === vehicleId } : v
  );
  return safeWriteJSON(STORAGE_KEYS.VEHICLES, nextAll);
}

export function archiveDriverVehicle(driverId, vehicleId, archive = true) {
  if (!driverId || !vehicleId) return false;
  const all = getAllVehicles();
  let nextAll = all.map((v) => {
    if (v.id === vehicleId && v.driverId === driverId) {
      return {
        ...v,
        archivedAt: archive ? new Date().toISOString() : null,
        isDefault: archive ? false : v.isDefault,
      };
    }
    return v;
  });

  // Ensure an active vehicle remains default if any active vehicle exists
  const activeForDriver = nextAll.filter((v) => v.driverId === driverId && !v.archivedAt);
  if (activeForDriver.length > 0 && !activeForDriver.some((v) => v.isDefault)) {
    const firstActiveId = activeForDriver[0].id;
    nextAll = nextAll.map((v) =>
      v.id === firstActiveId ? { ...v, isDefault: true } : v
    );
  }

  return safeWriteJSON(STORAGE_KEYS.VEHICLES, nextAll);
}

export function saveVehicleDocument(driverId, vehicleId, docType, docPayload) {
  if (!driverId || !vehicleId || !docType) {
    return { ok: false, error: 'Missing vehicle or document details.' };
  }
  const all = getAllVehicles();
  const target = all.find((v) => v.id === vehicleId && v.driverId === driverId);
  if (!target) {
    return { ok: false, error: 'Vehicle not found.' };
  }

  const updatedVehicle = normalizeVehicle({
    ...target,
    documents: {
      ...(target.documents || {}),
      [docType]: docPayload,
    },
  });

  const nextAll = all.map((v) => (v.id === vehicleId ? updatedVehicle : v));
  const wrote = safeWriteJSON(STORAGE_KEYS.VEHICLES, nextAll);
  if (!wrote) {
    return { ok: false, error: 'Could not save document metadata.' };
  }
  return { ok: true, vehicle: updatedVehicle };
}

export function deleteDriverVehicle(driverId, vehicleId) {
  if (!driverId || !vehicleId) return [];
  const next = getAllVehicles().filter(
    (v) => !(v.id === vehicleId && v.driverId === driverId)
  );
  safeWriteJSON(STORAGE_KEYS.VEHICLES, next);
  return next.filter((v) => v.driverId === driverId);
}

/* =========================
   MILEAGE LOGS (rt_mileage_logs)
========================= */
function getAllMileageLogs() {
  const raw = safeReadJSON(STORAGE_KEYS.MILEAGE_LOGS, []);
  return Array.isArray(raw) ? raw : [];
}

export function getDriverMileageLogs(driverId, vehicleId = null) {
  if (!driverId) return [];
  return getAllMileageLogs().filter(
    (log) =>
      log.driverId === driverId && (vehicleId ? log.vehicleId === vehicleId : true)
  );
}

export function addMileageLog(driverId, logInput) {
  if (!driverId) return null;
  const all = getAllMileageLogs();
  const next = {
    id: `mil-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    driverId,
    vehicleId: logInput.vehicleId || '',
    odometerKm: Number(logInput.odometerKm),
    fuelAmount: Number(logInput.fuelAmount),
    pricePerUnit: Math.max(0, Number(logInput.pricePerUnit) || 0),
    fullTank: Boolean(logInput.fullTank),
    date: logInput.date || getLocalTodayISO(),
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.MILEAGE_LOGS, [next, ...all]);
  return next;
}

export function deleteMileageLog(driverId, logId) {
  const next = getAllMileageLogs().filter(
    (log) => !(log.id === logId && log.driverId === driverId)
  );
  safeWriteJSON(STORAGE_KEYS.MILEAGE_LOGS, next);
}

/* =========================
   MAINTENANCE (rt_maintenance)
========================= */
function getAllMaintenance() {
  const raw = safeReadJSON(STORAGE_KEYS.MAINTENANCE, []);
  return Array.isArray(raw) ? raw : [];
}

export function getDriverMaintenanceRecords(driverId) {
  if (!driverId) return [];
  return getAllMaintenance().filter((rec) => rec.driverId === driverId);
}

export function saveMaintenanceRecord(driverId, record) {
  if (!driverId || !record.vehicleId) return null;
  const all = getAllMaintenance();
  const existingIdx = all.findIndex(
    (item) => item.driverId === driverId && item.vehicleId === record.vehicleId
  );

  const nextRecord = {
    id:
      existingIdx >= 0
        ? all[existingIdx].id
        : `mnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    driverId,
    vehicleId: record.vehicleId,
    serviceDueDate: record.serviceDueDate || '',
    serviceDueKm: record.serviceDueKm !== '' ? Number(record.serviceDueKm) : '',
    currentOdometerKm:
      record.currentOdometerKm !== '' ? Number(record.currentOdometerKm) : '',
    insuranceExpiry: record.insuranceExpiry || '',
    pucExpiry: record.pucExpiry || '',
    tyrePressureNote: String(record.tyrePressureNote || '').trim(),
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    const updated = [...all];
    updated[existingIdx] = nextRecord;
    safeWriteJSON(STORAGE_KEYS.MAINTENANCE, updated);
  } else {
    safeWriteJSON(STORAGE_KEYS.MAINTENANCE, [...all, nextRecord]);
  }
  return nextRecord;
}

/* =========================
   FARE CALCULATOR DRAFT -> POST RIDE HANDOFF
========================= */
export function saveFareDraft(driverId, draft) {
  if (!driverId) return;
  safeWriteJSON(`${STORAGE_KEYS.FARE_DRAFT}:${driverId}`, draft);
}

export function getFareDraft(driverId) {
  if (!driverId) return null;
  return safeReadJSON(`${STORAGE_KEYS.FARE_DRAFT}:${driverId}`, null);
}

/* =========================
   RIDES (postedRides + lastRide)
========================= */
export function getAllPostedRides() {
  migrateStorageIfNeeded();
  const raw = safeReadJSON(STORAGE_KEYS.POSTED_RIDES, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((ride, idx) => normalizeRide(ride, idx)).filter(Boolean);
}

export function getDriverRides(driverId) {
  if (!driverId) return [];
  return getAllPostedRides().filter((ride) => ride.driverId === driverId);
}

export function getLastRide(driverId = null) {
  const last = normalizeRide(safeReadJSON(STORAGE_KEYS.LAST_RIDE, null));
  if (!last) return null;
  if (driverId && last.driverId !== driverId) return null;
  return last;
}

export function savePostedRide(ride, driverUser) {
  const posted = getAllPostedRides();
  const normalized = normalizeRide({
    ...ride,
    id: `posted-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    driverId: driverUser?.id || ride.driverId || null,
    driverName: driverUser?.name || ride.driverName || 'Driver',
    source: 'driver',
  });
  safeWriteJSON(STORAGE_KEYS.LAST_RIDE, normalized);
  safeWriteJSON(STORAGE_KEYS.POSTED_RIDES, [normalized, ...posted]);
  return normalized;
}

export function deletePostedRide(rideId, driverId) {
  const posted = getAllPostedRides();
  const index = posted.findIndex(
    (ride) => ride.id === rideId && (!driverId || ride.driverId === driverId)
  );
  if (index === -1) return null;

  const deletedRide = posted[index];
  const updatedPosted = posted.filter((ride) => ride.id !== rideId);
  safeWriteJSON(STORAGE_KEYS.POSTED_RIDES, updatedPosted);

  const bookings = getBookings();
  const { affectedIds, bookings: updatedBookings } =
    markBookingsCancelledByDriver(rideId, bookings);
  if (affectedIds.length > 0) {
    saveBookings(updatedBookings);
  }

  const lastRide = getLastRide();
  if (lastRide && lastRide.id === rideId) {
    safeRemoveItem(STORAGE_KEYS.LAST_RIDE);
  }

  return { deletedRide, index, affectedBookingIds: affectedIds };
}

export function restorePostedRide(ride, index = 0, affectedBookingIds = []) {
  if (!ride) return getAllPostedRides();
  const posted = getAllPostedRides().filter((item) => item.id !== ride.id);
  const clampedIndex = Math.max(0, Math.min(index, posted.length));
  const nextPosted = [
    ...posted.slice(0, clampedIndex),
    ride,
    ...posted.slice(clampedIndex),
  ];
  safeWriteJSON(STORAGE_KEYS.POSTED_RIDES, nextPosted);

  if (affectedBookingIds.length > 0) {
    const restoredBookings = restoreDriverCancelledBookings(
      affectedBookingIds,
      getBookings()
    );
    saveBookings(restoredBookings);
  }

  return nextPosted;
}

/* =========================
   BOOKINGS (bookings)
========================= */
export function getBookings() {
  migrateStorageIfNeeded();
  const raw = safeReadJSON(STORAGE_KEYS.BOOKINGS, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => normalizeBooking(item, idx)).filter(Boolean);
}

export function getPassengerBookings(passengerId) {
  if (!passengerId) return [];
  return getBookings().filter((b) => b.passengerId === passengerId);
}

export function saveBookings(bookings) {
  safeWriteJSON(STORAGE_KEYS.BOOKINGS, bookings);
}

export function createRideBooking({ ride, seats, passengerUser }) {
  const current = getBookings();
  const result = createBookingRecord({
    ride,
    seats,
    passengerId: passengerUser?.id || 'legacy-passenger',
    passengerName: passengerUser?.name || 'Guest Passenger',
    bookings: current,
  });
  if (result.ok) {
    saveBookings(result.bookings);
  }
  return result;
}

export function cancelUserBooking(bookingId, passengerId) {
  const current = getBookings();
  const result = cancelBookingRecord(bookingId, current, passengerId);
  if (result.ok) {
    saveBookings(result.bookings);
  }
  return result;
}

export function restoreUserBooking(bookingId, ride) {
  const current = getBookings();
  const result = restoreBookingRecord(bookingId, ride, current);
  if (result.ok) {
    saveBookings(result.bookings);
  }
  return result;
}

/* =========================
   PASSENGER SEARCH & SAVED FILTER PREFS
========================= */
function scopedKey(base, userId) {
  return userId ? `${base}:${userId}` : base;
}

export function getLastSearch(userId = null) {
  const saved = safeReadJSON(scopedKey(STORAGE_KEYS.LAST_SEARCH, userId), null);
  if (!saved || typeof saved !== 'object') return null;
  return {
    from: CITIES.includes(saved.from) ? saved.from : CITIES[0],
    to: CITIES.includes(saved.to) ? saved.to : CITIES[1],
    date: typeof saved.date === 'string' ? saved.date : '',
    seats: toSeatCount(saved.seats, 1),
  };
}

export function saveLastSearch(searchParams, userId = null) {
  safeWriteJSON(scopedKey(STORAGE_KEYS.LAST_SEARCH, userId), {
    from: searchParams.from,
    to: searchParams.to,
    date: searchParams.date,
    seats: toSeatCount(searchParams.seats, 1),
  });
}

export function getPassengerPrefs(passengerId) {
  const all = safeReadJSON(STORAGE_KEYS.PASSENGER_PREFS, {});
  const saved = passengerId && all && typeof all === 'object' ? all[passengerId] : null;
  if (!saved || typeof saved !== 'object') {
    return {
      vehicleFilter: 'All',
      maxFare: '',
      timeWindow: 'All',
      features: [],
      womenOnly: false,
      womenDriver: false,
      verifiedDriver: false,
      sortBy: 'default',
    };
  }
  return {
    vehicleFilter:
      saved.vehicleFilter === 'All' || VEHICLE_TYPES.includes(saved.vehicleFilter)
        ? saved.vehicleFilter
        : 'All',
    maxFare:
      saved.maxFare !== '' && saved.maxFare !== null && saved.maxFare !== undefined
        ? String(saved.maxFare)
        : '',
    timeWindow: ['All', 'Morning', 'Afternoon', 'Evening', 'Night'].includes(
      saved.timeWindow
    )
      ? saved.timeWindow
      : 'All',
    features: normalizeFeatures(saved.features),
    womenOnly: Boolean(saved.womenOnly),
    womenDriver: Boolean(saved.womenDriver),
    verifiedDriver: Boolean(saved.verifiedDriver),
    sortBy: ['default', 'time', 'fare'].includes(saved.sortBy)
      ? saved.sortBy
      : 'default',
  };
}

export function savePassengerPrefs(passengerId, prefs) {
  if (!passengerId) return;
  const all = safeReadJSON(STORAGE_KEYS.PASSENGER_PREFS, {});
  const next = { ...(all && typeof all === 'object' ? all : {}), [passengerId]: prefs };
  safeWriteJSON(STORAGE_KEYS.PASSENGER_PREFS, next);
}

export function runRideSearch(searchParams, passengerId = null) {
  saveLastSearch(searchParams, passengerId);
  const results = searchAvailableRides({
    postedRides: getAllPostedRides(),
    bookings: getBookings(),
    searchParams,
  });
  safeWriteJSON(scopedKey(STORAGE_KEYS.SEARCH_RESULTS, passengerId), results);
  return results;
}

export function getSearchResults(passengerId = null) {
  const lastSearch = getLastSearch(passengerId);
  if (lastSearch && lastSearch.date) {
    const fresh = searchAvailableRides({
      postedRides: getAllPostedRides(),
      bookings: getBookings(),
      searchParams: lastSearch,
    });
    safeWriteJSON(scopedKey(STORAGE_KEYS.SEARCH_RESULTS, passengerId), fresh);
    return fresh;
  }

  const raw = safeReadJSON(scopedKey(STORAGE_KEYS.SEARCH_RESULTS, passengerId), []);
  if (!Array.isArray(raw)) return [];
  return raw.map((ride, idx) => normalizeRide(ride, idx)).filter(Boolean);
}

export function saveSelectedRide(ride, passengerId = null) {
  safeWriteJSON(scopedKey(STORAGE_KEYS.SELECTED_RIDE, passengerId), ride);
}

export function getSelectedRide(passengerId = null) {
  return normalizeRide(
    safeReadJSON(scopedKey(STORAGE_KEYS.SELECTED_RIDE, passengerId), null)
  );
}

export function getLiveRideById(rideId, passengerId = null) {
  if (!rideId) return null;
  const posted = getAllPostedRides().find((r) => r.id === rideId);
  if (posted) return posted;
  const selected = getSelectedRide(passengerId);
  if (selected && selected.id === rideId) return selected;
  const searchMatch = getSearchResults(passengerId).find((r) => r.id === rideId);
  return searchMatch || null;
}

export function resetAllAppData() {
  Object.values(STORAGE_KEYS).forEach((key) => safeRemoveItem(key));
  try {
    if (typeof localStorage !== 'undefined') {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('rt_'))
        .forEach((k) => safeRemoveItem(k));
    }
  } catch {
    // Ignore storage access errors
  }
  clearSessionUser();
}

export function formatRideDate(dateStr) {
  if (!dateStr) return 'Flexible date';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/* =========================
   RATE LIMITS
========================= */
export function consumeRateLimit(bucket, actorKey, maxAttempts = 5, windowMs = 60_000) {
  const all = safeReadJSON(STORAGE_KEYS.RATE_LIMITS, {});
  const map = all && typeof all === 'object' ? all : {};
  const key = `${bucket}:${actorKey}`;
  const result = checkRateLimitTimestamps(
    map[key] || [],
    Date.now(),
    maxAttempts,
    windowMs
  );
  if (result.allowed) {
    safeWriteJSON(STORAGE_KEYS.RATE_LIMITS, {
      ...map,
      [key]: result.nextTimestamps,
    });
  }
  return result;
}

/* =========================
   PAYMENTS, HOLDS, REFUNDS & LEDGER
========================= */
export function getAllPayments() {
  const raw = safeReadJSON(STORAGE_KEYS.PAYMENTS, []);
  return Array.isArray(raw) ? raw : [];
}

export function getPassengerPayments(passengerId) {
  if (!passengerId) return [];
  return getAllPayments().filter((p) => p.passengerId === passengerId);
}

export function getDriverLedger(driverId) {
  if (!driverId) return [];
  const raw = safeReadJSON(STORAGE_KEYS.LEDGER, []);
  return (Array.isArray(raw) ? raw : []).filter((e) => e.driverId === driverId);
}

export function holdSeatsForCheckout({ ride, seats, companions, passengerUser }) {
  const profile = getUserById(passengerUser?.id) || {
    id: passengerUser?.id || 'legacy-passenger',
    name: passengerUser?.name || 'Passenger',
    genderSelfDeclared: passengerUser?.genderSelfDeclared || 'prefer_not_to_say',
    isSuspended: false,
  };
  const bookings = getBookings();
  const blocks = getBlockedPairs();
  const result = holdSeatsRecord({
    ride,
    seats,
    passengerProfile: profile,
    companions,
    bookings,
    blockedPairs: blocks,
  });
  if (result.ok) {
    saveBookings(result.bookings);
  }
  return result;
}

export function confirmSimulatedPayment({ bookingId, passengerId, idempotencyKey }) {
  const bookings = getBookings();
  const payments = getAllPayments();
  const ledger = safeReadJSON(STORAGE_KEYS.LEDGER, []);
  const result = confirmSimulatedPaymentRecord({
    bookingId,
    passengerId,
    idempotencyKey,
    bookings,
    payments,
    ledger: Array.isArray(ledger) ? ledger : [],
    platformFeePaise: DEFAULT_PLATFORM_FEE_PAISE,
  });
  if (result.ok && !result.idempotentReplay) {
    saveBookings(result.bookings);
    safeWriteJSON(STORAGE_KEYS.PAYMENTS, result.payments);
    safeWriteJSON(STORAGE_KEYS.LEDGER, result.ledger);

    if (result.booking?.rideSnapshot?.driverId) {
      addUserNotification(result.booking.rideSnapshot.driverId, {
        title: 'New Seat Confirmed',
        body: `${result.booking.passengerName} booked ${result.booking.seats} seat(s) on ${result.booking.rideSnapshot.from} → ${result.booking.rideSnapshot.to}.`,
      });
    }
  }
  return result;
}

export function failSimulatedPayment({ bookingId, passengerId }) {
  const bookings = expireStaleHolds(getBookings());
  const target = bookings.find((b) => b.id === bookingId && b.passengerId === passengerId);
  if (!target) return { ok: false, error: 'Hold not found.' };
  const updated = bookings.map((b) =>
    b.id === bookingId && b.status === 'held' ? { ...b, status: 'expired' } : b
  );
  saveBookings(updated);
  return { ok: true, bookings: updated };
}

export function cancelBookingWithRefund({ bookingId, actorId, byDriver = false }) {
  const bookings = getBookings();
  const payments = getAllPayments();
  const ledger = safeReadJSON(STORAGE_KEYS.LEDGER, []);
  const result = cancelBookingWithRefundRecord({
    bookingId,
    actorId,
    byDriver,
    bookings,
    payments,
    ledger: Array.isArray(ledger) ? ledger : [],
  });
  if (result.ok) {
    saveBookings(result.bookings);
    safeWriteJSON(STORAGE_KEYS.PAYMENTS, result.payments);
    safeWriteJSON(STORAGE_KEYS.LEDGER, result.ledger);
  }
  return result;
}

/* =========================
   RIDE START CODE, COMPLETE & RATINGS
========================= */
export function verifyBookingStartCode({ bookingId, driverId, code }) {
  const rl = consumeRateLimit('start_code', `${driverId}:${bookingId}`, 5, 5 * 60_000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Too many wrong code attempts. Try again in ${rl.retryAfterSeconds}s.`,
    };
  }
  const bookings = getBookings();
  const target = bookings.find((b) => b.id === bookingId);
  if (!target || target.status !== 'confirmed') {
    return { ok: false, error: 'Confirmed booking not found.' };
  }
  if (target.rideSnapshot?.driverId !== driverId) {
    return { ok: false, error: 'Unauthorized driver.' };
  }
  if (!target.rideStartCode || String(code).trim() !== String(target.rideStartCode)) {
    return { ok: false, error: 'Ride start code does not match.' };
  }
  const updated = bookings.map((b) =>
    b.id === bookingId
      ? { ...b, rideStartedAt: new Date().toISOString() }
      : b
  );
  saveBookings(updated);
  return { ok: true, bookings: updated };
}

export function completeBookingTrip({ bookingId, driverId }) {
  const bookings = getBookings();
  const target = bookings.find((b) => b.id === bookingId);
  if (!target || target.rideSnapshot?.driverId !== driverId) {
    return { ok: false, error: 'Unauthorized or booking not found.' };
  }
  const now = new Date().toISOString();
  const updated = bookings.map((b) =>
    b.id === bookingId ? { ...b, completedAt: now } : b
  );
  saveBookings(updated);
  const rides = getAllPostedRides().map((r) =>
    r.id === target.rideId ? { ...r, status: 'completed' } : r
  );
  safeWriteJSON(STORAGE_KEYS.POSTED_RIDES, rides);
  return { ok: true, bookings: updated };
}

export function getAllRatings() {
  const raw = safeReadJSON(STORAGE_KEYS.RATINGS, []);
  return Array.isArray(raw) ? raw : [];
}

export function submitTripRating({ bookingId, raterId, rateeId, score, comment = '' }) {
  const all = getAllRatings();
  if (all.some((r) => r.bookingId === bookingId && r.raterId === raterId)) {
    return { ok: false, error: 'You already rated this trip.' };
  }
  const next = {
    id: `rat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    bookingId,
    raterId,
    rateeId,
    score: Math.min(5, Math.max(1, Number(score) || 5)),
    comment: String(comment || '').trim(),
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.RATINGS, [next, ...all]);
  return { ok: true, rating: next };
}

/* =========================
   TRIP SHARE (LIVE CONSENT LINK)
========================= */
export function getTripShares() {
  const raw = safeReadJSON(STORAGE_KEYS.TRIP_SHARES, []);
  return Array.isArray(raw) ? raw : [];
}

export function createTripShareLink({ bookingId, passengerId, lat = null, lng = null }) {
  const token = `${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
  const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  const share = {
    id: `shr-${Date.now()}`,
    token,
    bookingId,
    passengerId,
    expiresAt,
    revokedAt: null,
    lastLat: lat,
    lastLng: lng,
    lastPingAt: lat !== null ? new Date().toISOString() : null,
    createdAt: new Date().toISOString(),
  };
  const all = getTripShares();
  safeWriteJSON(STORAGE_KEYS.TRIP_SHARES, [share, ...all]);
  return share;
}

export function getTripShareByToken(token) {
  return getTripShares().find((s) => s.token === token) || null;
}

export function updateTripShareLocation(token, lat, lng) {
  const all = getTripShares().map((s) =>
    s.token === token && !s.revokedAt
      ? { ...s, lastLat: lat, lastLng: lng, lastPingAt: new Date().toISOString() }
      : s
  );
  safeWriteJSON(STORAGE_KEYS.TRIP_SHARES, all);
}

export function revokeTripShare(token, passengerId) {
  const all = getTripShares().map((s) =>
    s.token === token && s.passengerId === passengerId
      ? { ...s, revokedAt: new Date().toISOString() }
      : s
  );
  safeWriteJSON(STORAGE_KEYS.TRIP_SHARES, all);
}

/* =========================
   IN-APP CHAT, BLOCKS & REPORTS
========================= */
export function getChatMessages(bookingId) {
  const raw = safeReadJSON(STORAGE_KEYS.CHAT_MESSAGES, []);
  return (Array.isArray(raw) ? raw : []).filter((m) => m.bookingId === bookingId);
}

export function sendChatMessage({ rideId, bookingId, senderId, senderName, body }) {
  const rl = consumeRateLimit('chat', senderId, 20, 60_000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Chat rate limit reached. Wait ${rl.retryAfterSeconds}s.`,
    };
  }
  const text = String(body || '').trim();
  if (!text) return { ok: false, error: 'Message cannot be empty.' };

  const all = safeReadJSON(STORAGE_KEYS.CHAT_MESSAGES, []);
  const msg = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    rideId,
    bookingId,
    senderId,
    senderName,
    body: text.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.CHAT_MESSAGES, [...(Array.isArray(all) ? all : []), msg]);
  return { ok: true, message: msg };
}

export function getBlockedPairs() {
  const raw = safeReadJSON(STORAGE_KEYS.USER_BLOCKS, []);
  return Array.isArray(raw) ? raw : [];
}

export function blockUserPair(blockerId, blockedId) {
  if (!blockerId || !blockedId || blockerId === blockedId) return;
  const all = getBlockedPairs();
  if (all.some((p) => p.blockerId === blockerId && p.blockedId === blockedId)) return;
  safeWriteJSON(STORAGE_KEYS.USER_BLOCKS, [
    { blockerId, blockedId, createdAt: new Date().toISOString() },
    ...all,
  ]);
}

export function unblockUserPair(blockerId, blockedId) {
  const next = getBlockedPairs().filter(
    (p) => !(p.blockerId === blockerId && p.blockedId === blockedId)
  );
  safeWriteJSON(STORAGE_KEYS.USER_BLOCKS, next);
}

export function getAllReports() {
  const raw = safeReadJSON(STORAGE_KEYS.REPORTS, []);
  return Array.isArray(raw) ? raw : [];
}

export function submitUserReport({ reporterId, reportedUserId, rideId = null, reason, details = '' }) {
  const rl = consumeRateLimit('report', reporterId, 5, 10 * 60_000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Too many reports submitted. Please wait ${rl.retryAfterSeconds}s.`,
    };
  }
  const all = getAllReports();
  const report = {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    reporterId,
    reportedUserId,
    rideId,
    reason,
    details: String(details || '').trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.REPORTS, [report, ...all]);
  return { ok: true, report };
}

/* =========================
   NOTIFICATIONS
========================= */
export function getUserNotifications(userId) {
  if (!userId) return [];
  const raw = safeReadJSON(STORAGE_KEYS.NOTIFICATIONS, []);
  return (Array.isArray(raw) ? raw : []).filter((n) => n.userId === userId);
}

export function addUserNotification(userId, { title, body }) {
  if (!userId) return;
  const raw = safeReadJSON(STORAGE_KEYS.NOTIFICATIONS, []);
  const item = {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    title,
    body,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.NOTIFICATIONS, [item, ...(Array.isArray(raw) ? raw : [])]);
}

export function markAllNotificationsRead(userId) {
  const now = new Date().toISOString();
  const raw = safeReadJSON(STORAGE_KEYS.NOTIFICATIONS, []);
  const updated = (Array.isArray(raw) ? raw : []).map((n) =>
    n.userId === userId && !n.readAt ? { ...n, readAt: now } : n
  );
  safeWriteJSON(STORAGE_KEYS.NOTIFICATIONS, updated);
}

/* =========================
   ADMIN PANEL & AUDIT LOGS
========================= */
export function getAdminAuditLogs() {
  const raw = safeReadJSON(STORAGE_KEYS.AUDIT_LOGS, []);
  return Array.isArray(raw) ? raw : [];
}

function appendAuditLog({ adminId, action, targetType, targetId, metadata = {} }) {
  const all = getAdminAuditLogs();
  const entry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    adminId,
    action,
    targetType,
    targetId,
    metadata,
    createdAt: new Date().toISOString(),
  };
  safeWriteJSON(STORAGE_KEYS.AUDIT_LOGS, [entry, ...all]);
}

export function adminListAllVehicles(adminUser) {
  if (adminUser?.role !== 'admin') return [];
  return getAllVehicles();
}

export function adminReviewVehicleDocument({
  adminUser,
  vehicleId,
  docType,
  status,
  rejectionReason = '',
}) {
  if (adminUser?.role !== 'admin') return { ok: false, error: 'Admin access required.' };
  const all = getAllVehicles();
  const target = all.find((v) => v.id === vehicleId);
  if (!target) return { ok: false, error: 'Vehicle not found.' };

  const existingDoc = target.documents?.[docType] || { fileName: `${docType}-uploaded.pdf` };
  const updatedVehicle = normalizeVehicle({
    ...target,
    documents: {
      ...(target.documents || {}),
      [docType]: {
        ...existingDoc,
        status,
        rejectionReason: status === 'Rejected' ? rejectionReason : '',
        reviewedBy: adminUser.id,
        reviewedAt: new Date().toISOString(),
      },
    },
  });

  safeWriteJSON(
    STORAGE_KEYS.VEHICLES,
    all.map((v) => (v.id === vehicleId ? updatedVehicle : v))
  );

  appendAuditLog({
    adminId: adminUser.id,
    action: `doc_${status.toLowerCase()}`,
    targetType: 'vehicle_document',
    targetId: `${vehicleId}:${docType}`,
    metadata: { rejectionReason },
  });

  addUserNotification(target.driverId, {
    title: `Document ${status}`,
    body: `${target.model} (${docType.toUpperCase()}) marked ${status}.`,
  });

  return { ok: true, vehicle: updatedVehicle };
}

export function adminSetUserSuspension({ adminUser, userId, isSuspended, reason = '' }) {
  if (adminUser?.role !== 'admin') return { ok: false, error: 'Admin access required.' };
  const users = getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target || target.role === 'admin') {
    return { ok: false, error: 'Target user cannot be modified.' };
  }
  safeWriteJSON(
    STORAGE_KEYS.USERS,
    users.map((u) => (u.id === userId ? { ...u, isSuspended: Boolean(isSuspended) } : u))
  );
  appendAuditLog({
    adminId: adminUser.id,
    action: isSuspended ? 'user_suspended' : 'user_reinstated',
    targetType: 'user',
    targetId: userId,
    metadata: { reason },
  });
  return { ok: true };
}

export function adminVerifyUserGender({ adminUser, userId, verified, method = 'Document check (no Aadhaar)' }) {
  if (adminUser?.role !== 'admin') return { ok: false, error: 'Admin access required.' };
  const users = getUsers();
  safeWriteJSON(
    STORAGE_KEYS.USERS,
    users.map((u) =>
      u.id === userId
        ? {
            ...u,
            genderVerifiedAt: verified ? new Date().toISOString() : null,
            genderVerificationMethod: verified ? method : null,
          }
        : u
    )
  );
  appendAuditLog({
    adminId: adminUser.id,
    action: verified ? 'gender_verified' : 'gender_unverified',
    targetType: 'profile',
    targetId: userId,
    metadata: { method },
  });
  return { ok: true };
}

export function adminResolveReport({ adminUser, reportId, status }) {
  if (adminUser?.role !== 'admin') return { ok: false, error: 'Admin access required.' };
  const next = getAllReports().map((r) =>
    r.id === reportId ? { ...r, status } : r
  );
  safeWriteJSON(STORAGE_KEYS.REPORTS, next);
  appendAuditLog({
    adminId: adminUser.id,
    action: `report_${status}`,
    targetType: 'report',
    targetId: reportId,
  });
  return { ok: true };
}

export function deleteOwnUserAccount(userId) {
  if (!userId) return { ok: false, error: 'Not signed in.' };
  safeWriteJSON(
    STORAGE_KEYS.USERS,
    getUsers().filter((u) => u.id !== userId)
  );
  safeWriteJSON(
    STORAGE_KEYS.VEHICLES,
    getAllVehicles().filter((v) => v.driverId !== userId)
  );
  safeWriteJSON(
    STORAGE_KEYS.POSTED_RIDES,
    getAllPostedRides().filter((r) => r.driverId !== userId)
  );
  safeWriteJSON(
    STORAGE_KEYS.TRIP_SHARES,
    getTripShares().filter((s) => s.passengerId !== userId)
  );
  const prefs = safeReadJSON(STORAGE_KEYS.PASSENGER_PREFS, {});
  if (prefs && typeof prefs === 'object') {
    delete prefs[userId];
    safeWriteJSON(STORAGE_KEYS.PASSENGER_PREFS, prefs);
  }
  safeRemoveItem(scopedKey(STORAGE_KEYS.LAST_SEARCH, userId));
  safeRemoveItem(scopedKey(STORAGE_KEYS.SEARCH_RESULTS, userId));
  safeRemoveItem(scopedKey(STORAGE_KEYS.SELECTED_RIDE, userId));
  clearSessionUser();
  return { ok: true };
}
