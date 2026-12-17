import {homeDiscoveryGroups} from './catalogDiscovery.js';

export function HomeDiscovery({data}) {
 const groups=homeDiscoveryGroups(data);
 if(!groups.length)return null;
 return <nav className="catalog-discovery" aria-label="Explorar catálogo">
  <h2>Explora Mercaremate</h2>
  <div className="catalog-discovery-groups">{groups.map(({label,links})=><div key={label}>
   <h3>{label}</h3><ul>{links.map(link=><li key={link.path}><a href={link.path}>{link.label}</a></li>)}</ul>
  </div>)}</div>
 </nav>;
}

export function CatalogPagination({pagination}) {
 if(!pagination||(!pagination.previous&&!pagination.next))return null;
 return <nav className="seo-pagination" aria-label="Páginas del catálogo">
  {pagination.previous&&<a href={pagination.previous} rel="prev">Anterior</a>}
  <span aria-current="page">Página {pagination.page}</span>
  {pagination.next&&<a href={pagination.next} rel="next">Siguiente</a>}
 </nav>;
}

export function CatalogContinuation({page,items,pagination}) {
 const money=new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
 return <section className="catalog-discovery" aria-label="Publicaciones del catálogo">
  <h1>{page.label}</h1>
  <p><a href={pagination.first}>Ver catálogo y filtros</a></p>
  <ul className="seo-catalog-items">{items.map(item=><li key={item.id}>
   <a href={'/producto/'+item.seo_slug+'-'+item.id}>
    {item.image&&<img src={item.image} alt="" loading="lazy" width="240" height="180" />}
    <span>{item.title}</span>
    <strong>{item.price>0?money.format(item.price):'Gratis'}</strong>
   </a>
  </li>)}</ul>
  <CatalogPagination pagination={pagination}/>
 </section>;
}
