/**
 * Referral code handling for the signup flow.
 *
 * A referral link lands on the marketing site as `/?ref=CODE`. The user may click around before
 * logging in, and the OAuth round-trip leaves the SPA entirely, so we stash the code in
 * sessionStorage the moment we see it and read it back when building the login URL.
 */
const STORAGE_KEY = 'deploylane.ref';

/** Remembers a referral code (from the /r/:code pretty link). */
export function storeReferral(code: string): void {
  try {
    if (code && code.trim()) {
      sessionStorage.setItem(STORAGE_KEY, code.trim().slice(0, 16));
    }
  } catch {
    /* ignore */
  }
}

/** Reads ?ref= from the current URL and remembers it for the eventual login. */
export function captureReferralFromUrl(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref && ref.trim()) {
      sessionStorage.setItem(STORAGE_KEY, ref.trim().slice(0, 16));
    }
  } catch {
    // sessionStorage can throw in private modes; a missing referral is never fatal.
  }
}

/** The remembered referral code, if any. */
export function getStoredReferral(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Clears the stored code once it has served its purpose. */
export function clearStoredReferral(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
