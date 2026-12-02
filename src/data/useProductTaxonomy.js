import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../supabase/supabaseClient.js';

const empty = [];
const listeners = new Set();
let rows = empty, pending, fetchedAt = 0;
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => rows;
export async function refreshProductTaxonomy(force = false) {
  if (pending && !force) return pending;
  if (!force && Date.now() - fetchedAt < 300000) return rows;
  const request = supabase.rpc('market_product_taxonomy').then(({ data, error }) => {
    if (error) throw error;
    if (pending === request) {
      rows = (data || []).map(row => ({ ...row, subs: row.children.map(child => child.key) }));
      fetchedAt = Date.now();
      listeners.forEach(listener => listener());
    }
    return rows;
  }).finally(() => { if (pending === request) pending = null; });
  pending = request;
  return request;
}
export default function useProductTaxonomy() {
  const data = useSyncExternalStore(subscribe, snapshot, () => empty);
  useEffect(() => { refreshProductTaxonomy().catch(() => {}); }, []);
  return data;
}
