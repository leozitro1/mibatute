import useVisibleSponsor from '../sponsors/useVisibleSponsor.js';
import ContactButton from './ContactButton.jsx';
import { useEffect,useRef,useState } from 'react';
import { recordSponsorClick,useSponsorImpression,useSponsorSlots } from '../sponsors/publicSponsors.js';
import { sponsorCreative } from '../sponsors/model.js';
import SponsorCarouselCreative, { SponsorCarouselHeading } from './SponsorCarouselCreative.jsx';
import './CarouselLayout.css';

export default function SponsorCarousel({sponsorFilters}) {
  const sponsors=useSponsorSlots('footer',sponsorFilters);
  const [index,setIndex]=useState(0),[hovered,setHovered]=useState(false),[focused,setFocused]=useState(false);
  const root=useRef(null),sponsor=sponsors.length?sponsorCreative(sponsors[index%sponsors.length],Math.floor(index/sponsors.length)):null;
  const visible = useVisibleSponsor(root);
  useSponsorImpression(root,sponsor?.id,'footer',sponsor?.exposure_token);
  useEffect(()=>{
    if(!visible||hovered||focused||(sponsors.length<2&&!(sponsor?.creative_assets?.length>1)))return;
    const timer=setInterval(()=>setIndex(previous=>previous+1),6500);
    return()=>clearInterval(timer);
  },[visible,hovered,focused,sponsors.length,sponsor?.creative_assets?.length]);
  const click=event=>{if(sponsor)recordSponsorClick(sponsor.id,'footer',sponsor.exposure_token,event);};
  const creative = <SponsorCarouselCreative sponsor={sponsor} />;
  return <section ref={root} aria-label="Patrocinadores" aria-roledescription="carrusel" className="sponsor-carousel min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
    onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
    <SponsorCarouselHeading />
    {sponsor?.enlace ? <a href={sponsor.enlace} target="_blank" rel="sponsored noopener noreferrer" onClick={click} onAuxClick={event=>{if(event.button===1)click(event);}} aria-label={`Visitar patrocinador: ${sponsor.texto}`} className="block focus-visible:outline-2 focus-visible:outline-forest-green">{creative}</a>
      : <ContactButton subject="Publicidad en Mercaremate" onClick={click} aria-label="Contactar a Mercaremate para publicidad" className="block w-full text-left focus-visible:outline-2 focus-visible:outline-forest-green">{creative}</ContactButton>}
  </section>;
}
