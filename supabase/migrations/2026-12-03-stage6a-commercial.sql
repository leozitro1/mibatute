begin;

create table public.market_commercial_settings (
 singleton boolean primary key default true check(singleton),
 unit_price_cop integer not null default 2500 check(unit_price_cop between 1 and 10000000),
 welcome_allowance integer not null default 3 check(welcome_allowance between 0 and 100),
 publication_days integer not null default 60 check(publication_days between 1 and 365),
 publication_cost integer not null default 1 check(publication_cost between 1 and 100),
 renewal_cost integer not null default 1 check(renewal_cost between 1 and 100),
 feature_cost integer not null default 1 check(feature_cost between 1 and 100),
 donation_limit integer not null default 2 check(donation_limit between 1 and 100),
 donation_reward integer not null default 1 check(donation_reward between 1 and 100)
);
insert into public.market_commercial_settings default values;

create table public.sale_welcome_entitlements (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 allowance integer not null check(allowance>=0),
 used integer not null default 0 check(used>=0)
);
with sales as (
 select article_id,usuario_id from public.publication_slot_history where mode='venta'
 union
 select id,owner_id from public.articulos where mode='venta'
), history as (
 select s.usuario_id,count(*) filter (where
   case when c.article_id is not null then c.cost=0 else not exists(
     select 1 from public.cupos_historial h where h.usuario_id=s.usuario_id
       and h.referencia_id=s.article_id and h.concepto='publicacion_venta' and h.cantidad<0
   ) end
 ) + sum((select count(*) from public.sale_inventory_cycles i
           where i.article_id=s.article_id and i.cycle>1 and i.credit_cost=0)) as used
 from sales s left join public.article_publication_credits c on c.article_id=s.article_id
 group by s.usuario_id
)
insert into public.sale_welcome_entitlements(owner_id,allowance,used)
select u.id,3,coalesce(h.used,0) from auth.users u left join history h on h.usuario_id=u.id;

create table public.donation_completion_rewards (
 article_id uuid primary key,
 donor_id uuid not null,
 recipient_id uuid not null,
 credits integer not null check(credits>0),
 normalized_title text not null,
 review_reason text,
 created_at timestamptz not null default now(),
 check(donor_id<>recipient_id)
);
create index donation_completion_rewards_donor on public.donation_completion_rewards(donor_id);

alter table public.market_commercial_settings enable row level security;
alter table public.sale_welcome_entitlements enable row level security;
alter table public.donation_completion_rewards enable row level security;
revoke all on public.market_commercial_settings,public.sale_welcome_entitlements,public.donation_completion_rewards from public,anon,authenticated;

alter table public.article_publication_credits drop constraint article_publication_credits_cost_check,
 add check(cost between 0 and 100);
alter table public.sale_inventory_cycles drop constraint sale_inventory_cycles_credit_cost_check,
 add check(credit_cost between 0 and 100);
alter table public.sale_inventory_cycles add column expires_at timestamptz;
-- Enforce future writes without rewriting balances from earlier stages.
alter table public.cupos add constraint cupos_saldo_no_negativo check(saldo>=0) not valid;
revoke insert,update,delete on public.cupos,public.cupos_historial from public,anon,authenticated;

create function public.snapshot_sale_welcome() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.sale_welcome_entitlements(owner_id,allowance)
 select new.id,welcome_allowance from public.market_commercial_settings
 on conflict do nothing;
 return new;
end;
$$;
create trigger snapshot_sale_welcome after insert on auth.users
for each row execute function public.snapshot_sale_welcome();

create function public.consume_sale_welcome(p_owner uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.sale_welcome_entitlements set used=used+1 where owner_id=p_owner and used<allowance;
 if not found then raise exception 'Ya utilizaste tus publicaciones gratuitas.'; end if;
end;
$$;

create function public.market_commercial_config() returns jsonb
language sql stable security definer set search_path='' as $$
 select (to_jsonb(c)-'singleton') || jsonb_build_object('units_limit',i.units_limit)
 from public.market_commercial_settings c cross join public.sale_inventory_settings i
$$;

create function public.staff_set_commercial_config(p_config jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 perform public.staff_require('team');
 perform 1 from public.market_commercial_settings for update;
 previous:=public.market_commercial_config();
 update public.market_commercial_settings set
 unit_price_cop=(p_config->>'unit_price_cop')::integer,
 welcome_allowance=(p_config->>'welcome_allowance')::integer,
 publication_days=(p_config->>'publication_days')::integer,
 publication_cost=(p_config->>'publication_cost')::integer,
 renewal_cost=(p_config->>'renewal_cost')::integer,
 feature_cost=(p_config->>'feature_cost')::integer,
 donation_limit=(p_config->>'donation_limit')::integer,
 donation_reward=(p_config->>'donation_reward')::integer;
 update public.sale_inventory_settings set units_limit=(p_config->>'units_limit')::integer;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.commercial','Configuración comercial',
 jsonb_build_object('previous',previous,'current',p_config));
 return p_config;
end;
$$;

create function public.staff_donation_reward_reviews() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.staff_require('team');
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]')
  from (select * from public.donation_completion_rewards where review_reason is not null order by created_at desc limit 50) r);
end;
$$;

create function public.reward_completed_donation() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid; amount integer; label text; reason text;
begin
 if old.mode<>'donacion' or old.status<>'reservado' or new.status<>'entregado'
    or new.estado<>'entregado' or new.delivered_at is null then return new; end if;
 recipient:=coalesce(old.ganador_id,old.winner_id,old.recipient_id);
 if recipient is null or recipient=new.owner_id
    or recipient is distinct from coalesce(new.ganador_id,new.winner_id,new.recipient_id)
    or not exists(select 1 from public.postulaciones where articulo_id=new.id and usuario_id=recipient)
    then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,611));
 select donation_reward into amount from public.market_commercial_settings;
 label:=lower(regexp_replace(btrim(new.title),'[[:space:]]+',' ','g'));
 select case when bool_or(r.recipient_id=recipient) then 'Mismas cuentas'
             when bool_or(r.normalized_title=label) then 'Título duplicado' end into reason
 from public.donation_completion_rewards r where r.donor_id=new.owner_id;
 insert into public.donation_completion_rewards(article_id,donor_id,recipient_id,credits,normalized_title,review_reason)
 values(new.id,new.owner_id,recipient,amount,label,reason) on conflict do nothing;
 if found then
  insert into public.cupos(usuario_id,saldo) values(new.owner_id,amount)
  on conflict(usuario_id) do update set saldo=public.cupos.saldo+excluded.saldo,updated_at=now();
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
  values(new.owner_id,amount,'bonificacion_donacion',new.id);
 end if;
 return new;
end;
$$;
create trigger reward_completed_donation after update of status on public.articulos
for each row execute function public.reward_completed_donation();

revoke all on function public.snapshot_sale_welcome(),public.consume_sale_welcome(uuid),public.reward_completed_donation(),
 public.market_commercial_config(),public.staff_set_commercial_config(jsonb),public.staff_donation_reward_reviews() from public,anon,authenticated;
grant execute on function public.market_commercial_config() to anon,authenticated;
grant execute on function public.staff_set_commercial_config(jsonb),public.staff_donation_reward_reviews() to authenticated;

CREATE OR REPLACE FUNCTION public.sale_publication_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); active_count integer; balance integer; entitlement public.sale_welcome_entitlements%rowtype;
 donation_count integer; remaining integer; cfg jsonb;
begin
 if uid is null then raise exception 'Debes iniciar sesión.' using errcode='42501'; end if;
 select * into entitlement from public.sale_welcome_entitlements where owner_id=uid;
 remaining:=greatest(0,entitlement.allowance-entitlement.used);
 cfg:=public.market_commercial_config();
 select count(*) into active_count from public.articulos a where a.owner_id=uid
   and public.sale_publication_active(a.mode,a.estado,a.status,public.publication_activity_anchor(a.created_at,a.publication_expires_at));
 select count(*) into donation_count from public.articulos a where a.owner_id=uid
   and public.donation_publication_active(a.mode,a.estado,a.status,public.publication_activity_anchor(a.created_at,a.publication_expires_at));
 select saldo into balance from public.cupos where usuario_id=uid;
 return cfg || jsonb_build_object('active',active_count,'freeLimit',entitlement.allowance,'freeRemaining',remaining,
  'requiresCredit',remaining=0,'balance',coalesce(balance,0),'occupied',active_count,
  'donationActive',donation_count,'donationOccupied',donation_count,'donationLimit',cfg->'donation_limit',
  'donationRemaining',greatest(0,(cfg->>'donation_limit')::integer-donation_count),
  'featureUntil',now()+((cfg->>'publication_days')::integer*interval '24 hours'));
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_publication_credit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare authorized_cost integer;
begin
  if new.mode not in ('venta','donacion') or new.mode is null then raise exception 'Tipo de publicacion invalido.'; end if;
  if tg_op='UPDATE' and (new.id is distinct from old.id or new.owner_id is distinct from old.owner_id) then
    raise exception 'No puedes cambiar la identidad o el propietario de una publicacion.' using errcode='42501';
  end if;
  if tg_op='INSERT' then
    update public.article_publication_credits set publication_ready=false
      where article_id=new.id and usuario_id=new.owner_id and publication_ready returning cost into authorized_cost;
    if found and new.mode='venta' and authorized_cost=0 then
      perform public.consume_sale_welcome(new.owner_id);
    elsif not found and new.mode='venta' and auth.uid() is not null then
      raise exception 'Usa el formulario de publicación.' using errcode='42501';
    elsif not found and exists(select 1 from public.article_publication_credits where article_id=new.id) then
      raise exception 'Este identificador de publicacion ya fue utilizado.' using errcode='42501';
    end if;
  end if;
  if (tg_op='INSERT' and coalesce(new.is_featured,false))
    or (tg_op='UPDATE' and coalesce(new.is_featured,false) and not coalesce(old.is_featured,false)) then
    update public.article_publication_credits set feature_ready=false
      where article_id=new.id and usuario_id=new.owner_id and feature_ready;
    if not found then raise exception 'Destacar requiere confirmar 1 credito desde la opcion Destacar.' using errcode='42501'; end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_publication_lifetime()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then
  if new.publication_expires_at is not null then raise exception 'La vigencia la establece el servidor.' using errcode='42501';end if;
  if new.mode='venta' then
   new.publication_expires_at:=now()+(select publication_days*interval '24 hours' from public.market_commercial_settings);
  end if;
 elsif new.publication_expires_at is distinct from old.publication_expires_at then
  if not exists(select 1 from public.publication_republications r where r.article_id=new.id
   and r.owner_id=new.owner_id and r.expires_at=new.publication_expires_at) then
   raise exception 'Usa Republicar para renovar la publicación.' using errcode='42501';
  end if;
 end if;
 return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.owner_republish_article(p_article_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid();a public.articulos%rowtype;deadline timestamptz:=now()+interval '720 hours';active_count integer;
begin
 if uid is null or not exists(select 1 from auth.users u join public.usuarios p on p.id=u.id where u.id=uid
  and u.email_confirmed_at is not null and not coalesce(p.is_blocked,false) and not coalesce(p.bloqueado,false)
  and (p.ban_until is null or p.ban_until<=now())) then
  raise exception 'Debes tener una cuenta confirmada y habilitada.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into a from public.articulos where id=p_article_id and owner_id=uid for update;
 if not found then raise exception 'Solo puedes republicar tus publicaciones.' using errcode='42501';end if;
 if a.mode='venta' then raise exception 'Usa Renovar desde el inventario de la publicación.'; end if;
 if coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')>now() then
  if exists(select 1 from public.publication_republications where article_id=a.id and owner_id=uid) then
   return jsonb_build_object('article',to_jsonb(a),'alreadyRepublished',true);end if;
  raise exception 'Esta publicación todavía está vigente.' using errcode='P0001';
 end if;
 if coalesce(nullif(a.estado,''),a.status) not in ('disponible','available','pausado','paused','vencido','expired')
  or a.buyer_id is not null or coalesce(a.ganador_id,a.winner_id,a.recipient_id) is not null
  or exists(select 1 from public.chats c where c.articulo_id=a.id and not c.direct_sale and c.status in ('pending','open'))
  or coalesce(a.inventory_reserved,0)>0
  or exists(select 1 from jsonb_each_text(to_jsonb(a)) f where f.key in ('review_status','approval_status','moderation_status','revision_status')
   and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none')) then
  raise exception 'Resuelve la reserva o revisión antes de republicar.' using errcode='P0001';
 end if;
 select count(*) into active_count from public.articulos x where x.owner_id=uid and x.id<>a.id
  and (public.sale_publication_active(x.mode,x.estado,x.status,public.publication_activity_anchor(x.created_at,x.publication_expires_at))
   or public.donation_publication_active(x.mode,x.estado,x.status,public.publication_activity_anchor(x.created_at,x.publication_expires_at)));
 if active_count>=20 then raise exception 'Puedes tener máximo 20 publicaciones activas.' using errcode='P0001';end if;
 insert into public.publication_republications values(a.id,uid,now(),deadline)
 on conflict(article_id) do update set republished_at=excluded.republished_at,expires_at=excluded.expires_at;
 update public.articulos set publication_expires_at=deadline,estado='disponible',status='disponible',is_featured=false,updated_at=now()
 where id=a.id returning * into a;
 return jsonb_build_object('article',to_jsonb(a),'alreadyRepublished',false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_donation_publication_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare max_active integer;
begin
 if new.mode is distinct from 'donacion' then return new; end if;
 if coalesce(new.price,0)<>0 then
  raise exception 'Una donación debe ser gratuita. Si esperas un pago, publícala como venta.' using errcode='P0001';
 end if;
 if not public.donation_publication_active(new.mode,new.estado,new.status,public.publication_activity_anchor(new.created_at,new.publication_expires_at)) then return new; end if;
 -- Existing publications remain editable, including accounts previously above the limit.
 if tg_op='UPDATE' then
  if old.owner_id=new.owner_id and public.donation_publication_active(old.mode,old.estado,old.status,public.publication_activity_anchor(old.created_at,old.publication_expires_at)) then return new; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,1313));
 select donation_limit into max_active from public.market_commercial_settings;
 if (select count(*) from public.articulos a where a.owner_id=new.owner_id and a.id is distinct from new.id
  and public.donation_publication_active(a.mode,a.estado,a.status,public.publication_activity_anchor(a.created_at,a.publication_expires_at))) >= max_active then
  raise exception 'Puedes tener máximo % donaciones activas. Las pausadas y reservadas también cuentan.',max_active using errcode='P0001';
 end if;
 return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.publish_article_with_credit(p_article jsonb, p_request_id uuid, p_use_credit boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; s jsonb; charge integer:=0; balance integer; urls text[]; display_name text;
begin
  if uid is null then raise exception 'Debes iniciar sesion.' using errcode='42501'; end if;
  if p_request_id is null or jsonb_typeof(p_article) is distinct from 'object' then raise exception 'Publicacion invalida.'; end if;
  if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
    or exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado)) then
    raise exception 'Debes verificar tu cuenta y tenerla habilitada para publicar.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
  if exists(select 1 from public.article_publication_credits where article_id=p_request_id) then
    if not exists(select 1 from public.article_publication_credits where article_id=p_request_id and usuario_id=uid) then
      raise exception 'Identificador de publicacion no disponible.' using errcode='42501';
    end if;
    select * into a from public.articulos where id=p_request_id and owner_id=uid;
    if not found then raise exception 'Esta publicacion ya fue eliminada. Inicia una publicacion nueva.'; end if;
    return jsonb_build_object('success',true,'article',to_jsonb(a),'alreadyExists',true,'cost',0,
      'balance',(select saldo from public.cupos where usuario_id=uid));
  end if;
  if p_article->>'mode' not in ('venta','donacion') or nullif(trim(p_article->>'mode'),'') is null then raise exception 'Tipo de publicacion invalido.'; end if;
  if length(trim(coalesce(p_article->>'title','')))=0 then raise exception 'Escribe un titulo.'; end if;
  if nullif(trim(p_article->>'city'),'') is null or nullif(trim(p_article->>'locality'),'') is null
    or nullif(trim(p_article->>'category'),'') is null or nullif(trim(p_article->>'subcategory'),'') is null then
    raise exception 'Completa ubicacion y categoria.';
  end if;
  if p_article->>'mode'='venta' and (coalesce((p_article->>'price')::numeric,0)<=0 or (p_article->>'price')::numeric::text in ('NaN','Infinity','-Infinity')) then
    raise exception 'El precio de venta debe ser mayor a 0 COP.';
  end if;
  select array_agg(value order by ordinality) into urls from jsonb_array_elements_text(p_article->'imagenes') with ordinality;
  if coalesce(array_length(urls,1),0) not between 1 and 4 or exists(select 1 from unnest(urls) u where u is null or u !~ '^https?://') then
    raise exception 'Agrega entre 1 y 4 imagenes validas.';
  end if;
  perform 1 from public.market_commercial_settings for share;
  perform 1 from public.sale_inventory_settings for share;
  s:=public.sale_publication_status(); balance:=(s->>'balance')::integer;
  if p_article->>'mode'='venta' and (s->>'requiresCredit')::boolean then
    if not coalesce(p_use_credit,false) then return s||jsonb_build_object('success',false,'code','PUBLICATION_CREDIT_REQUIRED',
      'error','Confirma el uso de créditos para publicar otra venta.'); end if;
    charge:=(s->>'publication_cost')::integer;
    if (p_article->>'max_credit_cost')::integer < charge then
      return s||jsonb_build_object('success',false,'code','QUOTE_CHANGED','error','Cambió el costo. Revisa el total y vuelve a confirmar.');
    end if;
    update public.cupos set saldo=saldo-charge,updated_at=now() where usuario_id=uid and saldo>=charge returning saldo into balance;
    if not found then return s||jsonb_build_object('success',false,'balance',0,'code','INSUFFICIENT_CREDITS','error','No tienes creditos suficientes para otra venta.'); end if;
  end if;
  select nombre into display_name from public.usuarios where id=uid;
  insert into public.article_publication_credits(article_id,usuario_id,cost,publication_ready) values(p_request_id,uid,charge,true);
  insert into public.articulos(id,owner_id,owner_name,title,description,mode,price,city,locality,category,subcategory,subcategoria,
    estado_producto,size_class,location_reference,status,estado,imagenes,image_url,imagen_url,imagen_url_principal,is_featured,catalog_attributes,inventory_added)
  values(p_request_id,uid,coalesce(nullif(display_name,''),'Usuario'),trim(p_article->>'title'),coalesce(p_article->>'description',''),p_article->>'mode',
    case when p_article->>'mode'='venta' then (p_article->>'price')::numeric else 0 end,
    p_article->>'city',p_article->>'locality',p_article->>'category',p_article->>'subcategory',p_article->>'subcategory',
    case when p_article ? 'estado_producto' then (p_article->>'estado_producto')::integer else 8 end,nullif(p_article->>'size_class',''),coalesce(p_article->>'location_reference',''),'disponible','disponible',urls,urls[1],urls[1],urls[1],false,coalesce(p_article->'catalog_attributes','{}'::jsonb),case when p_article->>'mode'='venta' then (p_article->>'inventory_added')::integer end) returning * into a;
  if charge>0 then insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id) values(uid,-charge,'publicacion_venta',a.id); end if;
  return jsonb_build_object('success',true,'article',to_jsonb(a),'alreadyExists',false,'cost',charge,'balance',balance);
end;
$function$;

CREATE OR REPLACE FUNCTION public.publish_article_with_credit(p_article jsonb, p_request_id uuid, p_use_credit boolean, p_feature boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); quote jsonb; result jsonb; featured jsonb;
  publication_cost integer:=0; feature_cost integer; balance integer;
begin
  if uid is null then raise exception 'Debes iniciar sesion.' using errcode='42501';end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
  -- A retry must never charge, feature or recreate an already committed request.
  if exists(select 1 from public.article_publication_credits where article_id=p_request_id) then
    return public.publish_article_with_credit(p_article,p_request_id,p_use_credit)||jsonb_build_object('publicationCost',0,'featureCost',0);
  end if;
  if not coalesce(p_feature,false) then
    return public.publish_article_with_credit(p_article,p_request_id,p_use_credit)||jsonb_build_object('featureCost',0);
  end if;
  perform 1 from public.market_commercial_settings for share;
  perform 1 from public.sale_inventory_settings for share;
  quote:=public.sale_publication_status();
  feature_cost:=(quote->>'feature_cost')::integer;
  if p_article->>'mode'='venta' and (quote->>'requiresCredit')::boolean then
    publication_cost:=(quote->>'publication_cost')::integer;
    if not coalesce(p_use_credit,false) then
      return quote||jsonb_build_object('success',false,'code','PUBLICATION_CREDIT_REQUIRED','error','Confirma el uso de créditos para publicar otra venta.');
    end if;
  end if;
  if (p_article->>'max_credit_cost')::integer < publication_cost+feature_cost then
    return quote||jsonb_build_object('success',false,'code','QUOTE_CHANGED','error','Cambió el costo. Revisa el total y vuelve a confirmar.');
  end if;
  select saldo into balance from public.cupos where usuario_id=uid for update;
  balance:=coalesce(balance,0);
  if balance<publication_cost+feature_cost then
    return quote||jsonb_build_object('success',false,'code','INSUFFICIENT_CREDITS','balance',balance,
      'publicationCost',publication_cost,'featureCost',feature_cost,'error','No tienes saldo suficiente para publicar y destacar. Puedes quitar el destacado antes de continuar.');
  end if;
  result:=public.publish_article_with_credit(p_article,p_request_id,p_use_credit);
  if not coalesce((result->>'success')::boolean,false) then return result;end if;
  featured:=public.feature_article(p_request_id);
  return result||jsonb_build_object('article',featured->'article','balance',featured->'balance',
    'publicationCost',publication_cost,'featureCost',feature_cost,'cost',publication_cost+feature_cost);
end;
$function$;

CREATE OR REPLACE FUNCTION public.feature_article(p_articulo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; balance integer; cost integer;
begin
  if uid is null then raise exception 'Debes iniciar sesion.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
  select * into a from public.articulos where id=p_articulo_id for update;
  if not found or a.owner_id is distinct from uid then raise exception 'Solo puedes destacar tus publicaciones.' using errcode='42501'; end if;
  if exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado)) then raise exception 'Tu cuenta esta bloqueada.' using errcode='42501'; end if;
  select saldo into balance from public.cupos where usuario_id=uid;
  if coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')<=now()
    or a.status not in ('disponible','pausado')
    or (a.mode='venta' and a.inventory_available+a.inventory_reserved=0) then
    raise exception 'Solo puedes destacar publicaciones vigentes con inventario.';
  end if;
  if a.is_featured then return jsonb_build_object('article',to_jsonb(a),'balance',coalesce(balance,0)); end if;
  select feature_cost into cost from public.market_commercial_settings;
  update public.cupos set saldo=saldo-cost,updated_at=now() where usuario_id=uid and saldo>=cost returning saldo into balance;
  if not found then raise exception 'No tienes creditos suficientes para destacar.'; end if;
  insert into public.article_publication_credits(article_id,usuario_id,feature_ready) values(a.id,uid,true)
    on conflict(article_id) do update set feature_ready=true;
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id) values(uid,-cost,'destacado',a.id);
  update public.articulos set is_featured=true,updated_at=now() where id=a.id returning * into a;
  return jsonb_build_object('article',to_jsonb(a),'balance',balance);
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_wompi_topup(p_credits integer, p_environment text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); r public.wompi_topups%rowtype; amount integer;
begin
  if uid is null then raise exception 'Debes iniciar sesion.' using errcode='42501'; end if;
  if p_credits is null or p_credits<>1 or p_environment is null or p_environment not in ('test','prod') then
    raise exception 'Recarga individual inválida.';
  end if;
  if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
    or exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado)) then
    raise exception 'Verifica tu cuenta antes de recargar.' using errcode='42501';
  end if;
  select unit_price_cop*100 into amount from public.market_commercial_settings;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
  select * into r from public.wompi_topups where usuario_id=uid and credits=p_credits
    and environment=p_environment and amount_in_cents=amount and state='pending' and expires_at>now()
    order by created_at desc limit 1;
  if not found then
    insert into public.wompi_topups(usuario_id,reference,credits,amount_in_cents,environment)
      values(uid,'MB-'||gen_random_uuid()::text,p_credits,amount,p_environment) returning * into r;
  end if;
  return to_jsonb(r);
end;
$function$;

CREATE OR REPLACE FUNCTION public.sale_inventory_manage(p_article uuid, p_action text, p_quantity integer, p_use_credit boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; q integer:=p_quantity;
begin
 if uid is null or public.account_publications_paused(uid) then raise exception 'Cuenta no habilitada.' using errcode='42501'; end if;
 if q is null or q<1 then raise exception 'Indica una cantidad entera positiva.';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into a from public.articulos where id=p_article and owner_id=uid and mode='venta' for update;
 if not found then raise exception 'Publicación ajena o inexistente.' using errcode='42501'; end if;
 if a.status not in ('disponible','pausado') then
    raise exception 'La publicación no admite movimientos de inventario.';
 end if;
 if seller_transition.offer_paused('venta',uid) then raise exception 'Completa el registro de vendedor.';end if;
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
  raise exception 'Confirma la renovación desde la gestión de inventario.';
 else raise exception 'Movimiento de inventario inválido.';
 end case;
 insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
 values(a.id,a.inventory_cycle,uid,p_action,q);
 return jsonb_build_object('article',to_jsonb(a));
end;
$function$;

create function public.my_commercial_credits() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Debes iniciar sesión.' using errcode='42501'; end if;
 return (select jsonb_build_object(
  'purchased',coalesce(sum(cantidad) filter(where concepto in ('recarga_wompi','recarga') and cantidad>0),0),
  'donationEarned',coalesce(sum(cantidad) filter(where concepto='bonificacion_donacion'),0),
  'spent',coalesce(-sum(cantidad) filter(where cantidad<0),0),
  'movements',(select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc),'[]')
     from (select cantidad,concepto,created_at,referencia_id from public.cupos_historial
           where usuario_id=uid order by created_at desc) m))
  from public.cupos_historial where usuario_id=uid);
end;
$$;

create or replace function public.start_sale_inventory_cycle() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.mode='venta' then
  insert into public.sale_inventory_cycles(article_id,cycle,unit_limit,credit_cost,expires_at)
  values(new.id,1,new.inventory_limit,
    coalesce((select cost from public.article_publication_credits where article_id=new.id),0),new.publication_expires_at);
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(new.id,1,auth.uid(),'initial',new.inventory_added);
 end if;
 return new;
end;
$$;

revoke all on function public.my_commercial_credits() from public,anon,authenticated;
grant execute on function public.my_commercial_credits() to authenticated;
notify pgrst,'reload schema';
commit;
