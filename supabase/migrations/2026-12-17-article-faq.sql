begin;

alter table public.articulos
 add column faq jsonb not null default '[]'::jsonb,
 add constraint article_faq_array_limit check
  (case when jsonb_typeof(faq)='array' then jsonb_array_length(faq)<=5 else false end);

create function public.canonical_article_faq(p_faq jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 entry jsonb; position integer:=0; question text; answer text; value text; folded text;
 issue text; question_key text; keys text[]:='{}'; result jsonb:='[]';
begin
 if jsonb_typeof(p_faq) is distinct from 'array' then
  raise exception 'Las preguntas frecuentes deben ser una lista.' using errcode='23514';
 end if;
 if jsonb_array_length(p_faq)>5 then
  raise exception 'Puedes agregar hasta cinco preguntas frecuentes.' using errcode='23514';
 end if;
 for entry in select item from jsonb_array_elements(p_faq) as pairs(item) loop
  position:=position+1;
  if jsonb_typeof(entry) is distinct from 'object'
     or jsonb_typeof(entry->'question') is distinct from 'string'
     or jsonb_typeof(entry->'answer') is distinct from 'string' then
   raise exception 'Pregunta %: completa la pregunta y su respuesta.',position using errcode='23514';
  end if;
  if entry-array['question','answer']<>'{}'::jsonb then
   raise exception 'Pregunta %: solo se admite la pregunta y su respuesta.',position using errcode='23514';
  end if;
  question:=regexp_replace(entry->>'question','^[[:space:]]+|[[:space:]]+$','','g');
  answer:=regexp_replace(entry->>'answer','^[[:space:]]+|[[:space:]]+$','','g');
  question_key:=regexp_replace(public.publication_text_fold(question),'[[:space:]¿?]+','','g');
  if question_key='' or regexp_replace(public.publication_text_fold(answer),'[[:space:]]','','g')='' then
   raise exception 'Pregunta %: completa la pregunta y su respuesta, o elimínala.',position using errcode='23514';
  end if;
  if length(question)>160 or length(answer)>600 then
   raise exception 'Pregunta %: usa hasta 160 caracteres en la pregunta y 600 en la respuesta.',position using errcode='23514';
  end if;
  if question_key=any(keys) then
   raise exception 'Pregunta %: esta pregunta ya está agregada.',position using errcode='23514';
  end if;
  keys:=array_append(keys,question_key);
  foreach value in array array[question,answer] loop
   folded:=public.publication_text_fold(value);
   if folded ~ '\m(calle|carrera|avenida|diagonal|transversal|cra\.?|cll?\.?|av\.?|dg\.?|tv\.?)\s+[0-9]+[a-z]?(\s*(bis|norte|sur|este|oeste))*\s*(#\s*[0-9]|n(o|ro|umero)?[.°º]?\s*[0-9]|[0-9]+\s*[-–]\s*[0-9])'
    or folded ~ '\m(apto\.?|apartamento|casa|torre|bloque|interior|porteria)\s*#?\s*[0-9]+[a-z]?\M'
    or folded ~ '[+-]?[0-9]{1,3}\.[0-9]{3,}\s*[,;]\s*[+-]?[0-9]{1,3}\.[0-9]{3,}' then
    raise exception 'Pregunta %: usa una ubicación general. Comparte direcciones exactas solo por el chat.',position using errcode='23514';
   end if;
   issue:=public.publication_text_problem(value);
   if issue is not null then
    raise exception 'Pregunta %: %',position,replace(issue,
      'Corrige el título o la descripción y usa el chat interno','Usa el chat interno') using errcode='23514';
   end if;
  end loop;
  result:=result||jsonb_build_array(jsonb_build_object('question',question,'answer',answer));
 end loop;
 return result;
end;
$$;

create function public.guard_article_faq() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.faq is not distinct from old.faq then return new; end if;
 new.faq:=public.canonical_article_faq(new.faq);
 return new;
end;
$$;
revoke all on function public.canonical_article_faq(jsonb),public.guard_article_faq() from public,anon,authenticated;
create trigger article_faq_validate before insert or update of faq on public.articulos
 for each row execute function public.guard_article_faq();

-- Reuse current commercial, ownership and visibility definitions without changing signatures.
do $$
declare original text; definition text;
begin
 original:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
 definition:=replace(original,'is_featured,catalog_attributes,inventory_added)','is_featured,catalog_attributes,faq,inventory_added)');
 definition:=replace(definition,$old$coalesce(p_article->'catalog_attributes','{}'::jsonb),case$old$,
  $new$coalesce(p_article->'catalog_attributes','{}'::jsonb),coalesce(p_article->'faq','[]'::jsonb),case$new$);
 if strpos(definition,'catalog_attributes,faq,inventory_added')=0 or strpos(definition,'p_article->''faq''')=0 then
  raise exception 'Cambió el RPC de publicación.';
 end if;
 execute definition;

 original:=pg_get_functiondef('public.owner_save_article_photo_order(uuid,uuid[],jsonb)'::regprocedure);
 definition:=replace(original,'   catalog_attributes=',$new$   faq=case when p_fields ? 'faq' then p_fields->'faq' else a.faq end,
   catalog_attributes=$new$);
 definition:=replace(definition,$old$   titulo=case when p_fields is null then a.titulo else trim(p_fields->>'title') end,$old$,
  $new$   titulo=case when p_fields is null or (a.inventory_cycle is not null and trim(p_fields->>'title')=a.title)
     then a.titulo else trim(p_fields->>'title') end,$new$);
 if strpos(definition,'then p_fields->''faq''')=0 or strpos(definition,'a.inventory_cycle is not null and trim')=0 then
  raise exception 'Cambió el guardado con orden de fotos.';
 end if;
 execute definition;

 original:=pg_get_functiondef('public.guard_interested_article_edit()'::regprocedure);
 definition:=replace(original,'''imagenes'',''created_at'']','''imagenes'',''created_at'',''faq'']');
 definition:=replace(definition,' if exists(select',$new$ if new.faq is distinct from old.faq and old.status not in ('disponible','pausado') then
  raise exception 'Solo puedes editar preguntas de una publicación disponible o pausada.';
 end if;
 if exists(select$new$);
 if strpos(definition,'''created_at'',''faq''')=0 or strpos(definition,'new.faq is distinct')=0 then
  raise exception 'Cambió el bloqueo de edición.';
 end if;
 execute definition;

 -- The shared private projection also feeds bulk purchases and applications.
 original:=pg_get_functiondef('public.market_private_article(uuid)'::regprocedure);
 definition:=replace(original,'then to_jsonb(a)||','then (to_jsonb(a)-''faq'')||');
 if definition=original then raise exception 'Cambió la proyección privada.';end if;
 execute definition;

 original:=pg_get_functiondef('public.seo_article(uuid)'::regprocedure);
 definition:=replace(original,' jsonb_build_object(''categoryId'',',' jsonb_build_object(''faq'',r.faq,''categoryId'',');
 if definition=original then raise exception 'Cambió la ficha SEO.';end if;
 execute definition;

 -- Broadcast only the already-public invalidation ID, never question or answer text.
 original:=pg_get_functiondef('public.market_catalog_signal()'::regprocedure);
 definition:=replace(original,'then return new; end if;',
  'and r->''faq'' is not distinct from prior->''faq'' then return new; end if;');
 if definition=original then raise exception 'Cambió la invalidación del catálogo.';end if;
 execute definition;
end;
$$;

create or replace function public.article_context(p_article_id uuid default null)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select case when p_article_id is not null
   and (auth.uid() in (a.owner_id,a.usuario_id) or public.staff_permission('moderation'))
   then s.item||jsonb_build_object('faq',a.faq) else s.item end
 from (
  select a.id,a.owner_id,a.usuario_id,case when p_article_id is not null then a.faq end as faq from public.articulos a
  where (p_article_id is not null and a.id=p_article_id)
   or (p_article_id is null and auth.uid() in (a.owner_id,a.usuario_id))
  order by a.created_at desc,a.id limit 100
 ) a cross join lateral (select public.market_private_article(a.id) as item) s
 where s.item is not null
$$;

-- Reuse the staff revision hash, permissions, transactional audit and owner notice.
do $$
declare signature regprocedure; original text; definition text;
begin
 original:=pg_get_functiondef('public.staff_article_content(uuid)'::regprocedure);
 definition:=replace(original,$old$'description',coalesce(a.description,''),'images'$old$,
  $new$'description',coalesce(a.description,''),'faq',a.faq,'images'$new$);
 if definition=original then raise exception 'Cambió el contenido de moderación.';end if;
 execute definition;

 foreach signature in array array['public.staff_article_detail(uuid)'::regprocedure,'public.staff_article_preview(uuid)'::regprocedure] loop
  original:=pg_get_functiondef(signature);
  definition:=replace(original,$old$'imagenes',content->'images','$old$,$new$'imagenes',content->'images','faq',content->'faq','$new$);
  if definition=original then raise exception 'Cambió el detalle de moderación %.',signature;end if;
  execute definition;
 end loop;

 original:=pg_get_functiondef('public.staff_edit_article(uuid,text,text,jsonb,text,text,text)'::regprocedure);
 definition:=replace(original,'p_details text DEFAULT ''''::text)','p_details text, p_faq jsonb)');
 definition:=replace(definition,'audit_reason text;','audit_reason text; revised_faq jsonb;');
 definition:=replace(definition,$old$  after_content:=jsonb_build_object('title',v_title,'description',v_description,'images',p_images);$old$,$new$
  revised_faq:=case when p_faq is null or p_faq=original.faq then original.faq else public.canonical_article_faq(p_faq) end;
  after_content:=jsonb_build_object('title',v_title,'description',v_description,'images',p_images,'faq',revised_faq);$new$);
 definition:=replace(definition,$old$  perform set_config('mibatute.staff_action','on',true);
  delete from$old$,$new$  if revised_faq is distinct from original.faq then changed_fields:=array_append(changed_fields,'preguntas frecuentes'); end if;
  perform set_config('mibatute.staff_action','on',true);
  if before_content->'images' is distinct from p_images then
  delete from$new$);
 definition:=replace(definition,$old$  update public.articulos set title=v_title,description=v_description,imagenes=images,$old$,$new$  end if;
  update public.articulos set title=v_title,description=v_description,faq=revised_faq,
    imagenes=case when before_content->'images' is distinct from p_images then images else original.imagenes end,$new$);
 definition:=replace(definition,$old$    image_url=coalesce(images[1],''),imagen_url=coalesce(images[1],''),imagen_url_principal=coalesce(images[1],'')$old$,$new$
    image_url=case when before_content->'images' is distinct from p_images then coalesce(images[1],'') else original.image_url end,
    imagen_url=case when before_content->'images' is distinct from p_images then coalesce(images[1],'') else original.imagen_url end,
    imagen_url_principal=case when before_content->'images' is distinct from p_images then coalesce(images[1],'') else original.imagen_url_principal end$new$);
 if strpos(definition,'p_details text, p_faq jsonb)')=0
    or strpos(definition,'faq=revised_faq')=0 or strpos(definition,'changed_fields,''preguntas frecuentes''')=0
    or strpos(definition,'if before_content->''images'' is distinct')=0 or strpos(definition,'else original.imagen_url_principal')=0 then
  raise exception 'Cambió el guardado de moderación.';
 end if;
 execute definition;
end;
$$;

revoke all on function public.staff_edit_article(uuid,text,text,jsonb,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.staff_edit_article(uuid,text,text,jsonb,text,text,text,jsonb) to authenticated;

create or replace function public.staff_edit_article(p_id uuid,p_title text,p_description text,p_images jsonb,
 p_version text,p_reason text,p_details text default '')
returns jsonb language sql security definer set search_path='' as $$
 select public.staff_edit_article(p_id,p_title,p_description,p_images,p_version,p_reason,p_details,null::jsonb)
$$;

-- These transactional replies update summaries, not a publication detail.
do $$
declare signature regprocedure; original text; definition text;
begin
 foreach signature in array array[
   'public.owner_republish_article(uuid)'::regprocedure,
   'public.renew_sale_article(uuid,integer,integer,boolean,integer,boolean)'::regprocedure,
   'public.feature_article(uuid)'::regprocedure,
   'public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure,
   'public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)'::regprocedure
 ] loop
  original:=pg_get_functiondef(signature);
  definition:=replace(original,$old$'article',to_jsonb(a)$old$,$new$'article',to_jsonb(a)-'faq'$new$);
  if definition=original then raise exception 'Cambió la respuesta resumida %.',signature;end if;
  execute definition;
 end loop;
end;
$$;

notify pgrst,'reload schema';
commit;
