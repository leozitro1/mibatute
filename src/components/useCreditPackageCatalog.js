import { useEffect, useRef, useState } from 'react';
import { hostedSandboxRead } from '../supabase/wompiSandbox';
import { supabase } from '../supabase/supabaseClient';

export default function useCreditPackageCatalog(active, hosted = false) {
  const [offers, setOffers] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const loaded = useRef(-1);

  useEffect(() => {
    if (!active || loaded.current === revision) return;
    const controller = new AbortController();
    async function load() {
      try {
        const result = hosted
          ? {data:(await hostedSandboxRead('view=packages',controller.signal)).offers}
          : await supabase.rpc('wompi_credit_packages').abortSignal(controller.signal);
        if (result.error) throw new Error('No se pudieron cargar los paquetes.');
        if (controller.signal.aborted) return;
        setError('');
        loaded.current = revision;
        setOffers(result.data);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      }
    }
    void load();
    return () => controller.abort();
  }, [active, hosted, revision]);

  return { offers, error, reload: () => { setError(''); setOffers(null); setRevision(value => value + 1); } };
}
