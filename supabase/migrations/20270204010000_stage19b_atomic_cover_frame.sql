begin;
-- Extend only the existing insert. All commercial checks and idempotency remain in place.
do $$
declare d text; a text; b text;
begin
 d:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
 a:='is_featured,catalog_attributes,faq,inventory_added)';
 b:='end) returning * into a;';
 if strpos(d,'is_featured,catalog_attributes,faq,inventory_added,cover_frame)')>0 then return; end if;
 if (length(d)-length(replace(d,a,'')))<>length(a)
    or (length(d)-length(replace(d,b,'')))<>length(b) then
  raise exception 'La operación de publicación cambió. Revisa la integración del encuadre.';
 end if;
 d:=replace(d,a,'is_featured,catalog_attributes,faq,inventory_added,cover_frame)');
 d:=replace(d,b,'end,p_article->''cover_frame'') returning * into a;');
 execute d;
end $$;
notify pgrst,'reload schema';
commit;
