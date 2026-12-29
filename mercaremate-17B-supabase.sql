-- Mercaremate. Ejecutar el archivo completo una sola vez en Supabase SQL Editor.
-- Activación del panel de solicitudes y moderación de contenido 17B.2.
begin;
set local lock_timeout = '5s';
do $comprobar$
declare r record;
begin
 for r in select * from (values
  ('public.apply_for_donation(uuid,text,boolean)','a81d47d61bba7fb250309113cac3a54e'),
  ('public.canonical_article_faq(jsonb)','f3412c2e38953a1d28fc15e0c1d45652'),
  ('public.guard_article_faq()','0a0e0c8330186c8608cf9f618bd9f83d'),
  ('public.guard_donation_application()','0b78a2784558af3d6743e8d58c87fe0b'),
  ('public.guard_publication_text()','58e87746548db8adb458daf035736b0a'),
  ('public.guard_purchase_request()','7beb1afdea4468efa74c4e025228afb1'),
  ('public.owner_save_article_photo_order(uuid,uuid[],jsonb)','1cafcdeececddf81cc5b010c54642bf2'),
  ('public.publication_match_key(text)','8c970303de239b7c2b2ed7ddd559e05f'),
  ('public.publication_text_fold(text)','c1c0af8353aaf3e650065e2fad5e769a'),
  ('public.publication_text_problem(text)','e093ca9a50c8e1915e5c330e768bb4b8'),
  ('public.publish_article_with_credit(jsonb,uuid,boolean,boolean)','235ea9716fd847a9434e2b61471e9437'),
  ('public.publish_article_with_credit(jsonb,uuid,boolean)','864cf356c039e68bcb836aaefbb86f1b'),
  ('public.purchase_message_issue(text)','6b9a37e0f7ac2d9932ce3a066eecb9cd'),
  ('public.request_sale_purchase(uuid,integer,numeric,text)','21913f884600ea0cee288442c013a1b6'),
  ('public.request_sale_purchase(uuid,integer,numeric)','bbb6131b2c74ba3197f5c20c8afee814'),
  ('public.staff_edit_article(uuid,text,text,jsonb,text,text,text,jsonb)','24326d99482bc2b1d783ccfb602ee0e8'),
  ('public.staff_edit_article(uuid,text,text,jsonb,text,text,text)','f1a6c30d6501ac43dc8e8574d1907c40'),
  ('public.staff_queue(text,text,integer,jsonb)','8285634c1be6207e022262dae8bb7d69'),
  ('public.staff_require(text)','005b50ecc25d2c0fbfb958a7c533dfca'),
  ('public.staff_save_publication_rule(uuid,text,boolean,timestamp with time zone)','ff5fe6d27f89e73db0b6ad4c4dc899e9')
 ) as prev(firma,huella) loop
  if md5(pg_get_functiondef(to_regprocedure(r.firma))) is distinct from r.huella then
   raise exception 'La definición cambió desde la verificación. Revisar %',r.firma;
  end if;
 end loop;
end $comprobar$;

-- 20270201040000_staff_purchase_request_messages.sql


create function public.staff_purchase_request_messages(p_article uuid,p_reason text,p_page integer default 1,p_snapshot timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare reason text:=btrim(coalesce(p_reason,'')); page integer:=greatest(1,least(coalesce(p_page,1),500));
 snapshot timestamptz:=least(coalesce(p_snapshot,statement_timestamp()),statement_timestamp()); rows jsonb; total integer;
begin
 perform public.staff_require('chat_audit');
 if char_length(reason) not between 8 and 500 then raise exception 'Indica un motivo de revisión de 8 a 500 caracteres.';end if;
 if not exists(select 1 from public.articulos where id=p_article and mode='venta') then raise exception 'La publicación de venta no existe.';end if;
 select count(*) into total from public.chats c where c.articulo_id=p_article and c.purchase_request is not null
  and coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at)<=snapshot;
 page:=least(page,greatest(1,ceil(total/20.0)::integer));
 select coalesce(jsonb_agg(to_jsonb(r) order by r.requested_at desc,r.id desc),'[]') into rows from (
  select c.id,coalesce(u.nombre,'Interesado') as buyer_name,c.purchase_request->>'message' as message,
   coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at) as requested_at,
   case when c.purchase_request->>'outcome'='pending' and (c.purchase_request->>'expires_at')::timestamptz<=statement_timestamp() then 'expired'
    else c.purchase_request->>'outcome' end as outcome
  from public.chats c left join public.usuarios_publicos u on u.id=c.buyer_id
  where c.articulo_id=p_article and c.purchase_request is not null
   and coalesce((c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.created_at)<=snapshot
  order by requested_at desc,c.id desc limit 20 offset (page-1)*20
 ) r;
 insert into public.staff_audit(actor_id,action,target_id,reason,changes)
 values(auth.uid(),'chat.audit',p_article,reason,jsonb_build_object('kind','purchase_requests','page',page,'snapshot',snapshot,'returned',jsonb_array_length(rows)));
 return jsonb_build_object('rows',rows,'total',total,'page',page,'pageCount',greatest(1,ceil(total/20.0)::integer),'snapshot',snapshot);
end $$;
revoke all on function public.staff_purchase_request_messages(uuid,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.staff_purchase_request_messages(uuid,text,integer,timestamptz) to authenticated;


-- 20270201050000_staff_purchase_request_filter.sql


do $$
declare definition text:=pg_get_functiondef('public.staff_queue(text,text,integer,jsonb)'::regprocedure);
 anchor text:='and (coalesce(p_filters->>''chat'','''')='''' or';
 filter text:=$filter$and (coalesce(p_filters->>'purchase_requests','')='' or (a.mode='venta' and exists (
  select 1 from public.chats request where request.articulo_id=a.id and request.purchase_request is not null
   and (p_filters->>'purchase_requests'='any'
    or (p_filters->>'purchase_requests'='pending' and request.status='pending' and request.purchase_request->>'outcome'='pending'
        and (request.purchase_request->>'expires_at')::timestamptz>statement_timestamp())
    or (p_filters->>'purchase_requests'='message' and nullif(btrim(request.purchase_request->>'message'),'') is not null))
 )))
 $filter$;
begin
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>2 then
  raise exception 'Revisar los filtros de publicaciones del panel administrativo.';
 end if;
 execute replace(definition,anchor,filter||anchor);
end $$;


-- 20270202000000_stage17b_content_policy.sql

-- 17B.1. Keep location references, taxonomy attributes and private conversations out of this policy.
create function public.content_digits_17b(t text) returns text
language plpgsql immutable set search_path='' as $$
declare w text; i integer:=0;
begin
 if t ~ '\m(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\M' then
  foreach w in array string_to_array('cero uno dos tres cuatro cinco seis siete ocho nueve',' ') loop
   t:=regexp_replace(t,'\m'||w||'\M',i::text,'g'); i:=i+1;
  end loop;
 end if;
 return t;
end $$;

create function public.content_address_17b(t text) returns text
language sql immutable set search_path='' as $$
 select regexp_replace(regexp_replace(regexp_replace(translate(t,'()[]','    '),'\m(arr[o0]ba|at)\M','@','g'),'\m(punto|dot)\M','.','g'),'\s*([@.])\s*','\1','g')
$$;

create function public.content_reason_17b(raw text, scope text) returns text
language plpgsql stable security definer set search_path='' as $$
declare t text:=replace(public.publication_text_fold(raw),chr(173),'');
 part text; mail text; social text; n text; candidate text; digits text; ctx text; contact boolean;
 pos integer; cursor_at integer:=1; pending boolean:=false; words text;
begin
 if t='' then return 'limpio'; end if;
 for part in select m[1] from regexp_matches(t,'(\m(?:[a-z][. *_-]+){2,}[a-z]\M)','g') m loop
  t:=replace(t,part,regexp_replace(part,'[. *_-]','','g'));
 end loop;
 mail:=public.content_address_17b(regexp_replace(t,'\.\s+me\M','; me','g'));
 if mail ~ '[a-z0-9_%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\y' then return 'correo';end if;
 if mail ~ '\y(?:https?://|www\.)\S|\y[a-z0-9-]+\.(?:com|co|net|org|io|me|link|app|xyz|site|online|es|info|ly|dev|shop|store|biz|cc|tv|gg|cloud|tech|pro|mx|us|cl|ar|pe|gl|be|to|top|pages|web|digital|lat|eu|uk|ai)\y' then return 'enlace';end if;
 if t ~ '(?:^|[\s(])@[a-z0-9_]' then return 'usuario';end if;
 social:=translate(t,'431057','aeiost');
 if social ~ '\y(?:(?:whats?\s*app|wasap|guasap|wsp|wpp|telegram|instagram|insta|facebook|tiktok|twitter|discord|linkedin|snapchat|ig|fb|messenger|signal)\s*[:@/]\s*[a-z0-9]|(?:whats?\s*app|wasap|guasap|wsp|wpp|telegram|instagram|insta|facebook|tiktok|twitter|discord|linkedin|snapchat|ig|fb|messenger|signal)\s+(?:usuario|perfil|es mi|al numero)\y|(?:mi|buscame|sigueme|agregame|contactame|escribeme|hablame|llamame|mandame|hablemos|contacto|mensaje|escribe|escribir|envia|envio fotos|te paso|te escribo|pasame|pasemos|hablamos)(?:\s+(?:por|a|al|en|mi|tu|el|un|mensaje)){0,3}\s+(?:whats?\s*app|wasap|guasap|wsp|wpp|telegram|instagram|insta|facebook|tiktok|twitter|discord|linkedin|snapchat|ig|fb|messenger|signal)\y)' then return 'red';end if;
 if social ~ '\y(?:negociemos|negociar|paguemos|pagar|paga|comprame|compra|hablemos|hablar|arreglemos|hagamos el trato|cerremos|vendeme|te vendo|te pago)\s+(?:directamente\s+)?(?:por fuera|fuera de (?:mercaremate|la plataforma|la pagina|la app)|sin intermediarios)\y' then return 'externo';end if;
 pending:=t ~ '\m(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(\s+(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci[a-z]+|veinti[a-z]+|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)){3,}\M';
 n:=public.content_digits_17b(t);
 for candidate in select m[1] from regexp_matches(n,'((?<![a-z0-9])\+?[0-9](?:[^a-z0-9]{0,8}[0-9]){6,14}(?![a-z0-9]))','g') m loop
  pos:=cursor_at+strpos(substr(n,cursor_at),candidate)-1;
  cursor_at:=pos+length(candidate);
  digits:=regexp_replace(candidate,'[^0-9]','','g');
  ctx:=right(left(n,pos-1),55);
  contact:=ctx ~ '\y(?:tel|telefono|cel|celular|movil|llamame|llamar|whatsapp|wsp|contacto|escribeme|marcame|mi numero|fijo|comunicate)\y';
  if not contact and (ctx ~ '(?:\y(?:serie|serial|sku|modelo|ref|referencia|precio|valor|cop|codigo|ean|cantidad|medida|dimensiones|fecha|peso|capacidad)|\$)\s*(?:es|de|no)?[\s:#.$-]*$' or substr(n,cursor_at) ~ '^\s*(pesos|cop|unidades|mm|cm|kg|gb|hz)\M') then continue;end if;
  if digits ~ '^(57)?(3[0-9]{9}|60[1245678][0-9]{7})$' or (candidate ~ '^(\+|00)' and length(digits)>=8) or contact then return 'telefono';end if;
  if length(digits)>=10 and candidate ~ '[\s*#-]' then pending:=true;end if;
 end loop;
 if scope='donacion' and regexp_replace(public.publication_match_key(replace(raw,chr(173),'')),'\mhp\s+(laserjet|pavilion|deskjet)\M','','g') ~ '\y(?:hp|hpta|hijueputa|marica|maricon|gonorrea|pirobo|perra|puta|mierda|verga)\y' then return 'insulto';end if;
 if scope in ('publicacion','faq') then
  words:=' '||public.publication_match_key(replace(raw,chr(173),''))||' ';
  if exists(select from public.publication_text_rules r where active and strpos(words,' '||r.term_key||' ')>0) then return 'termino';end if;
 end if;
 if pending or t ~ '\y(?:pasame tu numero|dame tu telefono|por interno te doy mi numero|te paso mi numero|escribeme por privado fuera|buscame en redes|hablamos por otro medio|te dejo mi contacto|mi numero es|contactame fuera|mi correo es|mi usuario es|mi numero de contacto)\y' then return 'duda';end if;
 return 'limpio';
end $$;

create function public.classify_content_17b(raw text,scope text) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('version','17B.1','motivo',reason,'estado',case reason when 'limpio' then 'permitido'
 when 'duda' then 'requiere_revision' else 'bloqueado' end)
 from public.content_reason_17b(raw,scope) reason
$$;

create function public.content_issue_17b(raw text,scope text) returns text
language sql stable set search_path='' as $$
 select case public.content_reason_17b(raw,scope)
 when 'limpio' then null
 when 'duda' then 'No pudimos verificar este texto. Reformúlalo sin referencias de contacto externo.'
 when 'termino' then 'El texto contiene una palabra o frase no permitida. Corrígelo antes de publicar.'
 when 'insulto' then 'Evita el lenguaje ofensivo en tu justificación.'
 else 'No incluyas datos de contacto, correos, enlaces ni invitaciones a negociar fuera de Mercaremate.' end
$$;

create or replace function public.purchase_message_issue(p_message text) returns text
language sql stable security definer set search_path='' as $$
 select case when char_length(p_message)>200 then 'El mensaje debe tener máximo 200 caracteres.'
 else public.content_issue_17b(p_message,'compra') end
$$;

create function public.guard_application_text_17b() returns trigger
language plpgsql security definer set search_path='' as $$
declare issue text; v text;
begin
 if tg_table_name='postulaciones' then
  if tg_op='UPDATE' and new.justificacion is not distinct from old.justificacion then return new; end if;
  v:=btrim(coalesce(new.justificacion,''));
  if length(v) not between 10 and 140 then raise exception 'La justificación debe tener entre 10 y 140 caracteres.' using errcode='23514';end if;
  issue:=public.content_issue_17b(v,'donacion');
  if issue is not null then raise exception 'Justificación: %',issue using errcode='23514';end if;
 else
  if tg_op='UPDATE' and new.purchase_request->'message' is not distinct from old.purchase_request->'message' then return new; end if;
  if jsonb_typeof(new.purchase_request->'message') not in ('string','null') then raise exception 'Mensaje de compra inválido.' using errcode='23514'; end if;
  issue:=public.purchase_message_issue(new.purchase_request->>'message');
  if issue is not null then raise exception 'Mensaje de compra: %',issue using errcode='23514';end if;
 end if;
 return new;
end $$;
create trigger aaa_content_donation before insert or update of justificacion on public.postulaciones
 for each row execute function public.guard_application_text_17b();
create trigger aaa_content_purchase before insert or update of purchase_request on public.chats
 for each row when (new.purchase_request->>'message' is not null) execute function public.guard_application_text_17b();

-- Require the authoritative entry points before relaxing the old staff-only filter.
do $preflight$
begin
 if (select count(*) from pg_trigger where tgenabled in ('O','A') and
   ((tgrelid='public.articulos'::regclass and tgfoid in ('public.guard_publication_text()'::regprocedure,'public.guard_article_faq()'::regprocedure))
    or (tgrelid='public.chats'::regclass and tgfoid='public.guard_purchase_request()'::regprocedure)))<>3
    or to_regprocedure('public.apply_for_donation(uuid,text,boolean)') is null
    or to_regprocedure('public.request_sale_purchase(uuid,integer,numeric)') is null
    or strpos(pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric,text)'::regprocedure),'public.purchase_message_issue(')=0
 then raise exception '17B: faltan controles o firmas de la etapa anterior';end if;
end $preflight$;

-- Change only the text checks. Abort on schema drift instead of replacing unrelated guards.
do $patch$
declare original text; revised text; legacy_filter text:=$old$contact_text:=translate(lower(v_title||' '||v_description),'áéíóúüñ','aeiouun');
  if contact_text ~ '@[a-z0-9]|https?://|www[.]|wa[.]me|wa[.]link|t[.]me/|whats[ ]*app|wasap|wsp|facebook|instagram|telegram|correo|e-mail|email|gmail|hotmail|outlook|llamame|escribeme|contactame'
    or contact_text ~ '[0-9]([[:space:]().+-]*[0-9]){6,}'
    or contact_text ~ '\m(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)([[:space:]]+(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)){3,}\M' then
    raise exception 'Retira telefonos, correos y formas de contacto externo del titulo y la descripcion.';
  end if;$old$;
begin
 original:=pg_get_functiondef('public.guard_publication_text()'::regprocedure);
 revised:=replace(original,'problem:=public.publication_text_problem(value);',$body$
  if field='location_reference' then problem:=public.publication_text_problem(value);
  elsif length(value)>4000 then problem:='La descripción admite hasta 4.000 caracteres.';
  else
   problem:=public.content_issue_17b(value,'publicacion');
   if problem is not null then problem:=case when field in ('title','titulo') then 'Título: ' else 'Descripción: ' end||problem;end if;
  end if;$body$);
 if original=revised then raise exception 'Revisar guard_publication_text';end if;
 execute revised;
 original:=pg_get_functiondef('public.canonical_article_faq(jsonb)'::regprocedure);
 revised:=replace(original,'issue:=public.publication_text_problem(value);','issue:=public.content_issue_17b(value,''faq'');');
 if original=revised then raise exception 'Revisar canonical_article_faq';end if;
 execute revised;
 -- Reuse structural validation and only scan modified FAQ fields.
 revised:=replace(revised,'canonical_article_faq(p_faq jsonb)','canonical_article_faq(p_faq jsonb, previous jsonb)');
 revised:=replace(revised,'folded:=public.publication_text_fold(value);',$skip$
   if value is not distinct from previous->(position-1)->>(case when value=question then 'question' else 'answer' end)
     and question<>answer then continue;end if;
   folded:=public.publication_text_fold(value);$skip$);
 if strpos(revised,'previous jsonb')=0 or strpos(revised,'previous->')=0 then raise exception 'Revisar contrato FAQ';end if;
 execute revised;
 original:=pg_get_functiondef('public.staff_edit_article(uuid,text,text,jsonb,text,text,text,jsonb)'::regprocedure);
 if strpos(original,legacy_filter)=0 or strpos(original,'update public.articulos set title=v_title,description=v_description,faq=revised_faq')=0
 or strpos(original,'public.canonical_article_faq(p_faq)')=0 then raise exception 'Revisar contrato de edición administrativa';end if;
 -- Article triggers enforce the same policy on staff writes before any notification.
 revised:=replace(original,legacy_filter,'');
 execute replace(revised,'public.canonical_article_faq(p_faq)','public.canonical_article_faq(p_faq,original.faq)');
end $patch$;

revoke all on function public.canonical_article_faq(jsonb,jsonb) from public,anon,authenticated,service_role;
create or replace function public.guard_article_faq() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.faq is not distinct from old.faq then return new;end if;
 new.faq:=public.canonical_article_faq(new.faq,case when tg_op='UPDATE' then old.faq end);
 return new;
end $$;

create function public.guard_split_contact_17b() returns trigger
language plpgsql security definer set search_path='' as $$
declare a jsonb; b jsonb; parts text[]; prior text[]; inputs text[]:='{}'; i int; j int;
 tail text; head text; joined text; mail boolean;
begin

 a:=to_jsonb(new); b:=case when tg_op='UPDATE' then to_jsonb(old) else '{}'::jsonb end;
 parts:=array[a->>'title',a->>'description',a->>'titulo',a->>'descripcion'];
 prior:=array[b->>'title',b->>'description',b->>'titulo',b->>'descripcion'];
 for i in 0..jsonb_array_length(new.faq)-1 loop
  parts:=parts||array[new.faq->i->>'question',new.faq->i->>'answer'];
  prior:=prior||array[b->'faq'->i->>'question',b->'faq'->i->>'answer'];
 end loop;
 for i in 1..cardinality(parts) loop
  inputs[i]:=btrim(public.content_digits_17b(public.content_address_17b(public.publication_text_fold(parts[i]))));
 end loop;
 for i in 1..cardinality(parts) loop
  tail:=(regexp_match(inputs[i],'(?:^|[^a-z0-9])([0-9](?:[^a-z0-9]{0,6}[0-9]){0,9})[^a-z0-9]{0,4}$'))[1];
  mail:=inputs[i] ~ '(?:[a-z0-9_%+-]+@(?:[a-z0-9-]+\.?)?|\y[a-z0-9-]+\.)$';
  if tail is null and not mail then continue;end if;
  for j in 1..cardinality(parts) loop
   if i=j or inputs[j]='' or (parts[i] is not distinct from prior[i] and parts[j] is not distinct from prior[j]) then continue;end if;
   head:=(regexp_match(inputs[j],'^[^a-z0-9]{0,4}([0-9](?:[^a-z0-9]{0,6}[0-9]){0,9})(?![a-z0-9])'))[1];
   joined:=right(inputs[i],60)||left(inputs[j],60);
   if regexp_replace(tail||head,'[^0-9]','','g') ~ '^(57)?(3[0-9]{9}|60[1245678][0-9]{7})$'
    or (mail and (joined ~ '[a-z0-9_%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\y' or joined ~ '\y(?:https?://|www\.)\S|\y[a-z0-9-]+\.(?:com|co|net|org|io|me|link|app|xyz|site|online|es|info|ly|dev|shop|store|biz|cc|tv|gg|cloud|tech|pro|mx|us|cl|ar|pe|gl|be|to|top|pages|web|digital|lat|eu|uk|ai)\y')) then
    raise exception 'Revisa el título, la descripción y las preguntas. No repartas datos de contacto entre campos.' using errcode='23514';
   end if;
  end loop;
 end loop;
 return new;
end $$;
create trigger zz_check_split_contact before insert on public.articulos
 for each row execute function public.guard_split_contact_17b();
do $alias$
declare extra text:='';
begin
 if exists(select from pg_attribute where attrelid='public.articulos'::regclass and attname='descripcion' and not attisdropped) then
  extra:=' or new.descripcion is distinct from old.descripcion';
 end if;
 execute 'create trigger zz_check_split_edit before update on public.articulos for each row
 when ((new.title,new.titulo,new.description,new.faq) is distinct from (old.title,old.titulo,old.description,old.faq)'||extra||')
 execute function public.guard_split_contact_17b()';
end $alias$;

revoke all on function public.content_digits_17b(text),public.content_address_17b(text),
 public.content_reason_17b(text,text),public.classify_content_17b(text,text),public.content_issue_17b(text,text),
 public.guard_application_text_17b(),public.guard_split_contact_17b(),public.purchase_message_issue(text)
 from public,anon,authenticated,service_role;

-- 20270202010000_stage17b_indirect_contact.sql

-- Extend the installed 17B classifier. Stop if the previous contract differs.
do $patch$
declare
 base text:=pg_get_functiondef('public.content_reason_17b(text,text)'::regprocedure);
 anchor text:=$a$social:=translate(t,'431057','aeiost');$a$;
 classifier text:=pg_get_functiondef('public.classify_content_17b(text,text)'::regprocedure);
begin
 if strpos(base,anchor)=0 or strpos(classifier,'17B.1')=0 then
  raise exception 'Se necesita la política de contenido 17B.1';
 end if;
 execute replace(base,anchor,anchor||$rule$
 if regexp_replace(regexp_replace(social,'\yno\s+(?:me\s+)?[a-z]+\y',' ','g'),'[\s,.:;!¡¿?_-]+',' ','g')
    ~ '\y(?:buscame|busqueme|escribeme|escribame|escribenos|escribanme|contactame|contacteme|contactanos|agregame|agregueme|sigueme|hablame|hablemos|hablamos|llamame|mandame|enviame|te escribo|nos vemos|nos hablamos|pasemos|negociemos|coordinemos)(?: (?:un mensaje|las fotos|mejor|directamente|por privado))? (?:en|por|a|via|usando) (?:la |el )?(?:(?:aplicacion|app|red|chat) (?:verde|del (?:avioncito|avion|avioncito de papel))|del avioncito)\y' then return 'externo';end if;
$rule$);
 execute replace(classifier,'17B.1','17B.2');
end $patch$;

do $validar$
declare modulo text;
begin
 foreach modulo in array array['publicacion','faq','donacion','compra'] loop
  if public.classify_content_17b('Búsqueme por la aplicación verde',modulo)->>'estado' is distinct from 'bloqueado'
  or public.classify_content_17b('Nos vemos en la red del avioncito',modulo)->>'estado' is distinct from 'bloqueado'
  or public.classify_content_17b('Guía de la aplicación verde',modulo)->>'estado' is distinct from 'permitido'
  or public.classify_content_17b('Te paso mi número',modulo)->>'estado' is distinct from 'requiere_revision'
  then raise exception 'Error de verificación del módulo %',modulo;end if;
 end loop;
 if (select count(*) from pg_trigger where tgenabled in ('O','A') and
 ((tgrelid='public.articulos'::regclass and tgname in ('zz_check_split_contact','zz_check_split_edit'))
 or (tgrelid='public.postulaciones'::regclass and tgname='aaa_content_donation')
 or (tgrelid='public.chats'::regclass and tgname='aaa_content_purchase')))<>4
 or has_function_privilege('anon','public.staff_purchase_request_messages(uuid,text,integer,timestamptz)','execute')
 or not has_function_privilege('authenticated','public.staff_purchase_request_messages(uuid,text,integer,timestamptz)','execute')
 or strpos(pg_get_functiondef('public.staff_queue(text,text,integer,jsonb)'::regprocedure),'purchase_requests')=0
 then raise exception 'Revisar disparadores y permisos de solicitudes';end if;
end $validar$;
notify pgrst,'reload schema';
commit;
select public.classify_content_17b('Compatible con la aplicación verde','publicacion')->>'version' as politica,
  strpos(pg_get_functiondef('public.staff_queue(text,text,integer,jsonb)'::regprocedure),'purchase_requests')>0 as filtro_solicitudes,
  to_regprocedure('public.staff_purchase_request_messages(uuid,text,integer,timestamptz)') is not null as supervision,
  (select count(*) from pg_trigger where tgenabled in ('O','A') and tgname in ('aaa_content_donation','aaa_content_purchase','zz_check_split_contact','zz_check_split_edit')) as disparadores;
