const ITERATIONS = 100000;

export function isWebCryptoAvailable() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.crypto && window.crypto.subtle && window.crypto.getRandomValues)
  );
}

export function normalizeContact(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  return trimmed.replace(/[\s()-]/g, '');
}

function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPassword(password, existingSaltBase64 = null, iterations = ITERATIONS) {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Web Crypto API is unavailable. Please open RideTogether on http://localhost or HTTPS.'
    );
  }

  const enc = new TextEncoder();
  const saltBytes = existingSaltBase64
    ? base64ToBytes(existingSaltBase64)
    : window.crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hashBase64: bytesToBase64(new Uint8Array(derivedBits)),
    saltBase64: existingSaltBase64 || bytesToBase64(saltBytes),
    iterations,
  };
}

export async function verifyPassword(
  password,
  storedHashBase64,
  saltBase64,
  iterations = ITERATIONS
) {
  const result = await hashPassword(password, saltBase64, iterations);
  return timingSafeEqual(result.hashBase64, storedHashBase64);
}
