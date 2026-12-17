import { useState } from 'react';
import { ArrowUpRight,ChevronLeft,ChevronRight } from 'lucide-react';
import './CarouselLayout.css';

export default function HeroBanner({onLearnMore,onExplore,onBlog}) {
  const slides=[
    {title:'Compra, vende y dona cerca de ti',description:'Encuentra publicaciones en tu ciudad, acuerda el precio directamente o publica gratis.',label:'¿Cómo funciona?',action:onLearnMore},
    {title:'Guías de Mercaremate',description:'Conoce las recomendaciones para usar Mercaremate.',label:'Ver guías',action:onBlog||onLearnMore}
  ];
  const [index,setIndex]=useState(0),slide=slides[index];
  return <section aria-label="Banner institucional" data-community="true" className="hero-banner relative mb-5 overflow-hidden rounded-lg border border-white/10 bg-forest-green shadow-sm sm:mb-8">
    <div className="hero-banner-content relative px-4 py-4 sm:px-10 sm:py-7 md:px-14 md:py-8">
      <div className="hero-banner-copy flex flex-col gap-2 sm:gap-3 md:max-w-2xl">
        <h2 className="break-words text-2xl font-black leading-tight text-white sm:text-4xl md:text-5xl">{slide.title}</h2>
        <p className="max-w-xl break-words text-sm text-white/85 sm:text-base">{slide.description}</p>
        <div className="hero-banner-cta pt-1">{onExplore&&<button type="button" className="hero-explore" onClick={onExplore}>Explorar avisos <ArrowUpRight size={17} /></button>}
          <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-5 py-2 text-sm font-black text-forest-green" onClick={slide.action}>{slide.label}</button></div>
      </div>
      <div className="hero-banner-controls mt-4 flex justify-end gap-2">
        <button type="button" aria-label="Banner anterior" className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 text-white" onClick={()=>setIndex((index+slides.length-1)%slides.length)}><ChevronLeft size={20} /></button>
        <button type="button" aria-label="Siguiente banner" className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 text-white" onClick={()=>setIndex((index+1)%slides.length)}><ChevronRight size={20} /></button>
      </div>
    </div>
  </section>;
}
