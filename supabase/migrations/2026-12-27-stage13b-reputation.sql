begin;

create table public.reputation_rules (
 effective_at timestamptz primary key default clock_timestamp(),
 advanced boolean not null default false,
 days integer not null default 15 check(days between 1 and 90),
 bilateral boolean not null default true,
 badges boolean not null default true,
 badge_min_count integer not null default 5 check(badge_min_count between 5 and 100),
 badge_min_score numeric not null default 4.8 check(badge_min_score between 1 and 5),
 badge_max integer not null default 2 check(badge_max between 1 and 2)
);
insert into public.reputation_rules(effective_at) values('-infinity');
alter table public.reputation_rules enable row level security;
revoke all on public.reputation_rules from public,anon,authenticated;

alter table public.reputacion
 add column communication smallint,
 add column punctuality smallint,
 add column transparency smallint,
 add column fulfillment smallint,
 add column kindness smallint,
 add column reviewed_role text check(reviewed_role in ('seller','buyer','donor','beneficiary')),
 add column evaluation_deadline timestamptz,
 add column published_at timestamptz,
 add column invalidated_at timestamptz,
 add column operation_compatible boolean not null default true,
 add column overall numeric generated always as
  (case when communication is null then estrellas::numeric
   else (communication+punctuality+transparency+fulfillment+kindness)::numeric/5 end) stored,
 add constraint reputation_all_categories check (
  num_nonnulls(communication,punctuality,transparency,fulfillment,kindness)=0 or (
   num_nonnulls(communication,punctuality,transparency,fulfillment,kindness)=5
   and communication between 1 and 5 and punctuality between 1 and 5 and transparency between 1 and 5
   and fulfillment between 1 and 5 and kindness between 1 and 5
   and evaluation_deadline is not null and reviewed_role is not null));
create index if not exists reputation_article_review_idx on public.reputacion(articulo_id,created_at desc);
create index if not exists reputation_fulfilled_article_idx on public.sale_reservations(articulo_id, fulfilled_at desc)
 where fulfilled_at is not null;

-- Exclude explicitly linked historical records whose sale is demonstrably incompatible.
update public.reputacion r set operation_compatible=false
where r.sale_reservation_id is not null and not exists (
 select 1 from public.sale_reservations s where s.id=r.sale_reservation_id and s.articulo_id=r.articulo_id
  and s.fulfilled_at is not null and s.canceled_by is null and s.cancel_reason is null
  and ((r.reviewed_id=s.seller_id and r.reviewer_id=s.buyer_id) or
       (r.reviewed_id=s.buyer_id and r.reviewer_id=s.seller_id)));

-- Historical entries keep their date, stars and publication state. Infer only corroborated roles.
update public.reputacion r set reviewed_role=case
 when r.reviewed_id=s.seller_id and r.reviewer_id=s.buyer_id then 'seller'
 when r.reviewed_id=s.buyer_id and r.reviewer_id=s.seller_id then 'buyer' end
from public.sale_reservations s where s.id=r.sale_reservation_id and s.articulo_id=r.articulo_id and r.operation_compatible;
update public.reputacion r set reviewed_role=case
 when a.mode='venta' then case when r.reviewed_id=a.owner_id then 'seller' else 'buyer' end
 else case when r.reviewed_id=a.owner_id then 'donor' else 'beneficiary' end end
from public.articulos a where a.id=r.articulo_id and r.sale_reservation_id is null
 and a.mode in ('venta','donacion') and a.status in ('entregado','delivered')
 and ((r.reviewed_id=a.owner_id and r.reviewer_id=case when a.mode='venta' then a.buyer_id else coalesce(a.ganador_id,a.winner_id,a.recipient_id) end)
 or (r.reviewer_id=a.owner_id and r.reviewed_id=case when a.mode='venta' then a.buyer_id else coalesce(a.ganador_id,a.winner_id,a.recipient_id) end));

create function public.reputation_operation(p_article uuid,p_reservation uuid,p_actor uuid)
returns table(reservation uuid,reviewed uuid,role_name text,completed timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare item public.articulos%rowtype; sale public.sale_reservations%rowtype; receiver uuid;
begin
 if p_actor is null then return; end if;
 select * into item from public.articulos where id=p_article;
 if not found then return; end if;
 if p_reservation is not null then
  if item.mode<>'venta' then return; end if;
  select * into sale from public.sale_reservations where id=p_reservation and articulo_id=p_article
   and fulfilled_at is not null and canceled_by is null and cancel_reason is null and p_actor in (buyer_id,seller_id);
  if not found then return; end if;
  return query select sale.id,case when p_actor=sale.buyer_id then sale.seller_id else sale.buyer_id end,
   case when p_actor=sale.buyer_id then 'seller' else 'buyer' end,sale.fulfilled_at;
  return;
 end if;
 if item.status not in ('entregado','delivered') or item.mode not in ('venta','donacion') then return; end if;
 receiver:=case when item.mode='venta' then item.buyer_id else coalesce(item.ganador_id,item.winner_id,item.recipient_id) end;
 if receiver is null or item.owner_id is null or receiver=item.owner_id or p_actor not in (receiver,item.owner_id) then return; end if;
 if item.mode='venta' then
  select * into sale from public.sale_reservations where articulo_id=p_article and buyer_id=receiver and seller_id=item.owner_id
   and fulfilled_at is not null and canceled_by is null and cancel_reason is null order by fulfilled_at desc,id limit 1;
  if found then
   return query select sale.id,case when p_actor=item.owner_id then receiver else item.owner_id end,
    case when p_actor=item.owner_id then 'buyer' else 'seller' end,sale.fulfilled_at;
   return;
  end if;
  if exists(select 1 from public.sale_reservations where articulo_id=p_article and buyer_id=receiver and seller_id=item.owner_id) then return; end if;
 end if;
 return query select null::uuid,case when p_actor=item.owner_id then receiver else item.owner_id end,
  case when item.mode='venta' then case when p_actor=item.owner_id then 'buyer' else 'seller' end
       else case when p_actor=item.owner_id then 'beneficiary' else 'donor' end end,item.delivered_at;
end;
$$;

create function public.reputation_rules_at(p_completed timestamptz)
returns public.reputation_rules language sql stable security definer set search_path='' as $$
 select r from public.reputation_rules r where effective_at<=coalesce(p_completed,'-infinity')
 order by effective_at desc limit 1
$$;

create function public.reputation_prior(p_article uuid,p_reservation uuid,p_actor uuid,p_subject uuid)
returns public.reputacion language sql stable security definer set search_path='' as $$
 select r from public.reputacion r where reviewer_id=p_actor and articulo_id=p_article
 and (sale_reservation_id is not distinct from p_reservation or
  (p_reservation is not null and sale_reservation_id is null and reviewed_id=p_subject))
 order by (sale_reservation_id is not distinct from p_reservation) desc limit 1
$$;

create or replace function public.guard_stage4_rating() returns trigger
language plpgsql security definer set search_path='' as $$
declare op record; policy public.reputation_rules; prior public.reputacion; at_time timestamptz;
begin
 -- Only the moderate RPC can update the moderation column. Client UPDATE grants are absent.
 if tg_op='UPDATE' then return new; end if;
 if auth.uid() is null then
  if new.communication is not null then raise exception 'Usa el flujo autorizado de calificación.' using errcode='42501'; end if;
  return new;
 end if;
 if new.reviewer_id is distinct from auth.uid() then raise exception 'Autor no autorizado.' using errcode='42501'; end if;
 select * into op from public.reputation_operation(new.articulo_id,new.sale_reservation_id,new.reviewer_id);
 if not found or op.reviewed is distinct from new.reviewed_id or op.reviewed=new.reviewer_id then
  raise exception 'Solo puedes calificar a tu contraparte de una operación completada.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(coalesce(op.reservation,new.articulo_id)::text,132027));
 prior:=public.reputation_prior(new.articulo_id,op.reservation,new.reviewer_id,new.reviewed_id);
 if prior.id is not null then raise exception 'La calificación ya fue registrada.' using errcode='23505'; end if;
 at_time:=clock_timestamp();
 policy:=public.reputation_rules_at(op.completed);
 new.created_at:=at_time;
 new.comentario:='';
 new.sale_reservation_id:=op.reservation;
 new.reviewed_role:=op.role_name;
 new.invalidated_at:=null;
 if policy.advanced then
  new.evaluation_deadline:=op.completed+make_interval(hours=>24*policy.days);
  if at_time>=new.evaluation_deadline then raise exception 'El plazo de evaluación terminó.'; end if;
  if num_nonnulls(new.communication,new.punctuality,new.transparency,new.fulfillment,new.kindness)<>5 then
   raise exception 'Completa las cinco categorías en el formulario de calificación.';
  end if;
  new.estrellas:=round((new.communication+new.punctuality+new.transparency+new.fulfillment+new.kindness)::numeric/5);
  new.published_at:=case when not policy.bilateral then at_time end;
 else
  if new.communication is not null or new.estrellas not between 1 and 5 then
   raise exception 'La operación utiliza la calificación general de 1 a 5.';
  end if;
  new.evaluation_deadline:=null;
  new.published_at:=null;
 end if;
 return new;
end;
$$;

drop policy if exists "Reputacion visible" on public.reputacion;
drop policy if exists "Crear reputacion propia" on public.reputacion;
create policy reputation_author_read on public.reputacion for select to authenticated using (reviewer_id=auth.uid());
create policy reputation_author_legacy_insert on public.reputacion for insert to authenticated with check (reviewer_id=auth.uid() and communication is null);
revoke all on public.reputacion from public,anon,authenticated;
grant select on public.reputacion to authenticated;
grant insert(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas,comentario) on public.reputacion to authenticated;

do $$ begin
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='reputacion') then
  execute 'alter publication supabase_realtime drop table public.reputacion';
 end if;
end $$;
drop trigger if exists notify_rating on public.reputacion;

create view public.reputation_visible_ratings as
 select id,reviewed_id,reviewed_role,overall,communication,punctuality,transparency,fulfillment,kindness
 from public.reputacion where invalidated_at is null and reviewer_id is not null and reviewer_id<>reviewed_id
  and articulo_id is not null and operation_compatible and overall between 1 and 5
  and (communication is null or published_at<=statement_timestamp() or evaluation_deadline<=statement_timestamp());
revoke all on public.reputation_visible_ratings from public,anon,authenticated;
create or replace view public.reputacion_promedio as
 select reviewed_id as usuario_id,round(avg(overall),1)::numeric(4,2) as promedio,count(*)::integer as total
 from public.reputation_visible_ratings group by reviewed_id;
grant select on public.reputacion_promedio to anon,authenticated;

create function public.reputation_detail(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with settings as (select * from public.reputation_rules order by effective_at desc limit 1),
 ratings as (
  select overall,communication,punctuality,transparency,fulfillment,kindness,
   case when reviewed_role in ('seller','donor') then 'seller'
        when reviewed_role in ('buyer','beneficiary') then 'buyer' end as public_role
  from public.reputation_visible_ratings where reviewed_id=p_user
 ), groups as (
  select case when grouping(public_role)=1 then 'general' else public_role end as role,
   count(*)::integer as total,avg(overall) as score,count(communication)::integer as multidimensional,
   avg(communication) communication,avg(punctuality) punctuality,avg(transparency) transparency,
   avg(fulfillment) fulfillment,avg(kindness) kindness
  from ratings
  group by grouping sets ((),(public_role))
 ), sections as (
  select g.role,jsonb_build_object('score',g.score,'total',g.total,'multidimensional',g.multidimensional,
   'categories',v.categories,'best',v.best,'badges',v.badges) detail
  from groups g cross join settings s cross join lateral (
   with categories as (
    select * from (values ('communication',g.communication,1),('punctuality',g.punctuality,2),
     ('transparency',g.transparency,3),('fulfillment',g.fulfillment,4),('kindness',g.kindness,5)) c(id,score,ordinal)
    where score is not null
   )
   select coalesce((select jsonb_object_agg(id,score) from categories),'{}') categories,
    coalesce((select jsonb_agg(id order by ordinal) from categories where score=(select max(score) from categories)),'[]') best,
    coalesce((select jsonb_agg(id order by score desc,ordinal) from (
     select id,score,ordinal from categories where s.badges and g.multidimensional>=s.badge_min_count
      and score>=s.badge_min_score order by score desc,ordinal limit s.badge_max) ranked),'[]') badges
  ) v where g.role is not null
 ) select jsonb_object_agg(role,detail) from sections
$$;

create function public.reputation_rating_context(p_article uuid,p_reservation uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare op record; cfg public.reputation_rules; prior public.reputacion; due timestamptz; profile_name text;
begin
 select * into op from public.reputation_operation(p_article,p_reservation,auth.uid());
 if not found then return jsonb_build_object('eligible',false); end if;
 cfg:=public.reputation_rules_at(op.completed);
 prior:=public.reputation_prior(p_article,op.reservation,auth.uid(),op.reviewed);
 if cfg.advanced then due:=op.completed+make_interval(hours=>24*cfg.days); end if;
 select nombre into profile_name from public.usuarios_publicos where id=op.reviewed;
 return jsonb_build_object('eligible',prior.id is null and (due is null or statement_timestamp()<due),
  'advanced',cfg.advanced,'bilateral',cfg.advanced and cfg.bilateral,'deadline',due,'serverNow',statement_timestamp(),
  'role',op.role_name,'name',profile_name,'reservation',op.reservation,
  'submitted',prior.id is not null,'score',prior.overall,
  'scores',case when prior.communication is not null then jsonb_build_array(prior.communication,prior.punctuality,prior.transparency,prior.fulfillment,prior.kindness) end);
end;
$$;

create function public.submit_reputation(p_article uuid,p_reservation uuid,p_scores jsonb,p_stars integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op record; cfg public.reputation_rules; prior public.reputacion; added public.reputacion; other_id uuid;
begin
 select * into op from public.reputation_operation(p_article,p_reservation,auth.uid());
 if not found or op.reviewed=auth.uid() then raise exception 'Operación no elegible.' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(coalesce(op.reservation,p_article)::text,132027));
 prior:=public.reputation_prior(p_article,op.reservation,auth.uid(),op.reviewed);
 if prior.id is not null then return jsonb_build_object('submitted',true,'hidden',prior.published_at is null and prior.evaluation_deadline>clock_timestamp()); end if;
 cfg:=public.reputation_rules_at(op.completed);
 if cfg.advanced then
  if p_stars is not null or jsonb_typeof(p_scores) is distinct from 'array' then raise exception 'Selecciona las cinco categorías.'; end if;
  if jsonb_array_length(p_scores)<>5 or exists(select 1 from jsonb_array_elements(p_scores) x
    where jsonb_typeof(x)<>'number' or x::text!~'^[1-5]$') then raise exception 'Usa estrellas enteras entre 1 y 5.'; end if;
 else
  if p_scores is not null or p_stars is null or p_stars not between 1 and 5 then raise exception 'Selecciona de 1 a 5 estrellas.'; end if;
 end if;
 insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas,
  communication,punctuality,transparency,fulfillment,kindness)
 values(auth.uid(),op.reviewed,p_article,op.reservation,coalesce(p_stars,1),
  (p_scores->>0)::smallint,(p_scores->>1)::smallint,(p_scores->>2)::smallint,(p_scores->>3)::smallint,(p_scores->>4)::smallint)
 returning * into added;
 if cfg.advanced and cfg.bilateral then
  select id into other_id from public.reputacion
   where reviewer_id=op.reviewed and reviewed_id=auth.uid() and articulo_id=p_article
    and sale_reservation_id is not distinct from op.reservation and communication is not null
    and evaluation_deadline=added.evaluation_deadline and created_at<evaluation_deadline and invalidated_at is null;
  if other_id is not null then
   update public.reputacion set published_at=added.created_at where id in (other_id,added.id);
   perform public.append_activity_notification(added.reviewer_id,'rating-public-'||md5(other_id::text),'rating_public','Recibiste una calificación');
   perform public.append_activity_notification(added.reviewed_id,'rating-public-'||md5(added.id::text),'rating_public','Recibiste una calificación');
  end if;
 elsif cfg.advanced then
  perform public.append_activity_notification(added.reviewed_id,'rating-public-'||md5(added.id::text),
    'rating_public','Recibiste una calificación');
 end if;
 return jsonb_build_object('submitted',true,'hidden',cfg.advanced and cfg.bilateral and other_id is null);
end;
$$;

-- Keep hidden rows out of older moderation summaries. Only the dedicated review RPC sees them.
create or replace function public.staff_record_rating() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.reviewed_id is null or new.communication is not null then return new; end if;
 insert into public.staff_rating_history(rating_id,reviewed_id,article_id,stars,created_at)
 values(new.id,new.reviewed_id,new.articulo_id,new.estrellas,new.created_at)
 on conflict(rating_id) do update set stars=excluded.stars;
 return new;
end;
$$;

do $$
declare d text;
begin
 d:=pg_get_functiondef('public.staff_user_stats(uuid)'::regprocedure);
 d:=replace(d,'select round(avg(stars),2) from public.staff_rating_history where reviewed_id=p_id',
              'select promedio from public.reputacion_promedio where usuario_id=p_id');
 d:=replace(d,'select count(*) from public.staff_rating_history where reviewed_id=p_id',
              'select coalesce((select total from public.reputacion_promedio where usuario_id=p_id),0)');
 if position('staff_rating_history' in d)>0 then raise exception 'Revisar resumen anterior de personal'; end if;
 execute d;
 d:=pg_get_functiondef('public.staff_article_preview(uuid)'::regprocedure);
 d:=replace(d,'select jsonb_build_object(''promedio'',coalesce(round(avg(r.estrellas),1),0),''total'',count(*)) from public.reputacion r where r.reviewed_id=a.owner_id',
              'select jsonb_build_object(''promedio'',v.promedio,''total'',v.total) from public.reputacion_promedio v where v.usuario_id=a.owner_id');
 if position('avg(r.estrellas)' in d)>0 then raise exception 'Revisar vista previa de personal'; end if;
 execute d;
end;
$$;

create function public.staff_reputation_settings(p_settings jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous public.reputation_rules; saved public.reputation_rules;
begin
 perform public.staff_require('team');
 if p_settings is not null then
  perform public.staff_require_recent_mfa();
  perform pg_advisory_xact_lock(132028);
 end if;
 select * into strict previous from public.reputation_rules order by effective_at desc limit 1;
 if p_settings is null then return to_jsonb(previous); end if;
 if exists(select 1 from jsonb_each(p_settings) j where
  (j.key in ('advanced','bilateral','badges') and jsonb_typeof(j.value)<>'boolean')
  or (j.key in ('days','badge_min_count','badge_max') and j.value::text!~'^[0-9]{1,3}$')
  or (j.key='badge_min_score' and jsonb_typeof(j.value)<>'number'))
 then raise exception 'Configuración de reputación no válida.'; end if;
 insert into public.reputation_rules(advanced,days,bilateral,badges,badge_min_count,badge_min_score,badge_max)
 values((p_settings->>'advanced')::boolean,(p_settings->>'days')::integer,(p_settings->>'bilateral')::boolean,
  (p_settings->>'badges')::boolean,(p_settings->>'badge_min_count')::integer,(p_settings->>'badge_min_score')::numeric,
  (p_settings->>'badge_max')::integer) returning * into saved;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.reputation','Configuración de reputación',jsonb_build_object('previous',to_jsonb(previous),'current',to_jsonb(saved)));
 return to_jsonb(saved);
end;
$$;

create function public.staff_reputation_review(p_article uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform public.staff_require('moderation');
 perform public.staff_require_recent_mfa();
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]') from (
  select r.id,r.sale_reservation_id,r.reviewed_role,r.overall,r.created_at,r.evaluation_deadline,r.invalidated_at,
   jsonb_build_array(r.communication,r.punctuality,r.transparency,r.fulfillment,r.kindness) as categories,
   (select coalesce(jsonb_agg(jsonb_build_object('action',a.action,'reason',a.reason,'actor',a.actor_id,'at',a.created_at)
     order by a.created_at desc),'[]') from public.staff_audit a
     where a.action in ('reputation.invalidate','reputation.restore') and a.target_id=r.id) history
   from public.reputacion r where articulo_id=p_article order by created_at desc,id limit 100
 ) q);
end;
$$;

create function public.staff_reputation_moderate(p_rating uuid,p_invalidate boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare affected public.reputacion; partner uuid; visible_at timestamptz;
begin
 perform public.staff_require('moderation');
 perform public.staff_require_recent_mfa();
 if p_invalidate is null or length(coalesce(btrim(p_reason),'')) not between 10 and 500 then
  raise exception 'Indica un motivo de 10 a 500 caracteres.';
 end if;
 select * into affected from public.reputacion where id=p_rating;
 if not found then raise exception 'Calificación no encontrada.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(coalesce(affected.sale_reservation_id,affected.articulo_id,p_rating)::text,132027));
 select * into affected from public.reputacion where id=p_rating for update;
 if not found then raise exception 'Calificación no encontrada.'; end if;
 if (affected.invalidated_at is not null)=p_invalidate then return; end if;
 update public.reputacion set invalidated_at=case when p_invalidate then clock_timestamp() end where id=p_rating;
 if not p_invalidate and affected.communication is not null and affected.published_at is null
   and affected.evaluation_deadline>clock_timestamp() then
  select id into partner from public.reputacion
   where reviewer_id=affected.reviewed_id and reviewed_id=affected.reviewer_id and articulo_id=affected.articulo_id
    and sale_reservation_id is not distinct from affected.sale_reservation_id
    and evaluation_deadline=affected.evaluation_deadline and invalidated_at is null;
  if partner is not null then
   visible_at:=clock_timestamp();
   update public.reputacion set published_at=visible_at where id in (p_rating,partner);
   perform public.append_activity_notification(affected.reviewer_id,'rating-public-'||md5(partner::text),'rating_public','Recibiste una calificación');
   perform public.append_activity_notification(affected.reviewed_id,'rating-public-'||md5(p_rating::text),'rating_public','Recibiste una calificación');
  end if;
 end if;
 insert into public.staff_audit(actor_id,action,target_id,reason,changes)
 values(auth.uid(),case when p_invalidate then 'reputation.invalidate' else 'reputation.restore' end,p_rating,
  btrim(p_reason),jsonb_build_object('article',affected.articulo_id,'reservation',affected.sale_reservation_id));
end;
$$;

revoke all on function public.reputation_operation(uuid,uuid,uuid),public.reputation_rules_at(timestamptz),
 public.reputation_prior(uuid,uuid,uuid,uuid),public.reputation_detail(uuid),public.reputation_rating_context(uuid,uuid),
 public.submit_reputation(uuid,uuid,jsonb,integer),public.staff_reputation_settings(jsonb),
 public.staff_reputation_review(uuid),public.staff_reputation_moderate(uuid,boolean,text)
 from public,anon,authenticated;
grant execute on function public.reputation_detail(uuid) to anon,authenticated;
grant execute on function public.reputation_rating_context(uuid,uuid),public.submit_reputation(uuid,uuid,jsonb,integer),
 public.staff_reputation_settings(jsonb),public.staff_reputation_review(uuid),public.staff_reputation_moderate(uuid,boolean,text) to authenticated;

notify pgrst,'reload schema';
commit;
