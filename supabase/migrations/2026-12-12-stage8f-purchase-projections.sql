begin;
grant select(inventory_reserved) on public.articulos to anon,authenticated;

do $$
declare d text;
begin
 d:=pg_get_functiondef('public.market_private_article(uuid)'::regprocedure);
 d:=replace(d,$old$'inventory_available',a.inventory_available,$old$,$new$'inventory_available',a.inventory_available,'inventory_reserved',a.inventory_reserved,$new$);
 d:=replace(d,'r.expires_at>now()', '(r.committed or r.expires_at>now())');
 d:=replace(d,$old$to_jsonb(a)$old$,$new$to_jsonb(a)||jsonb_build_object('purchase_cycle_closed', exists(
  select 1 from public.sale_inventory_cycles i where i.article_id=a.id and i.cycle=a.inventory_cycle and i.commitment_closed))$new$);
 execute d;

 d:=pg_get_functiondef('public.guard_direct_sale_chat_delete()'::regprocedure);
 execute replace(d,$old$ if old.direct_sale and auth.uid() is not null$old$,$new$ if old.purchase_request is not null and old.status='pending' and auth.uid() is not null then
  raise exception 'Cancela la solicitud antes de retirar la conversación.' using errcode='42501';
 end if;
 if old.direct_sale and auth.uid() is not null$new$);

 d:=pg_get_functiondef('public.my_article_favorites()'::regprocedure);
 execute replace(d,$old$when a.status not in ('entregado','pausado')$old$,$new$when a.mode='venta' and a.status='disponible' and a.inventory_available=0 and a.inventory_reserved>0 then 'reservado'
    when a.status not in ('entregado','pausado')$new$);

 d:=pg_get_viewdef('public.seo_public_articles'::regclass);
 d:=replace(d,$old$WHEN ((status = 'vencido'::text)$old$,
  $new$WHEN (mode='venta' AND status='disponible' AND estado='disponible' AND inventory_available=0 AND inventory_reserved>0) THEN 'reservada'::text
   WHEN ((status = 'vencido'::text)$new$);
 if strpos(d,'inventory_reserved')=0 then raise exception 'No se pudo adaptar la disponibilidad SEO.'; end if;
 execute 'create or replace view public.seo_public_articles as '||d;
end $$;

create or replace function public.purchase_notice(c public.chats, recipient uuid, event text, label text)
returns void language sql security definer set search_path='' as $$
 insert into public.activity_notifications(id,recipient_id,type,articulo_id,chat_id,buyer_id,title,subtitle)
 values('purchase-'||(c.purchase_request->>'id')||'-'||event,recipient,'purchase_request',
  c.articulo_id,c.id,c.buyer_id,label,concat(c.interested_units,' unidad(es) · ',c.purchase_request->>'price',' COP por unidad · Ciclo ',c.purchase_request->>'cycle'))
 on conflict do nothing
$$;
notify pgrst,'reload schema';
commit;
