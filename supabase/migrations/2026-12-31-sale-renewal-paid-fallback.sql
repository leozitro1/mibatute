begin;

do $$
declare
 original text := pg_get_functiondef('public.renew_sale_article(uuid,integer,integer,boolean,integer,boolean)'::regprocedure);
 updated text;
begin
 updated := replace(original,
  $old$return jsonb_build_object('code','FREE_SLOT_UNAVAILABLE','quote',quote);$old$,
  $new$cost:=(quote->>'renewal_cost')::integer;$new$);
 if updated=original then
  raise exception 'No se encontró la regla de cupos gratuitos en el RPC de renovación.';
 end if;
 execute updated;
end;
$$;

notify pgrst,'reload schema';
commit;
