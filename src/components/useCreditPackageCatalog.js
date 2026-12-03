import { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';

export default function useCreditPackageCatalog(active) {
  const [offers, setOffers] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const loaded = useRef(-1);

  useEffect(() => {
    if (!active || loaded.current === revision) return;
    const controller = new AbortController();
    supabase.rpc('wompi_credit_packages').abortSignal(controller.signal).then(({ data, error: failure }) => {
      if (controller.signal.aborted) return;
      if (failure) setError('No se pudieron cargar los paquetes.');
      else {
        setError('');
        loaded.current = revision;
        setOffers(data);
      }
    });
    return () => controller.abort();
  }, [active, revision]);

  return { offers, error, reload: () => { setError(''); setOffers(null); setRevision(value => value + 1); } };
}
