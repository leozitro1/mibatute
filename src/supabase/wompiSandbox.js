import {supabase} from './supabaseClient';

export async function hostedSandboxRead(query, signal) {
  const {data}=await supabase.auth.getSession();
  const token=data?.session?.access_token;
  if (!token) throw new Error('Inicia sesión con la cuenta de prueba autorizada.');
  const response=await fetch('/api/wompi-checkout?'+query,{
    headers:{Authorization:`Bearer ${token}`},signal,
  });
  const result=await response.json();
  if(!response.ok||!result.configured) throw new Error(result.error||'Wompi Sandbox no está disponible.');
  return result;
}
