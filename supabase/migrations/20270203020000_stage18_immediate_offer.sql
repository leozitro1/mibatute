begin;
alter table public.sale_offers drop constraint sale_offers_days_check,
 add constraint sale_offers_days_check check(days in (0,7,14,30));

-- Preserve existing administrative choices and add the new option once.
update public.market_commercial_settings
set offer_options=jsonb_set(offer_options,'{days}','[0]'::jsonb || (offer_options->'days'))
where not (offer_options->'days' @> '[0]');

create or replace function public.offer_settings(options jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 if options is not null then
  perform public.staff_require('team');
  if not exists(select from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
   raise exception 'Solo Super Admin puede configurar las ofertas.' using errcode='42501';
  end if;
  if jsonb_typeof(options)<>'object' or not options ?& array['enabled','filter','email','rates','days']
    or options-array['enabled','filter','email','rates','days']<>'{}'
    or jsonb_typeof(options->'enabled')<>'boolean' or jsonb_typeof(options->'filter')<>'boolean'
    or jsonb_typeof(options->'email')<>'boolean' or jsonb_array_length(options->'days')=0
    or jsonb_array_length(options->'rates')=0 or not (options->'days' <@ '[0,7,14,30]' and options->'rates' <@ '[5,10,15,20]') then
   raise exception 'Opciones de oferta inválidas';end if;
  select offer_options into previous from public.market_commercial_settings for update;
  update public.market_commercial_settings set offer_options=options where true;
  insert into public.staff_audit(actor_id,action,reason,changes) values(auth.uid(),'settings.offers','Descuentos programados',jsonb_build_object('before',previous,'after',options));
 end if;
 return (select offer_options from public.market_commercial_settings);
end $$;

create or replace function public.schedule_offer(article_id uuid,expected numeric,delay_days integer,percentage integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.articulos; prior public.sale_offers; cfg jsonb; t timestamptz;
begin
 select * into a from public.articulos where id=article_id for update;
 if auth.uid() is null or a.owner_id is distinct from auth.uid() or a.mode<>'venta' or a.price is distinct from expected then
  raise exception 'Verifica el propietario y el precio actual.';end if;
 select * into prior from public.sale_offers where article=a.id;
 t:=clock_timestamp();
 if prior.due<=t or prior.retired then raise exception 'Este ciclo ya utilizó su descuento.';end if;
 if delay_days is null and percentage is null then
  delete from public.sale_offers where article=a.id;return null;
 end if;
 cfg:=public.offer_settings();
 if not (cfg->>'enabled')::boolean or delay_days is null or percentage is null
  or not (cfg->'days' @> to_jsonb(delay_days) and cfg->'rates' @> to_jsonb(percentage))
  or a.price<>trunc(a.price) or round(a.price*(100-percentage)/100) not between 1 and a.price-1
  or a.status not in ('disponible','pausado') or a.inventory_available<=0 then
  raise exception 'Revisa el precio, el plazo y el porcentaje del descuento.';end if;
 t:=t+make_interval(hours=>delay_days*24);
 if t>=coalesce(a.publication_expires_at,a.created_at+interval '1440 hours') then raise exception 'El descuento debe empezar antes del vencimiento.';end if;
 insert into public.sale_offers(article,cycle,original,rate,days,started,due)
 values(a.id,a.inventory_cycle,a.price,percentage,delay_days,t-make_interval(hours=>delay_days*24),t)
 on conflict(article) do update set rate=excluded.rate,days=excluded.days,started=excluded.started,due=excluded.due;
 return jsonb_build_object('active',delay_days=0,'days',delay_days,'rate',percentage,'due',t,'original',expected,'amount',round(expected*(100-percentage)/100));
end $$;
notify pgrst,'reload schema';
commit;
