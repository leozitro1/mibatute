export async function setArticleCoverFrame(id,frame) {
  try {
    const {supabase}=await import('./supabaseClient.js');
    const {error}=await supabase.rpc('owner_set_cover_frame',{p_article:id,p_frame:frame});
    return error?{success:false,error:error.message}:{success:true};
  } catch(error) {
    return {success:false,error:error?.message||'No se pudo guardar el encuadre.'};
  }
}
