begin;
-- Expand the existing chat page projection with the count from the same summary.
do $$
declare d text; updated text;
begin
 d:=pg_get_functiondef('public.profile_chat_history(integer,boolean,text)'::regprocedure);
 updated:=replace(d,
  '(select promedio from public.reputacion_promedio where usuario_id=c.buyer_id) as buyer_rating',
  'rep.promedio as buyer_rating,rep.total as buyer_rating_count');
 if updated=d then raise exception 'Falta la proyección anterior de reputación del comprador'; end if;
 updated:=replace(updated,'left join public.usuarios_publicos u',
  'left join lateral (select promedio,total from public.reputacion_promedio where usuario_id=c.buyer_id) rep on true
   left join public.usuarios_publicos u');
 if position('rep on true' in updated)=0 then raise exception 'No se pudo integrar el resumen de reputación'; end if;
 execute updated;
end $$;
notify pgrst,'reload schema';
commit;
