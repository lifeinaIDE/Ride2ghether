import {
  addMileageLog,
  createUserAccount,
  findUserByContact,
  getDemoSeedDone,
  getDriverVehicles,
  getLocalTodayISO,
  markDemoSeedDone,
  saveDriverVehicle,
  saveMaintenanceRecord,
  savePostedRide,
} from '../../utils/rideStorage';
import { hashPassword, isWebCryptoAvailable } from './passwordCrypto';

export const DEMO_ACCOUNTS = {
  driver: {
    role: 'driver',
    name: 'Aarav Sharma (Demo)',
    contact: 'driver@ridetogether.in',
    password: 'driver123',
    genderSelfDeclared: 'man',
  },
  passenger: {
    role: 'passenger',
    name: 'Diya Patel (Demo)',
    contact: 'passenger@ridetogether.in',
    password: 'passenger123',
    genderSelfDeclared: 'woman',
  },
  admin: {
    role: 'admin',
    name: 'Safety Admin (Demo)',
    contact: 'admin@ridetogether.in',
    password: 'admin123',
    genderSelfDeclared: 'prefer_not_to_say',
  },
};

let activeSeedPromise = null;

function addDaysISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return getLocalTodayISO(d);
}

async function ensureRoleAccount(acct) {
  let existing = findUserByContact(acct.contact);
  if (!existing) {
    const hashed = await hashPassword(acct.password);
    const created = createUserAccount({
      role: acct.role,
      name: acct.name,
      contact: acct.contact,
      genderSelfDeclared: acct.genderSelfDeclared,
      passwordHash: hashed.hashBase64,
      salt: hashed.saltBase64,
      iterations: hashed.iterations,
    });
    if (created.ok) existing = created.user;
  }
  return existing;
}

async function seedAccountsInternal() {
  if (!isWebCryptoAvailable()) return;

  const driverUser = await ensureRoleAccount(DEMO_ACCOUNTS.driver);
  await ensureRoleAccount(DEMO_ACCOUNTS.passenger);
  await ensureRoleAccount(DEMO_ACCOUNTS.admin);

  const seedDone = getDemoSeedDone();
  if (!seedDone && driverUser) {
    let vehicles = getDriverVehicles(driverUser.id);
    if (vehicles.length === 0) {
      const saved = saveDriverVehicle(driverUser.id, {
        type: 'Sedan',
        model: 'Honda City',
        color: 'Highway Green',
        registration: 'DL 01 RT 2026',
        fuelType: 'Petrol',
        seats: 3,
        isDefault: true,
        features: ['AC', 'Music', 'Luggage Space', 'No Smoking'],
        documents: {
          licence: { fileName: 'demo-licence.pdf', status: 'Verified', expiresAt: addDaysISO(365) },
          rc: { fileName: 'demo-rc.pdf', status: 'Verified', expiresAt: addDaysISO(730) },
          insurance: { fileName: 'demo-insurance.pdf', status: 'Verified', expiresAt: addDaysISO(120) },
          puc: { fileName: 'demo-puc.pdf', status: 'Verified', expiresAt: addDaysISO(90) },
        },
      });
      vehicles = saved?.vehicle ? [saved.vehicle] : [];
    }

    const primaryVehicle = vehicles[0];
    if (primaryVehicle) {
      addMileageLog(driverUser.id, {
        vehicleId: primaryVehicle.id,
        odometerKm: 42000,
        fuelAmount: 28,
        pricePerUnit: 98,
        fullTank: true,
        date: addDaysISO(-14),
      });
      addMileageLog(driverUser.id, {
        vehicleId: primaryVehicle.id,
        odometerKm: 42448,
        fuelAmount: 28,
        pricePerUnit: 98,
        fullTank: true,
        date: addDaysISO(-3),
      });
      saveMaintenanceRecord(driverUser.id, {
        vehicleId: primaryVehicle.id,
        serviceDueDate: addDaysISO(18),
        serviceDueKm: 43000,
        currentOdometerKm: 42448,
        insuranceExpiry: addDaysISO(120),
        pucExpiry: addDaysISO(12),
        tyrePressureNote: '32 PSI front / 34 PSI rear',
      });
      savePostedRide(
        {
          from: 'Delhi',
          to: 'Mumbai',
          date: addDaysISO(2),
          departureTime: '07:30',
          pickupPoint: 'Kashmere Gate ISBT',
          pickupPointExact: 'Gate 3, Kashmere Gate ISBT Metro Exit, Delhi',
          fare: 850,
          vehicle: primaryVehicle.type,
          vehicleId: primaryVehicle.id,
          vehicleModel: primaryVehicle.model,
          color: primaryVehicle.color,
          registration: primaryVehicle.registration,
          fuelType: primaryVehicle.fuelType,
          features: primaryVehicle.features,
          seats: primaryVehicle.seats,
          driverGender: driverUser.genderSelfDeclared,
          driverVerified: false,
        },
        driverUser
      );
    }

    markDemoSeedDone();
  }
}

export function ensureDemoAccountsSeeded() {
  if (!activeSeedPromise) {
    activeSeedPromise = seedAccountsInternal().finally(() => {
      activeSeedPromise = null;
    });
  }
  return activeSeedPromise;
}
