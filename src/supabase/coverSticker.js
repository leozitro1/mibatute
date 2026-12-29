import {supabase} from './supabaseClient.js';
export async function setArticleCoverSticker(id,sticker){
 try{
  const {error}=await supabase.rpc('owner_set_cover_sticker',{p_article:id,p_sticker:sticker});
  return error?{success:false,error:error.message}:{success:true};
 }catch(error){return {success:false,error:error?.message||'No se pudo guardar el sticker.'};}
}
