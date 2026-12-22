begin;

-- A buyer who withdrew before acceptance has no conversation to display.
-- Filter before pagination in every supported version of the inbox RPC.
do $$
declare signature regprocedure; definition text;
 anchor text:='where uid in (c.buyer_id,c.seller_id)';
begin
 foreach signature in array array[
  'public.profile_chat_history(integer)'::regprocedure,
  'public.profile_chat_history(integer,boolean)'::regprocedure,
  'public.profile_chat_history(integer,boolean,text)'::regprocedure
 ] loop
  definition:=pg_get_functiondef(signature);
  if strpos(definition,anchor)=0 then raise exception 'Revisar la consulta de conversaciones %',signature;end if;
  execute replace(definition,anchor,anchor||$filter$
   and not (c.buyer_id=uid and c.status='closed' and coalesce(c.purchase_request->>'outcome'='canceled',false))$filter$);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
