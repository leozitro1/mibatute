begin;

create table public.sale_inventory_settings (
 singleton boolean primary key default true check(singleton),
 units_limit integer not null check(units_limit between 1 and 100)
);
insert into public.sale_inventory_settings values(true,5);
create table public.sale_inventory_cycles (
 article_id uuid not null, cycle integer not null, unit_limit integer not null,
 started_at timestamptz not null default now(), ended_at timestamptz,
 credit_cost integer not null default 0 check(credit_cost in (0,1)),
 primary key(article_id,cycle)
);
create table public.sale_inventory_movements (
 id uuid primary key default gen_random_uuid(), article_id uuid not null, cycle integer not null,
 actor_id uuid, kind text not null, quantity integer not null check(quantity>0),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(article_id,cycle) references public.sale_inventory_cycles(article_id,cycle)
);
create index sale_inventory_movement_article on public.sale_inventory_movements(article_id,created_at desc);
alter table public.sale_inventory_settings enable row level security;
alter table public.sale_inventory_cycles enable row level security;
alter table public.sale_inventory_movements enable row level security;
revoke all on public.sale_inventory_settings,public.sale_inventory_cycles,public.sale_inventory_movements from public,anon,authenticated;

alter table public.articulos
 add column inventory_cycle integer,
 add column inventory_limit integer,
 add column inventory_added integer,
 add column inventory_available integer,
 add column inventory_reserved integer,
 add column inventory_sold integer,
 add column inventory_withdrawn integer,
 add constraint sale_inventory_balance check(inventory_cycle is null or
   (num_nonnulls(inventory_limit,inventory_added,inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn)=6
   and inventory_cycle>0 and inventory_added between 1 and inventory_limit
   and least(inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn)>=0
   and inventory_added=inventory_available+inventory_reserved+inventory_sold+inventory_withdrawn));

update public.articulos set inventory_cycle=1,inventory_limit=5,inventory_added=1,
 inventory_available=case when coalesce(estado,status,'') not in ('reservado','reserved','entregado','delivered','vendido','sold') then 1 else 0 end,
 inventory_reserved=case when coalesce(estado,status,'') in ('reservado','reserved') then 1 else 0 end,
 inventory_sold=case when coalesce(estado,status,'') in ('entregado','delivered','vendido','sold') then 1 else 0 end,
 inventory_withdrawn=0 where mode='venta';
insert into public.sale_inventory_cycles(article_id,cycle,unit_limit,started_at)
 select id,inventory_cycle,inventory_limit,coalesce(created_at,now()) from public.articulos where inventory_cycle is not null;
insert into public.sale_inventory_movements(article_id,cycle,kind,quantity)
 select id,1,'legacy',1 from public.articulos where inventory_cycle is not null;

create function public.guard_sale_inventory_columns() returns trigger language plpgsql set search_path='' as $$
declare db_owner name;
begin
 if tg_op='UPDATE' then
  if (new.inventory_cycle,new.inventory_limit,new.inventory_added,new.inventory_available,new.inventory_reserved,new.inventory_sold,new.inventory_withdrawn)
     is distinct from (old.inventory_cycle,old.inventory_limit,old.inventory_added,old.inventory_available,old.inventory_reserved,old.inventory_sold,old.inventory_withdrawn) then
   select pg_get_userbyid(proowner) into db_owner from pg_proc where oid='public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure;
   if current_user<>db_owner then raise exception 'Usa la gestión de inventario.' using errcode='42501'; end if;
  end if;
  if old.mode='venta' and new.mode is distinct from old.mode then
   raise exception 'El tipo de una publicación de venta no puede cambiar.' using errcode='42501';
  end if;
  if old.mode<>'venta' and new.mode='venta' then
   raise exception 'Publica una venta nueva para asignar su inventario.' using errcode='42501';
  end if;
  return new;
 end if;
 if new.mode='venta' then
  select units_limit into new.inventory_limit from public.sale_inventory_settings;
  new.inventory_added:=coalesce(new.inventory_added,1);
  if new.inventory_added not between 1 and new.inventory_limit then
   raise exception 'Selecciona una cantidad entera entre 1 y %.',new.inventory_limit;
  end if;
  new.inventory_cycle:=1; new.inventory_available:=new.inventory_added;
  new.inventory_reserved:=0;new.inventory_sold:=0;new.inventory_withdrawn:=0;
 else
  new.inventory_cycle:=null;new.inventory_limit:=null;new.inventory_added:=null;
  new.inventory_available:=null;new.inventory_reserved:=null;new.inventory_sold:=null;new.inventory_withdrawn:=null;
 end if;
 return new;
end;
$$;

create function public.start_sale_inventory_cycle() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.mode='venta' then
  insert into public.sale_inventory_cycles(article_id,cycle,unit_limit) values(new.id,1,new.inventory_limit);
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(new.id,1,auth.uid(),'initial',new.inventory_added);
 end if;
 return new;
end;
$$;

create function public.sale_inventory_manage(p_article uuid,p_action text,p_quantity integer,p_use_credit boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; q integer:=p_quantity; cap integer; cost integer:=0; quote jsonb;
begin
 if uid is null or public.account_publications_paused(uid) then raise exception 'Cuenta no habilitada.' using errcode='42501'; end if;
 if q is null or q<1 then raise exception 'Indica una cantidad entera positiva.';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into a from public.articulos where id=p_article and owner_id=uid and mode='venta' for update;
 if not found then raise exception 'Publicación ajena o inexistente.' using errcode='42501'; end if;
 if exists(select 1 from public.sale_dispute_holds where articulo_id=a.id) then raise exception 'La publicación está en revisión.';end if;
 case p_action
 when 'add' then
  if q>a.inventory_limit-a.inventory_added then raise exception 'Has utilizado el límite acumulado de este ciclo.';end if;
  update public.articulos set inventory_added=inventory_added+q,inventory_available=inventory_available+q where id=a.id returning * into a;
 when 'withdraw','external_sale' then
  if q>a.inventory_available then raise exception 'La cantidad supera las unidades disponibles.';end if;
  update public.articulos set inventory_available=inventory_available-q,
   inventory_withdrawn=inventory_withdrawn+case when p_action='withdraw' then q else 0 end,
   inventory_sold=inventory_sold+case when p_action='external_sale' then q else 0 end where id=a.id returning * into a;
 when 'renew' then
  if a.inventory_available<>0 or a.inventory_reserved<>0 or a.inventory_added<a.inventory_limit then
   raise exception 'Solo se renueva un ciclo agotado sin capacidad ni reservas pendientes.';
  end if;
  if coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now() then
   raise exception 'Primero renueva la vigencia de la publicación.';
  end if;
  select units_limit into cap from public.sale_inventory_settings;
  if q>cap then raise exception 'El nuevo ciclo admite hasta % unidades.',cap;end if;
  quote:=public.sale_publication_status();
  if coalesce((quote->>'requiresCredit')::boolean,false) then
   if not coalesce(p_use_credit,false) then return jsonb_build_object('code','PUBLICATION_CREDIT_REQUIRED','quote',quote);end if;
   update public.cupos set saldo=saldo-1,updated_at=now() where usuario_id=uid and saldo>0;
   if not found then return jsonb_build_object('code','INSUFFICIENT_CREDITS','quote',quote);end if;
   cost:=1;
  end if;
  update public.sale_inventory_cycles set ended_at=now() where article_id=a.id and cycle=a.inventory_cycle;
  insert into public.sale_inventory_cycles(article_id,cycle,unit_limit,credit_cost) values(a.id,a.inventory_cycle+1,cap,cost);
  if cost=1 then
   insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id) values(uid,-1,'publicacion_venta',a.id);
  end if;
  update public.articulos set inventory_cycle=inventory_cycle+1,inventory_limit=cap,inventory_added=q,
   inventory_available=q,inventory_reserved=0,inventory_sold=0,inventory_withdrawn=0 where id=a.id returning * into a;
 else raise exception 'Movimiento de inventario inválido.';
 end case;
 insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
 values(a.id,a.inventory_cycle,uid,p_action,q);
 return jsonb_build_object('article',to_jsonb(a));
end;
$$;

create trigger zz_inventory_columns before insert or update on public.articulos for each row execute function public.guard_sale_inventory_columns();
create trigger zz_inventory_initial after insert on public.articulos for each row execute function public.start_sale_inventory_cycle();
-- The insert guard reads only the public commercial limit.
create function public.sale_inventory_limit() returns integer language sql stable security definer set search_path='' as $$
 select units_limit from public.sale_inventory_settings;
$$;
do $$
declare definition text:=pg_get_functiondef('public.guard_sale_inventory_columns()'::regprocedure);
begin
 execute replace(definition,'select units_limit into new.inventory_limit from public.sale_inventory_settings;',
  'new.inventory_limit:=public.sale_inventory_limit();');
end;
$$;

create function public.sale_inventory_history(p_article uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.articulos where id=p_article and owner_id=auth.uid()) then
  perform public.staff_require('team');
 end if;
 return jsonb_build_object('cycles',(select coalesce(jsonb_agg(to_jsonb(c) order by c.cycle desc),'[]') from public.sale_inventory_cycles c where c.article_id=p_article),
 'movements',(select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc),'[]') from public.sale_inventory_movements m where m.article_id=p_article));
end;
$$;

create function public.staff_set_sale_inventory_limit(p_limit integer) returns integer language plpgsql security definer set search_path='' as $$
declare previous integer;
begin
 perform public.staff_require('team');
 select units_limit into previous from public.sale_inventory_settings for update;
 update public.sale_inventory_settings set units_limit=p_limit;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.sale_inventory','Límite de unidades por ciclo',jsonb_build_object('previous',previous,'current',p_limit));
 return p_limit;
end;
$$;

do $$
declare definition text:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
begin
 if strpos(definition,'is_featured,catalog_attributes)')=0 then raise exception 'Falta la migración de taxonomía.';end if;
 definition:=replace(definition,'is_featured,catalog_attributes)','is_featured,catalog_attributes,inventory_added)');
 definition:=replace(definition,$old$coalesce(p_article->'catalog_attributes','{}'::jsonb)) returning$old$,
 $new$coalesce(p_article->'catalog_attributes','{}'::jsonb),case when p_article->>'mode'='venta' then (p_article->>'inventory_added')::integer end) returning$new$);
 if strpos(definition,'inventory_added'')::integer')=0 then raise exception 'No se pudo integrar el inventario al RPC de publicación.';end if;
 execute definition;
end;
$$;

revoke all on function public.guard_sale_inventory_columns(),public.start_sale_inventory_cycle() from public,anon,authenticated;
revoke all on function public.sale_inventory_manage(uuid,text,integer,boolean),public.sale_inventory_history(uuid),public.staff_set_sale_inventory_limit(integer) from public,anon;
grant execute on function public.sale_inventory_manage(uuid,text,integer,boolean),public.sale_inventory_history(uuid),public.staff_set_sale_inventory_limit(integer) to authenticated;
notify pgrst,'reload schema';
commit;
