import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';

export default function useAccountBadges(userId, refreshKey) {
 const [verification,setVerification]=useState(null);
 useEffect(()=>{
  let active=true;
  const refresh=()=>{if(userId&&document.visibilityState!=='hidden')supabase.rpc('account_public_badges',{p_user_id:userId}).then(({data,error})=>{if(active)setVerification({userId,verified:error?null:data?.account_verified===true,sellerRegistered:!error&&data?.seller_registered===true,error:!!error});});};
  const changed=event=>{if(event.detail?.userId===userId)refresh();};
  refresh();document.addEventListener('visibilitychange',refresh);window.addEventListener('mb:seller-registration-changed',changed);
  return()=>{active=false;document.removeEventListener('visibilitychange',refresh);window.removeEventListener('mb:seller-registration-changed',changed);};
 },[userId,refreshKey]);
 return verification?.userId===userId?verification:null;
}
