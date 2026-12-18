import { createContext, useContext, useState } from 'react';
import {
  clearSessionUser,
  consumeRateLimit,
  createUserAccount,
  deleteOwnUserAccount,
  findUserByContact,
  getSessionUser,
  getUserById,
  resetAllAppData,
  saveDriverVehicle,
  saveSessionUser,
  updateOwnProfile,
} from '../utils/rideStorage';
import { ensureDemoAccountsSeeded } from '../features/auth/demoAccounts';
import {
  hashPassword,
  isWebCryptoAvailable,
  normalizeContact,
  verifyPassword,
} from '../features/auth/passwordCrypto';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSessionUser());

  async function signupAccount({
    role,
    name,
    contact,
    password,
    genderSelfDeclared = 'prefer_not_to_say',
    privacyConsent = true,
    initialVehicle = null,
  }) {
    if (!privacyConsent) {
      return {
        ok: false,
        field: 'form',
        error: 'Accept the draft Privacy Policy & data notice to create an account.',
      };
    }

    const normalizedContact = normalizeContact(contact);
    if (!normalizedContact) {
      return {
        ok: false,
        field: 'contact',
        error: 'Enter a valid email address or mobile number.',
      };
    }

    if (isSupabaseConfigured && supabase && normalizedContact.includes('@')) {
      const { data, error } = await supabase.auth.signUp({
        email: normalizedContact,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/${role}/login`,
          data: { full_name: name },
        },
      });
      if (error) {
        return { ok: false, field: 'contact', error: error.message };
      }
      if (data.user && !data.session) {
        return {
          ok: true,
          requiresEmailVerification: true,
          message: 'Check your email to verify your account before signing in.',
        };
      }
    }

    if (!isWebCryptoAvailable()) {
      return {
        ok: false,
        field: 'form',
        error: 'Password hashing requires http://localhost or HTTPS.',
      };
    }

    await ensureDemoAccountsSeeded();
    const existing = findUserByContact(normalizedContact);
    if (existing) {
      return {
        ok: false,
        field: 'contact',
        error: 'An account with this email or phone already exists.',
      };
    }

    const { hashBase64, saltBase64, iterations } = await hashPassword(password);
    const created = createUserAccount({
      role: role === 'driver' ? 'driver' : 'passenger',
      name,
      contact: normalizedContact,
      genderSelfDeclared,
      privacyConsentAt: new Date().toISOString(),
      passwordHash: hashBase64,
      salt: saltBase64,
      iterations,
    });

    if (!created.ok) {
      return { ok: false, field: 'contact', error: created.error };
    }

    if (role === 'driver' && initialVehicle) {
      saveDriverVehicle(created.user.id, initialVehicle);
    }

    saveSessionUser(created.user);
    setUser(getSessionUser());
    return { ok: true, user: created.user };
  }

  async function loginAccount({ role, contact, password }) {
    const normalizedContact = normalizeContact(contact);
    const rl = consumeRateLimit('login', normalizedContact || 'anon', 6, 60_000);
    if (!rl.allowed) {
      return {
        ok: false,
        field: 'form',
        error: `Too many login attempts. Please wait ${rl.retryAfterSeconds}s.`,
      };
    }

    if (!isWebCryptoAvailable()) {
      return {
        ok: false,
        field: 'form',
        error: 'Password verification requires http://localhost or HTTPS.',
      };
    }

    await ensureDemoAccountsSeeded();
    const found = findUserByContact(normalizedContact, role);
    if (!found) {
      const otherRoleUser = findUserByContact(normalizedContact);
      if (otherRoleUser) {
        return {
          ok: false,
          field: 'contact',
          error: `This contact belongs to a ${otherRoleUser.role} account. Use the ${otherRoleUser.role} login door.`,
        };
      }
      return {
        ok: false,
        field: 'contact',
        error: 'No account found with that email or phone.',
      };
    }

    if (found.isSuspended) {
      return {
        ok: false,
        field: 'form',
        error: 'This account has been suspended by an administrator.',
      };
    }

    const valid = await verifyPassword(
      password,
      found.passwordHash,
      found.salt,
      found.iterations
    );

    if (!valid) {
      return {
        ok: false,
        field: 'password',
        error: 'Incorrect password. Please try again.',
      };
    }

    saveSessionUser(found);
    setUser(getSessionUser());
    return { ok: true, user: found };
  }

  function updateProfile(patch) {
    if (!user?.userId) return { ok: false, error: 'Not signed in.' };
    const res = updateOwnProfile(user.userId, patch);
    if (res.ok) {
      setUser(getSessionUser());
    }
    return res;
  }

  function refreshSessionProfile() {
    if (!user?.userId) return;
    const latest = getUserById(user.userId);
    if (latest) {
      if (latest.isSuspended) {
        clearSessionUser();
        setUser(null);
        return;
      }
      saveSessionUser(latest);
      setUser(getSessionUser());
    }
  }

  function logout() {
    clearSessionUser();
    setUser(null);
  }

  function deleteAccount() {
    if (!user?.userId) return { ok: false };
    const res = deleteOwnUserAccount(user.userId);
    setUser(null);
    return res;
  }

  function resetSessionAndData() {
    resetAllAppData();
    setUser(null);
  }

  const resolvedUser = user ? { ...user, id: user.userId } : null;

  return (
    <AuthContext.Provider
      value={{
        user: resolvedUser,
        isLoggedIn: Boolean(resolvedUser),
        role: resolvedUser?.role || null,
        signupAccount,
        loginAccount,
        updateProfile,
        refreshSessionProfile,
        logout,
        deleteAccount,
        resetSessionAndData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
