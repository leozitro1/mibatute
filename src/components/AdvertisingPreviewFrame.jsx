import { advertisingCopyLayout } from '../sponsors/advertisingCopy.js';
import { useEffect, useRef, useState } from 'react';
import LocalSponsoredCard from './LocalSponsoredCard.jsx';
import SponsorCarouselCreative, { SponsorCarouselHeading } from './SponsorCarouselCreative.jsx';
import { advertisingPreviewContent, AD_WEB_PREVIEW_WIDTHS } from '../sponsors/advertisingPreview.js';
import '../index.css';
import '../components/HomeCatalog.css';
import '../components/DesignProposal.css';
import '../components/MarketplaceSurfaces.css';
import '../sponsors/advertisingPreviewFrame.css';

export default function AdvertisingPreviewFrame() {
  const [content, setContent] = useState(() => advertisingPreviewContent());
  const root = useRef(null);
  const mobile = new URLSearchParams(window.location.search).get('mode') === 'mobile';
  useEffect(() => {
    if (!mobile) import('../sponsors/advertisingPreviewWeb.css');
  }, [mobile]);
  useEffect(() => {
    const receive = event => {
      if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'mb:ad-preview-content') return;
      const data = event.data.content;
      if (data && typeof data === 'object') setContent(advertisingPreviewContent(data, data.image));
    };
    window.addEventListener('message', receive);
    window.parent.postMessage({ type: 'mb:ad-preview-ready' }, window.location.origin);
    return () => window.removeEventListener('message', receive);
  }, []);
  useEffect(() => {
    let animation;
    const measure = () => {
      cancelAnimationFrame(animation);
      animation = requestAnimationFrame(() => {
        const rect = root.current?.getBoundingClientRect();
        if (rect) window.parent.postMessage({ type: 'mb:ad-preview-size', placement: content.placement, copy: advertisingCopyLayout(root.current, content.placement, mobile), bounds: { width: rect.width, height: rect.height, left: rect.left, top: rect.top } }, window.location.origin);
      });
    };
    const observer = new ResizeObserver(measure);
    if (root.current) {
      observer.observe(root.current);
      root.current.querySelectorAll('.sponsor-carousel-copy h4, .product-card-description, .local-sponsored-brand strong')
        .forEach(node => observer.observe(node));
    }
    document.fonts.addEventListener('loadingdone', measure);
    measure();
    return () => { document.fonts.removeEventListener('loadingdone', measure); observer.disconnect(); cancelAnimationFrame(animation); };
  }, [content.placement, mobile]);
  const sponsor = { imagen_url: content.image, mobile_image_url: content.mobile_image, texto: content.title, descripcion: content.description, badge: mobile ? content.brand : 'Publicidad' };
  return <div inert className={`mb-design-preview catalog-proposal advertising-frame-page${mobile ? ' advertising-frame-mobile mobile-app-catalog' : ' advertising-frame-web'}`}
    style={mobile ? undefined : { '--ad-sidebar-width': `${AD_WEB_PREVIEW_WIDTHS.sidebar}px`, '--ad-listing-width': `${AD_WEB_PREVIEW_WIDTHS.listing}px` }}>
    <main className="marketplace-main max-w-7xl mx-auto px-4 py-8">
      <div className="home-catalog flex flex-col lg:flex-row gap-4 lg:gap-8">
        <aside className="contents lg:block lg:w-1/4 shrink-0 min-w-0">
          {/* Keep filter-only :first-child rules off the advertisement wrapper. */}
          {!mobile && <div data-preview-filter-placeholder aria-hidden="true" style={{ display: 'none' }} />}
          {content.placement === 'sidebar' && <div className="home-catalog-sponsors order-3 min-w-0 lg:mt-6">
            <section ref={root} className="sponsor-carousel min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
              <SponsorCarouselHeading /><div className="block"><SponsorCarouselCreative sponsor={sponsor} /></div>
            </section>
          </div>}
        </aside>
        <div className="home-catalog-results order-2 min-w-0 lg:w-3/4"><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6" data-testid="home-listings">
          {content.placement === 'listing' && <LocalSponsoredCard ad={content} cardRef={root} />}
        </div></div>
      </div>
    </main>
  </div>;
}

