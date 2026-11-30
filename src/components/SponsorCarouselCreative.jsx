import './CarouselLayout.css';

export function SponsorCarouselHeading() {
  return <div className="sponsor-carousel-heading flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3"><h3 className="text-xs font-black uppercase text-gray-800">Patrocinadores</h3><a href="/publicidad" className="text-[10px] text-gray-400" style={{textDecoration:'none'}}>Publicidad</a></div>;
}

export default function SponsorCarouselCreative({ sponsor }) {
  return <>
    <div className="sponsor-carousel-media relative aspect-square bg-gray-100"><picture>{sponsor?.mobile_image_url && <source media="(max-width: 767px)" srcSet={sponsor.mobile_image_url} />}<img src={sponsor?.imagen_url || 'https://images.unsplash.com/photo-1557838923-2985c318be48?w=640&q=75&auto=format&fit=crop'} alt={sponsor?.texto || 'Publicidad en Mercaremate'} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /></picture></div>
    <div className="sponsor-carousel-copy px-4 pt-4 pb-3"><h4 className="break-words text-lg font-black text-gray-800">{sponsor?.texto || 'Anuncia tu marca en Mercaremate'}</h4><p className="mt-1 break-words text-sm leading-5 text-gray-500">{sponsor?.descripcion || 'Conoce nuestras opciones de publicidad.'}</p></div>
  </>;
}
