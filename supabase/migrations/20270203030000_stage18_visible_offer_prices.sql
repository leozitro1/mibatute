begin;
-- Use the catalogue's effective availability, including legacy articles with an implicit expiry.
alter policy visible_offers on public.sale_offers
using (
  not retired and due <= statement_timestamp()
  and exists (select from public.current_sale_offers visible where visible.article = sale_offers.article)
  and exists (select from public.articulos a where a.id = sale_offers.article)
);
commit;
