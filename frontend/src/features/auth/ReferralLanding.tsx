import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { storeReferral } from '@/lib/referral';

/**
 * Handles the pretty referral link `/r/:code`. It stashes the code so it survives the OAuth
 * round-trip, then sends the visitor to the marketing page where they can sign up.
 */
export function ReferralLanding() {
  const { code } = useParams<{ code: string }>();

  useEffect(() => {
    if (code) {
      storeReferral(code);
    }
  }, [code]);

  return <Navigate to="/" replace />;
}
