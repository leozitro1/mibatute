import { supabase } from "./supabaseClient";
import { queryMisRescates } from "./rescatesQuery";

export async function obtenerMisRescates(userId) {
  try {
    if (!userId) return {data:[],error:null};
    const [current, summaries] = await Promise.all([
      queryMisRescates(supabase,userId,{includeClosedPurchases:true}),
      supabase.rpc('my_closed_purchase_summaries'),
    ]);
    if (current.error || summaries.error) return {data:[],error:current.error || summaries.error};
    return {data:[...current.data,...(summaries.data || [])],error:null};
  } catch (error) {
    return { data: [], error };
  }
}
