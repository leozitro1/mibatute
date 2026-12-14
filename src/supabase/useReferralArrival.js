import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { captureReferral, forgetReferral, storedReferral } from './referralLink';

export default function useReferralArrival(signedIn) {
  const [candidate, setCandidate] = useState(storedReferral);
  const [validToken, setValidToken] = useState(null);

  useEffect(() => {
    const receive = () => {
      captureReferral();
      setCandidate(storedReferral());
    };
    window.addEventListener('hashchange', receive);
    const clear = () => setCandidate(null);
    window.addEventListener('mercaremate:referral-cleared', clear);
    return () => {
      window.removeEventListener('hashchange', receive);
      window.removeEventListener('mercaremate:referral-cleared', clear);
    };
  }, []);

  useEffect(() => {
    if (!candidate || signedIn) return;
    const controller = new AbortController();
    supabase.rpc('referral_link_available', { p_token: candidate })
      .abortSignal(controller.signal).then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (data === true) setValidToken(candidate);
        else if (!error) forgetReferral();
      });
    return () => controller.abort();
  }, [candidate, signedIn]);

  return !signedIn && validToken === candidate ? validToken : null;
}
