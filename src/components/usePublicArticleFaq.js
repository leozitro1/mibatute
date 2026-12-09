import { useEffect, useRef, useState } from 'react';

const EMPTY = [];

export async function readPublicArticleFaq(client, id) {
  const { data, error } = await client.rpc('seo_article', { p_id: id });
  return !error && Array.isArray(data?.faq) ? data.faq : EMPTY;
}

export default function usePublicArticleFaq(client, id, accountId, revision, initialFaq) {
  const key = id ? JSON.stringify([id, accountId, revision]) : null;
  const request = useRef(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!key || initialFaq) {
      request.current = null;
      return;
    }
    if (request.current?.key !== key) {
      request.current = { key, promise: readPublicArticleFaq(client, id).catch(() => EMPTY) };
    }
    let active = true;
    const pending = request.current;
    pending.promise.then(faq => { if (active) setResult({ key, faq }); });
    return () => { active = false; };
  }, [client, id, initialFaq, key]);
  if (!key) return EMPTY;
  return initialFaq ?? (result?.key === key ? result.faq : EMPTY);
}
