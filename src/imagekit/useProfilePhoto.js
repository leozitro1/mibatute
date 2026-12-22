import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient.js';
import { useLocalImages } from './localImages.js';
import { createProfilePhotoResolver } from './profilePhotoCache.js';

const resolvePhoto = createProfilePhotoResolver();

async function resolveProfilePhoto(source, client, accessToken) {
  if (source.startsWith('storage-profile:')) {
    const path = source.slice('storage-profile:'.length);
    if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(?:jpg|png|webp|gif)$/i.test(path)) return '';
    const { data } = await client.storage.from('profile-photos').createSignedUrl(path, 300);
    return data?.signedUrl || '';
  }
  if (useLocalImages && source.startsWith('local-profile:')) {
    const { data } = await client.storage.from('local-profile-photos').createSignedUrl(source.slice(14), 300);
    return data?.signedUrl || '';
  }
  if (useLocalImages && source.startsWith(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/local-images/mibatute/perfiles/`)) return source;
  const response = await fetch('/api/profile-photo', { method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) });
  return response.ok ? (await response.json()).url || '' : '';
}

function requestProfilePhoto(source, client) {
  return resolvePhoto(source, client, resolveProfilePhoto);
}

export default function useProfilePhoto(source, client = supabase) {
  const [resolved, setResolved] = useState(null);
  const reference = typeof source === 'string' ? source.trim() : '';
  useEffect(() => {
    if (!reference) return;
    let active = true;
    requestProfilePhoto(reference, client).then(url => { if (active) setResolved({ reference, client, url }); }).catch(() => {});
    return () => { active = false; };
  }, [reference, client]);
  return reference && resolved?.reference === reference && resolved.client === client ? resolved.url : '';
}

export function useProfilePhotoBatch(sources, client = supabase) {
  const key = JSON.stringify([...new Set(sources.filter(value=>typeof value==='string' && value))].sort());
  const [result,setResult]=useState(null);
  useEffect(()=>{
    let active=true;
    async function load() {
      const references=JSON.parse(key);
      if (!references.length) return;
      const {data}=await client.auth.getSession();
      if (!data?.session?.access_token) return;
      const urls={};
      const remaining=[];
      const storage=new Map();
      for (const source of references) {
        const bucket=source.startsWith('storage-profile:')?'profile-photos':useLocalImages&&source.startsWith('local-profile:')?'local-profile-photos':null;
        if (bucket) {
          const path=source.slice(source.indexOf(':')+1);
          if (!/^[a-f0-9-]{36}\/[\w.-]+\.(?:jpg|jpeg|png|webp|gif)$/i.test(path)) continue;
          if (!storage.has(bucket)) storage.set(bucket,[]);
          storage.get(bucket).push({source,path});
        } else if (useLocalImages && source.startsWith(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/local-images/mibatute/perfiles/`)) urls[source]=source;
        else remaining.push(source);
      }
      await Promise.all([...storage].map(async ([bucket,entries])=>{
        const {data}=await client.storage.from(bucket).createSignedUrls(entries.map(entry=>entry.path),300);
        for (const entry of entries) urls[entry.source]=data?.find(photo=>photo.path===entry.path)?.signedUrl||'';
      }));
      for (let i=0;i<remaining.length;i+=200) {
        const response=await fetch('/api/profile-photo',{method:'POST',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({sources:remaining.slice(i,i+200)})});
        if (response.ok) Object.assign(urls,(await response.json()).urls);
      }
      if (active) setResult({key,urls});
    }
    load().catch(()=>{});
    return ()=>{active=false;};
  },[key,client]);
  return result?.key===key?result.urls:{};
}
