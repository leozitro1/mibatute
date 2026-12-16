begin;

alter policy profile_publication_archive_owner on public.profile_publication_archives
with check (owner_id=auth.uid() and exists (
  select 1 from public.articulos a where a.id=article_id
    and auth.uid() in (a.owner_id,a.usuario_id)
    and (not profile_publication_archives.archived
      or lower(btrim(coalesce(a.estado,''))) in ('entregado','delivered','vendido','sold','finalizado','finalizada','completed')
      or lower(btrim(coalesce(a.status,''))) in ('entregado','delivered','vendido','sold','finalizado','finalizada','completed')
      or lower(btrim(coalesce(nullif(a.estado,''),a.status,''))) in ('vencido','vencida','expired')
      or (lower(btrim(coalesce(nullif(a.estado,''),a.status,''))) not in ('reservado','reserved','entregado','delivered')
        and coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')<=statement_timestamp())
      or (a.mode='venta' and a.inventory_available=0 and a.inventory_reserved=0 and a.inventory_sold>0))
));

commit;
