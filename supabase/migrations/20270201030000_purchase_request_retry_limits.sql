begin;

-- A small private counter survives conversation reuse and scheduled chat deletion.
create table public.purchase_request_limits (
 article_id uuid not null references public.articulos(id) on delete cascade,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 request_count integer not null check(request_count>0),
 withdrawn_at timestamptz,
 primary key(article_id,buyer_id)
);
alter table public.purchase_request_limits enable row level security;
revoke all on public.purchase_request_limits from public,anon,authenticated;

-- Recover distinct historical requests from the retained sources, without guessing missing events.
with history as (
 select c.articulo_id article_id,c.buyer_id,c.purchase_request->>'id' request_id,
  case when c.purchase_request->>'outcome'='canceled' then (c.purchase_request->>'resolved_at')::timestamptz end withdrawn_at
 from public.chats c where c.purchase_request->>'id' is not null
 union all
 select s.article_id,s.buyer_id,s.operation_id::text,
  case when s.withdrawn_by_buyer then s.closed_at end
 from public.closed_purchase_summaries s
 union all
 select n.articulo_id,n.buyer_id,substring(n.id from 10 for 36),
  case when n.id like '%-canceled' then n.created_at end
 from public.activity_notifications n
 where n.type='purchase_request' and n.id ~ '^purchase-[[:xdigit:]-]{36}-(pending|accepted|rejected|expired|unavailable|price_changed|canceled)$'
)
insert into public.purchase_request_limits(article_id,buyer_id,request_count,withdrawn_at)
select h.article_id,h.buyer_id,count(distinct h.request_id)::integer,max(h.withdrawn_at)
from history h join public.articulos a on a.id=h.article_id and a.mode='venta'
join auth.users u on u.id=h.buyer_id
group by h.article_id,h.buyer_id;

-- Both the old client wrapper and new clients share the locked admission path.
do $$
declare definition text:=pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric,text)'::regprocedure);
 anchor text:='message_issue:=public.purchase_message_issue(p_message);';
 record_anchor text:='perform public.purchase_notice(c,c.seller_id,''pending'',''Nueva solicitud de compra'');';
begin
 if strpos(definition,anchor)=0 or strpos(definition,record_anchor)=0 or strpos(definition,'pending_units bigint;')=0 then
  raise exception 'Revisar el contrato de solicitudes de compra.';
 end if;
 definition:=replace(definition,'pending_units bigint;','pending_units bigint; previous_requests public.purchase_request_limits%rowtype;');
 definition:=replace(definition,anchor,$rule$
 select * into previous_requests from public.purchase_request_limits where article_id=a.id and buyer_id=uid;
 if previous_requests.request_count>=2 then
  raise exception 'Ya realizaste el máximo de dos solicitudes de compra para esta publicación.';
 end if;
 if previous_requests.withdrawn_at+interval '24 hours'>clock_timestamp() then
  raise exception 'Debes esperar 24 horas desde que cancelaste tu solicitud para volver a solicitar esta publicación.';
 end if;
 $rule$||anchor);
 definition:=replace(definition,record_anchor,$record$
 insert into public.purchase_request_limits(article_id,buyer_id,request_count) values(a.id,uid,1)
 on conflict(article_id,buyer_id) do update set request_count=public.purchase_request_limits.request_count+1;
 $record$||record_anchor);
 execute definition;
end $$;

-- The existing transactional close path is the only place where a buyer withdrawal starts the cooldown.
do $$
declare definition text:=pg_get_functiondef('public.finish_purchase_request(public.chats,text,text)'::regprocedure);
 anchor text:='perform public.purchase_notice(updated,';
begin
 if strpos(definition,anchor)=0 then raise exception 'Revisar el cierre de solicitudes.';end if;
 definition:=replace(definition,anchor,$record$
 if outcome='canceled' then
  insert into public.purchase_request_limits(article_id,buyer_id,request_count,withdrawn_at)
   values(c.articulo_id,c.buyer_id,1,(updated.purchase_request->>'resolved_at')::timestamptz)
  on conflict(article_id,buyer_id) do update set withdrawn_at=excluded.withdrawn_at;
 end if;
 $record$||anchor);
 execute definition;
end $$;
notify pgrst,'reload schema';
commit;
