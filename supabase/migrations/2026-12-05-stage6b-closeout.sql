begin;

alter table public.wompi_reconciliation_issues
 add column resolved_at timestamptz,
 add column resolved_by uuid references auth.users(id) on delete set null,
 add column resolution text;
create unique index wompi_reversal_debit_once on public.cupos_historial(referencia_id)
where concepto='reversion_recarga_wompi';

create function public.staff_reconcile_wompi_reversal(p_issue uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare issue public.wompi_reconciliation_issues%rowtype; purchase public.wompi_topups%rowtype;
 award public.cupos_historial%rowtype; balance integer;
begin
 perform public.staff_require('team');
 select * into issue from public.wompi_reconciliation_issues where id=p_issue and reason='reversal_review';
 if not found then raise exception 'Incidencia no disponible.';end if;
 select * into purchase from public.wompi_topups where reference=issue.reference and transaction_id=issue.transaction_id
  and environment='test' and state='reversed';
 if not found then raise exception 'Falta una reversión verificada.';end if;
 perform pg_advisory_xact_lock(hashtextextended(purchase.usuario_id::text,1313));
 select * into issue from public.wompi_reconciliation_issues where id=p_issue for update;
 if issue.resolved_at is not null then return jsonb_build_object('resolution',issue.resolution);end if;
 select saldo into balance from public.cupos where usuario_id=purchase.usuario_id for update;
 select * into award from public.cupos_historial where usuario_id=purchase.usuario_id and referencia_id=purchase.id
  and concepto='recarga_wompi' and cantidad=purchase.credits;
 if not found or balance is null or balance<purchase.credits or exists(
  select 1 from public.cupos_historial where usuario_id=purchase.usuario_id
  and cantidad<0 and created_at>=award.created_at) then
  return jsonb_build_object('resolution','pending_review','credits',purchase.credits);
 end if;
 update public.cupos set saldo=saldo-purchase.credits,updated_at=now() where usuario_id=purchase.usuario_id;
 insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
 values(purchase.usuario_id,-purchase.credits,'reversion_recarga_wompi',purchase.id);
 update public.wompi_reconciliation_issues set resolved_at=now(),resolved_by=auth.uid(),resolution='credits_removed' where id=p_issue;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'payments.sandbox_reversal','Reversión verificada en Wompi',
  jsonb_build_object('reference',purchase.reference,'credits',purchase.credits,'issue',p_issue));
 return jsonb_build_object('resolution','credits_removed','credits',purchase.credits);
end;
$$;
revoke all on function public.staff_reconcile_wompi_reversal(uuid) from public,anon,authenticated;
grant execute on function public.staff_reconcile_wompi_reversal(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
