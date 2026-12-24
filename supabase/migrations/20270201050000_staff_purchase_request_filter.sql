begin;

do $$
declare definition text:=pg_get_functiondef('public.staff_queue(text,text,integer,jsonb)'::regprocedure);
 anchor text:='and (coalesce(p_filters->>''chat'','''')='''' or';
 filter text:=$filter$and (coalesce(p_filters->>'purchase_requests','')='' or (a.mode='venta' and exists (
  select 1 from public.chats request where request.articulo_id=a.id and request.purchase_request is not null
   and (p_filters->>'purchase_requests'='any'
    or (p_filters->>'purchase_requests'='pending' and request.status='pending' and request.purchase_request->>'outcome'='pending'
        and (request.purchase_request->>'expires_at')::timestamptz>statement_timestamp())
    or (p_filters->>'purchase_requests'='message' and nullif(btrim(request.purchase_request->>'message'),'') is not null))
 )))
 $filter$;
begin
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>2 then
  raise exception 'Revisar los filtros de publicaciones del panel administrativo.';
 end if;
 execute replace(definition,anchor,filter||anchor);
end $$;
notify pgrst,'reload schema';
commit;
