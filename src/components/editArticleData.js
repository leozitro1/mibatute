export function getEditableArticle(article = {}) {
  const mode = String(article.mode || article.tipo || "donacion").toLowerCase();
  return {
    title: article.title || article.titulo || "",
    description: article.description || article.descripcion || "",
    city: article.city || article.ciudad || "",
    locationReference: article.location_reference || "",
    locality: article.locality || article.localidad_es || "",
    category: article.category || article.categoria || "",
    subcategory: article.subcategory || article.subcategoria || "",
    mode: mode.includes("venta") ? "venta" : "donacion",
    price: (!article.sale_offer?.retired ? article.sale_offer?.original : null) ?? article.price ?? article.precio ?? "",
    is_featured: !!(article.is_featured ?? article.isFeatured),
    sizeClass: article.size_class || "",
    conditionScore: Object.hasOwn(article, 'estado_producto') ? article.estado_producto : 8,
    catalogAttributes: article.catalog_attributes || {},
    faq: Array.isArray(article.faq) ? article.faq : [],
  };
}
