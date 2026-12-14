import {useEffect,useState} from 'react';
import {ArrowLeft,MapPin} from 'lucide-react';
import {supabase} from '../supabase/supabaseClient';
import ProfileAvatar from './ProfileAvatar.jsx';
import UserTrustBadges from './UserTrustBadges.jsx';
import ReputationSummary from './ReputationSummary.jsx';
import './SellerCatalogHeader.css';

export default function SellerCatalogHeader({seller,user,total,busy,onBack}) {
 const [summary,setSummary]=useState(null);
 const sellerId=seller.id;
 const sellerSummary=summary?.sellerId===sellerId ? summary?.data : null;
 useEffect(()=>{
  if (!sellerId) return;
  const controller=new AbortController();
  supabase.rpc('public_seller_reputation',{p_seller:sellerId}).abortSignal(controller.signal).then(({data,error})=>{
   if (!controller.signal.aborted && !error && data) setSummary({sellerId,data});
  });
  return ()=>controller.abort();
 },[sellerId]);
 const location=[seller.city,seller.locality].filter(Boolean).join(', ');
 return <section className="seller-catalog-header" aria-labelledby="seller-catalog-name">
  <div className="seller-catalog-avatar"><ProfileAvatar user={user} photo={seller.photo} name={seller.nombre}/></div>
  <div className="seller-catalog-identity">
   <h1 id="seller-catalog-name"><span>Publicaciones de:</span>{seller.nombre}</h1>
   <UserTrustBadges verified={seller.verified} sellerRegistered={seller.sellerRegistered}/>
   <div className="seller-catalog-meta">
    <ReputationSummary userId={seller.id} reputation={sellerSummary || seller.reputation} sales={sellerSummary?.sales} sellerName={seller.nombre || "este vendedor"} />
    {location&&<span className="seller-catalog-location"><MapPin size={14} aria-hidden="true"/>{location}</span>}
   </div>
  </div>
  <div className="seller-catalog-actions">
   <button type="button" onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/>Volver</button>
   {!busy&&<span>{total} {total===1?'publicación':'publicaciones'}</span>}
  </div>
 </section>;
}
