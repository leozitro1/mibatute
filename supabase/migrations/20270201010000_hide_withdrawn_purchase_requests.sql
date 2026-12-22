begin;

-- A withdrawn request is retained for the buyer's archive, but is not a seller operation.
alter table public.closed_purchase_summaries add column if not exists withdrawn_by_buyer boolean not null default false;
update public.closed_purchase_summaries s set withdrawn_by_buyer=true
where not s.represented_by_reservation and exists (
 select 1 from public.activity_notifications n where n.id='purchase-'||s.operation_id||'-canceled'
 and n.recipient_id=s.seller_id and n.chat_id=s.chat_id
);

do $$
declare d text:=pg_get_functiondef('public.capture_closed_purchase_summary()'::regprocedure);
 anchor text:='exists(select 1 from public.sale_reservations r where r.chat_id=old.id)';
begin
 if strpos(d,anchor)=0 then raise exception 'Revisar el historial de solicitudes.';end if;
 execute replace(d,anchor,anchor||',coalesce(old.purchase_request->>''outcome''=''canceled'',false)');
end $$;

do $$
declare d text:=pg_get_functiondef('public.my_closed_purchase_summaries()'::regprocedure);
 anchor text:='''_closedPurchaseAt'',s.closed_at,''_closedPurchaseChat'',s.chat_id';
begin
 if strpos(d,anchor)=0 then raise exception 'Revisar la proyección del historial de compras.';end if;
 execute replace(d,anchor,anchor||',''_withdrawnByBuyer'',s.withdrawn_by_buyer');
end $$;

do $$
declare signature regprocedure; d text;
 chat_anchor text:='where (c.status=''pending'' or c.purchase_request->>''outcome'' in';
 summary_anchor text:='where s.seller_id=auth.uid() and not s.represented_by_reservation';
begin
 foreach signature in array array[
  'public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure,
  'public.profile_seller_sales(boolean,text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure,
  'public.profile_sale_can_archive(uuid)'::regprocedure
 ] loop
  d:=pg_get_functiondef(signature);
  if strpos(d,chat_anchor)=0 or strpos(d,summary_anchor)=0 then raise exception 'Revisar la proyección de ventas %',signature;end if;
  d:=replace(d,chat_anchor,'where c.purchase_request->>''outcome'' is distinct from ''canceled'' and (c.status=''pending'' or c.purchase_request->>''outcome'' in');
  d:=replace(d,summary_anchor,summary_anchor||' and not s.withdrawn_by_buyer');
  execute d;
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
