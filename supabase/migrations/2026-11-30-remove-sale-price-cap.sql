begin;

-- Preserve the existing RPC signatures, credit handling and ownership checks.
do $migration$
declare
 target record;
 original text;
 definition text;
begin
 for target in select * from (values
  ('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure,
   'p_article', 'El precio de venta no puede superar medio salario mínimo mensual (% COP).'),
  ('public.owner_save_article_photo_order(uuid,uuid[],jsonb)'::regprocedure,
   'p_fields', 'El precio no puede superar medio salario mínimo mensual (% COP).')
 ) as routines(signature,payload,old_message) loop
  original := pg_get_functiondef(target.signature);
  definition := replace(original,
   format(' or (%s->>''price'')::numeric>public.sale_price_limit_cop()',target.payload),'');
  definition := replace(definition,format('%L, public.sale_price_limit_cop()',target.old_message),
   quote_literal('El precio de venta debe ser mayor a 0 COP.'));
  if strpos(definition, '::numeric::text')=0 then
   definition := replace(definition,format('coalesce((%s->>''price'')::numeric,0)<=0',target.payload),
    format('coalesce((%s->>''price'')::numeric,0)<=0 or (%s->>''price'')::numeric::text in (''NaN'',''Infinity'',''-Infinity'')',target.payload,target.payload));
  end if;
  if strpos(definition,'sale_price_limit_cop')>0 or strpos(definition,'::numeric>500000')>0 then
   raise exception 'Revisar la validación de precio de % antes de migrar.',target.signature;
  end if;
  if definition is distinct from original then
   execute definition;
  end if;
 end loop;
end
$migration$;

-- Remove the former numeric(12,2) capacity limit on stored article prices.
drop trigger if exists sale_price_limit on public.articulos;
do $migration$
begin
 if exists (
  select 1 from pg_attribute
  where attrelid='public.articulos'::regclass and attname='price' and atttypmod<>-1
 ) then
  alter table public.articulos alter column price type numeric;
 end if;
end
$migration$;

-- Restore the price trigger with positive finite validation on direct writes.
create or replace function public.guard_sale_price_limit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.mode='venta' and (new.price is null or new.price<=0 or new.price::text in ('NaN','Infinity','-Infinity')) then
  raise exception 'El precio de venta debe ser mayor a 0 COP.' using errcode='22023';
 end if;
 return new;
end;
$$;
revoke all on function public.guard_sale_price_limit() from public,anon,authenticated;
create trigger sale_price_limit before insert or update of price,mode on public.articulos
for each row execute function public.guard_sale_price_limit();

notify pgrst,'reload schema';
commit;
