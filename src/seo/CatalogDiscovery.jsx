import StyledSelect from '../components/StyledSelect.jsx';

export function CatalogPagination({pagination}) {
 if(!pagination||(!pagination.previous&&!pagination.next))return null;
 return <nav className="seo-pagination" aria-label="Páginas del catálogo">
  {pagination.previous&&<a href={pagination.previous} rel="prev">Anterior</a>}
  <span aria-current="page">Página {pagination.page}</span>
  {pagination.next&&<a href={pagination.next} rel="next">Siguiente</a>}
 </nav>;
}

export function CatalogContinuation({page,items,pagination,cities,selectedCity,onCityChange}) {
 const money=new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
 return <section className="catalog-discovery" aria-label="Publicaciones del catálogo">
  <h1>{page.label}</h1>
  <p><a href={pagination.first}>Ver catálogo y filtros</a></p>
  {cities && <div className="my-3 max-w-xs">
   <StyledSelect searchable aria-label="Seleccionar ciudad" value={selectedCity} onChange={event=>onCityChange(event.target.value)}>
    {cities.map(({city})=><option key={city} value={city}>{city}</option>)}
   </StyledSelect>
  </div>}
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
