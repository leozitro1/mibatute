begin;
-- The catalogue runs as its caller. Expose only live price fields through the existing article relationship.
grant select(article,original,amount,rate) on public.sale_offers to anon,authenticated;
create policy visible_offers on public.sale_offers for select to anon,authenticated
using (not retired and due<=statement_timestamp() and exists(
 select from public.articulos a where a.id=article and a.status='disponible' and a.estado='disponible'
 and a.inventory_available>0 and a.publication_expires_at>statement_timestamp()
));
create function public.offer_cache_safe() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.sale_offers where not retired and due>statement_timestamp() and due<=statement_timestamp()+interval '70 seconds')
$$;
grant execute on function public.offer_cache_safe(),public.offer_settings(jsonb) to anon,authenticated;
revoke all on function public.sale_offer(public.articulos) from public,anon,authenticated;
create view public.current_sale_offers with (security_barrier=true) as
 select article,amount from public.sale_offers o where not retired and due<=statement_timestamp()
 and exists(select from public.seo_public_articles s where s.id=o.article and s.availability='disponible');
revoke all on public.current_sale_offers from public,anon,authenticated;
grant select on public.current_sale_offers to anon,authenticated;
do $patch$
declare d text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
begin
 d:=replace(d,$old$not exists(select from public.sale_offers where not retired and due>statement_timestamp() and due<=statement_timestamp()+interval '70 seconds')$old$,'public.offer_cache_safe()');
 -- Privileged calls bypass RLS, so use an explicit time-limited projection for all callers.
 execute replace(d,'public.sale_offers offer on offer.article=a.id and not offer.retired and offer.due<=statement_timestamp()', 'public.current_sale_offers offer on offer.article=a.id');
end $patch$;
notify pgrst,'reload schema';
commit;
