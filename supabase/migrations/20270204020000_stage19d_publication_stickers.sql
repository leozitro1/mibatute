begin;
create table public.publication_sticker_settings(
 id boolean primary key default true check(id), settings jsonb not null
);
insert into public.publication_sticker_settings values(true,
 '{"enabled":true,"sizes":{"small":true,"medium":true},"items":{
 "como-nuevo":{"enabled":true,"featuredOnly":false,"order":1},
 "listo-para-entregar":{"enabled":true,"featuredOnly":false,"order":2},
 "negociable":{"enabled":true,"featuredOnly":false,"order":3},
 "precio-fijo":{"enabled":true,"featuredOnly":false,"order":4},
 "venta-rapida":{"enabled":true,"featuredOnly":false,"order":5}}}');
alter table public.publication_sticker_settings enable row level security;
revoke all on public.publication_sticker_settings from public,anon,authenticated;
grant select on public.publication_sticker_settings to anon,authenticated;
create policy sticker_settings_public on public.publication_sticker_settings for select to anon,authenticated using(true);

alter table public.articulos add column cover_sticker jsonb;
grant select(cover_sticker) on public.articulos to anon,authenticated;
create function public.valid_cover_sticker(s jsonb) returns boolean
language sql immutable set search_path='' as $$
 select s is null or coalesce(jsonb_typeof(s)='object' and s ?& array['id','position','size']
 and s-array['id','position','size']='{}'::jsonb
 and s->>'id' in ('como-nuevo','listo-para-entregar','negociable','precio-fijo','venta-rapida')
 and s->>'position' in ('top-left','top-right','bottom-left','bottom-right')
 and s->>'size' in ('small','medium'),false)
$$;
alter table public.articulos add constraint valid_publication_sticker check(public.valid_cover_sticker(cover_sticker));

create function public.guard_cover_sticker() returns trigger
language plpgsql security definer set search_path='' as $$
declare cfg jsonb; rule jsonb; changed boolean;
begin
 if tg_op='UPDATE' then
  -- Clear a sticker when the article ceases to qualify.
  if new.cover_sticker is not distinct from old.cover_sticker and new.cover_sticker is not null then
   select settings into cfg from public.publication_sticker_settings where id;
   rule:=cfg#>array['items',new.cover_sticker->>'id'];
   if new.mode is distinct from 'venta'
    or (new.cover_sticker->>'id'='como-nuevo' and coalesce(new.estado_producto,0) not in (9,10))
    or (old.is_featured and not coalesce(new.is_featured,false) and coalesce((rule->>'featuredOnly')::boolean,false)) then
    new.cover_sticker:=null;
   end if;
  end if;
  changed:=new.cover_sticker is distinct from old.cover_sticker;
 else changed:=new.cover_sticker is not null;
 end if;
 if not changed or new.cover_sticker is null then return new; end if;
 if auth.uid() is null or auth.uid() is distinct from new.owner_id then
  raise exception 'Solo el propietario puede elegir un sticker.' using errcode='42501'; end if;
 if not public.valid_cover_sticker(new.cover_sticker) or new.mode is distinct from 'venta' then
  raise exception 'Sticker no válido para esta publicación.' using errcode='22023'; end if;
 select settings into cfg from public.publication_sticker_settings where id;
 rule:=cfg#>array['items',new.cover_sticker->>'id'];
 if not coalesce((cfg->>'enabled')::boolean,false) or not coalesce((rule->>'enabled')::boolean,false)
  or not coalesce((cfg#>>array['sizes',new.cover_sticker->>'size'])::boolean,false)
  or (new.cover_sticker->>'id'='como-nuevo' and coalesce(new.estado_producto,0) not in (9,10)) then
  raise exception 'Sticker no disponible para esta publicación.' using errcode='22023'; end if;
 return new;
end $$;
create trigger guard_cover_sticker before insert or update on public.articulos
for each row execute function public.guard_cover_sticker();

-- Featured publication is assigned later in the same publication transaction.
create function public.check_featured_cover_sticker() returns trigger
language plpgsql security definer set search_path='' as $$
declare a public.articulos%rowtype; cfg jsonb;
begin
 if new.cover_sticker is null then return null; end if;
 if tg_op='UPDATE' and new.cover_sticker is not distinct from old.cover_sticker then return null; end if;
 select * into a from public.articulos where id=new.id;
 if not found or a.cover_sticker is null then return null; end if;
 select settings into cfg from public.publication_sticker_settings where id;
 if coalesce((cfg#>>array['items',a.cover_sticker->>'id','featuredOnly'])::boolean,false)
   and not coalesce(a.is_featured,false) then
  raise exception 'Este sticker es exclusivo de publicaciones destacadas.' using errcode='22023'; end if;
 return null;
end $$;
create constraint trigger check_featured_cover_sticker after insert or update on public.articulos
deferrable initially deferred for each row execute function public.check_featured_cover_sticker();

create function public.owner_set_cover_sticker(p_article uuid,p_sticker jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
 update public.articulos set cover_sticker=p_sticker where id=p_article and owner_id=auth.uid()
  and status in ('disponible','pausado');
 if not found then raise exception 'Publicación no disponible.' using errcode='42501'; end if;
end $$;
revoke all on function public.owner_set_cover_sticker(uuid,jsonb),public.guard_cover_sticker(),
 public.check_featured_cover_sticker() from public,anon,authenticated;
grant execute on function public.owner_set_cover_sticker(uuid,jsonb) to authenticated;

create function public.staff_save_publication_stickers(p_settings jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k text; item jsonb; ord integer; orders integer[]:='{}'; prior jsonb;
 ids text[]:=array['como-nuevo','listo-para-entregar','negociable','precio-fijo','venta-rapida'];
begin
 perform public.staff_require('team');
 if jsonb_typeof(p_settings) is distinct from 'object'
  or p_settings-array['enabled','sizes','items']<>'{}'::jsonb
  or jsonb_typeof(p_settings->'enabled') is distinct from 'boolean'
  or jsonb_typeof(p_settings->'sizes') is distinct from 'object'
  or (p_settings->'sizes')-array['small','medium']<>'{}'::jsonb
  or jsonb_typeof(p_settings#>'{sizes,small}') is distinct from 'boolean'
  or jsonb_typeof(p_settings#>'{sizes,medium}') is distinct from 'boolean'
  or jsonb_typeof(p_settings->'items') is distinct from 'object'
  or (p_settings->'items')-ids<>'{}'::jsonb then raise exception 'Configuración inválida.'; end if;
 foreach k in array ids loop
  item:=p_settings#>array['items',k];
  if jsonb_typeof(item) is distinct from 'object' or item-array['enabled','featuredOnly','order']<>'{}'::jsonb
   or jsonb_typeof(item->'enabled') is distinct from 'boolean'
   or jsonb_typeof(item->'featuredOnly') is distinct from 'boolean'
   or jsonb_typeof(item->'order') is distinct from 'number'
   or coalesce(item->>'order','') !~ '^[1-5]$' then raise exception 'Sticker inválido.'; end if;
  ord:=(item->>'order')::integer;
  if ord=any(orders) then raise exception 'Orden repetido.'; end if;
  orders:=array_append(orders,ord);
 end loop;
 select settings into prior from public.publication_sticker_settings where id for update;
 update public.publication_sticker_settings set settings=p_settings where id;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'publication.stickers','Configuración de stickers',jsonb_build_object('before',prior,'after',p_settings));
 return p_settings;
end $$;
revoke all on function public.staff_save_publication_stickers(jsonb) from public,anon;
grant execute on function public.staff_save_publication_stickers(jsonb) to authenticated;

-- Extend the existing atomic insert without changing publication charges or rules.
do $$
declare d text; a text; b text;
begin
 d:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
 a:='inventory_added,cover_frame)';
 b:='end,p_article->''cover_frame'') returning * into a;';
 if (length(d)-length(replace(d,a,'')))<>length(a) or
    (length(d)-length(replace(d,b,'')))<>length(b) then
  raise exception 'La operación de publicación cambió. Revisa la integración de stickers.'; end if;
 d:=replace(d,a,'inventory_added,cover_frame,cover_sticker)');
 d:=replace(d,b,'end,p_article->''cover_frame'',nullif(p_article->''cover_sticker'',''null''::jsonb)) returning * into a;');
 execute d;
end $$;
notify pgrst,'reload schema';
commit;
