import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  FUEL_TYPES,
  GENDERS,
  VEHICLE_TYPES,
  validateIndianRegistration,
} from '../../utils/rideLogic';
import { playToggleClick } from '../../utils/sfx';
import { DEMO_ACCOUNTS, ensureDemoAccountsSeeded } from './demoAccounts';
import AppFooter from '../../components/AppFooter';
import AppHeader from '../../components/AppHeader';
import VehicleSvg from '../../components/graphics/VehicleSvg';
import ComfortChipsPicker from '../../components/ui/ComfortChipsPicker';
import PillButton from '../../components/ui/PillButton';
import SegmentedToggle from '../../components/ui/SegmentedToggle';
import Stepper from '../../components/ui/Stepper';

const VEHICLE_OPTIONS = VEHICLE_TYPES.map((t) => ({ value: t, label: t }));
const FUEL_OPTIONS = FUEL_TYPES.map((t) => ({ value: t, label: t }));

export default function AuthPage({ role, mode }) {
  const { isLoggedIn, role: sessionRole, signupAccount, loginAccount } = useAuth();
  const { setWorkspace } = useTheme();
  const navigate = useNavigate();

  const isDriver = role === 'driver';
  const isAdmin = role === 'admin';
  const isSignup = mode === 'signup' && !isAdmin;

  useEffect(() => {
    setWorkspace(isDriver ? 'driver' : isAdmin ? 'admin' : 'passenger');
  }, [isDriver, isAdmin, setWorkspace]);

  useEffect(() => {
    ensureDemoAccountsSeeded().catch(() => {});
  }, []);

  const demoCreds = DEMO_ACCOUNTS[role];

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [gender, setGender] = useState('prefer_not_to_say');
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const [vehicleType, setVehicleType] = useState('Sedan');
  const [vehicleModel, setVehicleModel] = useState('');
  const [registration, setRegistration] = useState('');
  const [fuelType, setFuelType] = useState('Petrol');
  const [seats, setSeats] = useState(3);
  const [features, setFeatures] = useState(['AC', 'No Smoking']);

  const [errors, setErrors] = useState({});
  const [verificationNotice, setVerificationNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isLoggedIn) {
    const target =
      sessionRole === 'admin'
        ? '/admin'
        : sessionRole === 'driver'
          ? '/driver/dashboard'
          : '/passenger/search';
    return <Navigate to={target} replace />;
  }

  function focusErrorField(field) {
    const idMap = {
      name: 'auth-name',
      contact: 'auth-contact',
      password: 'auth-password',
      confirmPassword: 'auth-confirm-password',
      vehicleModel: 'auth-vehicle-model',
      registration: 'auth-registration',
    };
    if (idMap[field]) {
      document.getElementById(idMap[field])?.focus();
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    if (isSignup && name.trim().length < 2) {
      nextErrors.name = 'Enter your full name (at least 2 characters).';
    }

    const trimmedContact = contact.trim();
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
    const digitsOnly = trimmedContact.replace(/[\s()-]/g, '');
    const looksLikePhone = /^\+?\d{10,13}$/.test(digitsOnly);

    if (!looksLikeEmail && !looksLikePhone) {
      nextErrors.contact = 'Enter a valid email address or 10-digit phone number.';
    }

    if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (isSignup && password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (isSignup && !privacyConsent) {
      nextErrors.form =
        'Please accept the Privacy Policy & data notice to create an account.';
    }

    if (isSignup && isDriver) {
      if (!vehicleModel.trim()) {
        nextErrors.vehicleModel = 'Enter your vehicle make & model (e.g. Swift Dzire).';
      }
      const plateCheck = validateIndianRegistration(registration);
      if (!plateCheck.valid) {
        nextErrors.registration = plateCheck.error;
      }
    }

    const firstKey = [
      'name',
      'contact',
      'password',
      'confirmPassword',
      'vehicleModel',
      'registration',
      'form',
    ].find((k) => Boolean(nextErrors[k]));

    if (firstKey) {
      setErrors(nextErrors);
      focusErrorField(firstKey);
      return;
    }

    setSubmitting(true);
    setErrors({});
    setVerificationNotice('');

    try {
      const result = isSignup
        ? await signupAccount({
            role,
            name,
            contact,
            password,
            genderSelfDeclared: gender,
            privacyConsent,
            initialVehicle: isDriver
              ? {
                  type: vehicleType,
                  model: vehicleModel,
                  registration,
                  fuelType,
                  seats: vehicleType === 'Bike' ? 1 : seats,
                  features,
                }
              : null,
          })
        : await loginAccount({ role, contact, password });

      if (!result.ok) {
        setErrors({ [result.field || 'form']: result.error });
        focusErrorField(result.field);
        setSubmitting(false);
        return;
      }

      if (result.requiresEmailVerification) {
        setVerificationNotice(result.message);
        setSubmitting(false);
        return;
      }

      playToggleClick();
      const destination = isAdmin
        ? '/admin'
        : isDriver
          ? '/driver/dashboard'
          : '/passenger/search';
      navigate(destination, { replace: true });
    } catch (err) {
      setErrors({
        form: err?.message || 'Unable to authenticate in this browser.',
      });
      setSubmitting(false);
    }
  }

  const roleLabel = isAdmin ? 'Admin' : isDriver ? 'Driver' : 'Passenger';

  return (
    <div className="page-shell">
      <AppHeader showAuthActions={false} />

      <main id="main-content" className="container narrow-main">
        <section
          className="surface-card surface-card--wide"
          aria-labelledby="auth-title"
        >
          <div className="auth-top">
            <Link to="/" className="back-link">
              ← Back to home
            </Link>
            <span className={`door-badge ${role === 'passenger' ? 'door-badge--accent' : ''}`}>
              {isAdmin ? 'Safety Admin' : isDriver ? 'Driver Cockpit' : 'Passenger Lounge'}
            </span>
          </div>

          <div className="auth-header">
            <VehicleSvg vehicle={isDriver ? vehicleType : 'Sedan'} width={68} height={38} />
            <div>
              <h2 id="auth-title">
                {roleLabel} {isSignup ? 'Sign Up' : 'Log In'}
              </h2>
              <p>
                {isSignup
                  ? 'Create a dedicated account for this role.'
                  : 'Sign in on this tab without affecting other open tabs.'}
              </p>
            </div>
          </div>

          {verificationNotice && (
            <div className="booking-confirmation" role="status" style={{ marginBottom: '16px' }}>
              {verificationNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {isSignup && (
              <div className="form-row-equal">
                <div className="field-group">
                  <label className="field-label" htmlFor="auth-name">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Aarav Sharma…"
                    className="field-input"
                    value={name}
                    aria-invalid={Boolean(errors.name) || undefined}
                    onChange={(e) => {
                      setName(e.target.value);
                      setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                  />
                  {errors.name && (
                    <div className="form-error" role="alert">
                      {errors.name}
                    </div>
                  )}
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="auth-gender">
                    Gender (Private, self-declared)
                  </label>
                  <select
                    id="auth-gender"
                    className="field-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    {GENDERS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="field-group">
              <label className="field-label" htmlFor="auth-contact">
                Email or Phone
              </label>
              <input
                id="auth-contact"
                name="contact"
                type="text"
                autoComplete="username"
                spellCheck={false}
                placeholder="e.g. aarav@example.com or 9876543210…"
                className="field-input"
                value={contact}
                aria-invalid={Boolean(errors.contact) || undefined}
                onChange={(e) => {
                  setContact(e.target.value);
                  setErrors((prev) => ({ ...prev, contact: undefined, form: undefined }));
                }}
              />
              {errors.contact && (
                <div className="form-error" role="alert">
                  {errors.contact}
                </div>
              )}
            </div>

            <div className={isSignup ? 'form-row-equal' : ''}>
              <div className="field-group">
                <label className="field-label" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder="At least 6 characters…"
                  className="field-input"
                  value={password}
                  aria-invalid={Boolean(errors.password) || undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrors((prev) => ({ ...prev, password: undefined, form: undefined }));
                  }}
                />
                {errors.password && (
                  <div className="form-error" role="alert">
                    {errors.password}
                  </div>
                )}
              </div>

              {isSignup && (
                <div className="field-group">
                  <label className="field-label" htmlFor="auth-confirm-password">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Re-enter password…"
                    className="field-input"
                    value={confirmPassword}
                    aria-invalid={Boolean(errors.confirmPassword) || undefined}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                    }}
                  />
                  {errors.confirmPassword && (
                    <div className="form-error" role="alert">
                      {errors.confirmPassword}
                    </div>
                  )}
                </div>
              )}
            </div>

            {isSignup && isDriver && (
              <fieldset className="vehicle-fieldset">
                <legend>Your Primary Vehicle</legend>

                <div className="field-group">
                  <span className="field-label" id="signup-veh-type">
                    Vehicle Type
                  </span>
                  <SegmentedToggle
                    ariaLabelledBy="signup-veh-type"
                    options={VEHICLE_OPTIONS}
                    value={vehicleType}
                    onChange={(nextType) => {
                      setVehicleType(nextType);
                      if (nextType === 'Bike') setSeats(1);
                    }}
                  />
                </div>

                <div className="form-row-equal">
                  <div className="field-group">
                    <label className="field-label" htmlFor="auth-vehicle-model">
                      Make &amp; Model
                    </label>
                    <input
                      id="auth-vehicle-model"
                      name="vehicleModel"
                      type="text"
                      autoComplete="off"
                      placeholder="e.g. Maruti Dzire…"
                      className="field-input"
                      value={vehicleModel}
                      aria-invalid={Boolean(errors.vehicleModel) || undefined}
                      onChange={(e) => {
                        setVehicleModel(e.target.value);
                        setErrors((prev) => ({ ...prev, vehicleModel: undefined }));
                      }}
                    />
                    {errors.vehicleModel && (
                      <div className="form-error" role="alert">
                        {errors.vehicleModel}
                      </div>
                    )}
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="auth-registration">
                      Registration Number
                    </label>
                    <input
                      id="auth-registration"
                      name="registration"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="e.g. DL 01 AB 1234 or 22 BH 1234 AB…"
                      className="field-input"
                      value={registration}
                      aria-invalid={Boolean(errors.registration) || undefined}
                      onChange={(e) => {
                        setRegistration(e.target.value);
                        setErrors((prev) => ({ ...prev, registration: undefined }));
                      }}
                    />
                    {errors.registration && (
                      <div className="form-error" role="alert">
                        {errors.registration}
                      </div>
                    )}
                  </div>
                </div>

                <div className="field-group">
                  <span className="field-label" id="signup-fuel-type">
                    Fuel Type
                  </span>
                  <SegmentedToggle
                    ariaLabelledBy="signup-fuel-type"
                    options={FUEL_OPTIONS}
                    value={fuelType}
                    onChange={setFuelType}
                  />
                </div>

                <Stepper
                  id="signup-seats"
                  label="Passenger Seats"
                  value={seats}
                  min={1}
                  max={vehicleType === 'Bike' ? 1 : 6}
                  disabled={vehicleType === 'Bike'}
                  hint={
                    vehicleType === 'Bike'
                      ? 'Bikes carry 1 pillion passenger.'
                      : 'Open passenger seats available in your vehicle.'
                  }
                  onChange={setSeats}
                />

                <div className="field-group" style={{ marginBottom: 0 }}>
                  <span className="field-label">Comfort Features</span>
                  <ComfortChipsPicker
                    selected={features}
                    onChange={setFeatures}
                    ariaLabel="Vehicle comfort features"
                  />
                </div>
              </fieldset>
            )}

            {isSignup && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={privacyConsent}
                  onChange={(e) => {
                    setPrivacyConsent(e.target.checked);
                    setErrors((prev) => ({ ...prev, form: undefined }));
                  }}
                />
                <span>
                  I agree to the{' '}
                  <Link to="/legal/privacy">Draft Privacy Policy</Link> &amp;{' '}
                  <Link to="/legal/terms">Terms</Link> (no Aadhaar collected).
                </span>
              </label>
            )}

            {errors.form && (
              <div className="form-error" role="alert">
                {errors.form}
              </div>
            )}

            <PillButton type="submit" variant="primary" fullWidth loading={submitting}>
              {isSignup ? `Create ${roleLabel} Account` : 'Sign In'}
            </PillButton>
          </form>

          {!isSignup && demoCreds && (
            <aside className="demo-creds-box" aria-label="Demo login credentials">
              <div className="demo-creds-box__head">
                <strong>Demo {roleLabel} Credentials</strong>
                <PillButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    playToggleClick();
                    setContact(demoCreds.contact);
                    setPassword(demoCreds.password);
                    setErrors({});
                  }}
                >
                  Fill Demo Credentials
                </PillButton>
              </div>
              <div className="demo-creds-box__rows">
                <span>
                  Email: <code translate="no">{demoCreds.contact}</code>
                </span>
                <span>
                  Password: <code translate="no">{demoCreds.password}</code>
                </span>
              </div>
            </aside>
          )}

          {!isAdmin && (
            <div className="auth-switch">
              {isSignup ? (
                <span>
                  Already have a {role} account?{' '}
                  <Link to={`/${role}/login`}>Log in</Link>
                </span>
              ) : (
                <span>
                  New {role}?{' '}
                  <Link to={`/${role}/signup`}>Create an account</Link>
                </span>
              )}
            </div>
          )}
        </section>
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
