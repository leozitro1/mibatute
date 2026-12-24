begin;

create function public.staff_purchase_request_messages(p_article uuid,p_reason text,p_page integer default 1,p_snapshot timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare reason text:=btrim(coalesce(p_reason,'')); page integer:=greatest(1,least(coalesce(p_page,1),500));
 snapshot timestamptz:=least(coalesce(p_snapshot,statement_timestamp()),statement_timestamp()); rows jsonb; total integer;
begin
 perform public.staff_require('chat_audit');
 if char_length(reason) not between 8 and 500 then raise exception 'Indica un motivo de revisión de 8 a 500 caracteres.';end if;
 if not exists(select 1 from public.articulos where id=p_article and mode='venta') then raise exception 'La publicación de venta no existe.';end if;
 select count(*) into total from public.chats c where c.articulo_id=p_article and c.purchase_request is not null
  and coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at)<=snapshot;
 page:=least(page,greatest(1,ceil(total/20.0)::integer));
 select coalesce(jsonb_agg(to_jsonb(r) order by r.requested_at desc,r.id desc),'[]') into rows from (
  select c.id,coalesce(u.nombre,'Interesado') as buyer_name,c.purchase_request->>'message' as message,
   coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at) as requested_at,
   case when c.purchase_request->>'outcome'='pending' and (c.purchase_request->>'expires_at')::timestamptz<=statement_timestamp() then 'expired'
    else c.purchase_request->>'outcome' end as outcome
  from public.chats c left join public.usuarios_publicos u on u.id=c.buyer_id
  where c.articulo_id=p_article and c.purchase_request is not null
   and coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at)<=snapshot
  order by requested_at desc,c.id desc limit 20 offset (page-1)*20
 ) r;
 insert into public.staff_audit(actor_id,action,target_id,reason,changes)
 values(auth.uid(),'chat.audit',p_article,reason,jsonb_build_object('kind','purchase_requests','page',page,'snapshot',snapshot,'returned',jsonb_array_length(rows)));
 return jsonb_build_object('rows',rows,'total',total,'page',page,'pageCount',greatest(1,ceil(total/20.0)::integer),'snapshot',snapshot);
end $$;
revoke all on function public.staff_purchase_request_messages(uuid,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.staff_purchase_request_messages(uuid,text,integer,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
