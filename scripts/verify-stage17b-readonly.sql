-- Mercaremate 17B. Solo catálogo de PostgreSQL, sin lecturas de usuarios.
WITH funciones AS (
 SELECT p.oid,p.oid::regprocedure::text firma, p.proname,
 pg_get_functiondef(p.oid) AS ddl, p.prosecdef AS definer
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prokind='f' AND
 (p.proname IN ('apply_for_donation','request_sale_purchase','publish_article_with_credit',
 'staff_edit_article','staff_queue','staff_require','staff_purchase_request_messages',
 'canonical_article_faq','guard_article_faq','guard_publication_text','guard_purchase_request',
 'guard_donation_application','purchase_message_issue','publication_text_problem','publication_text_fold',
 'publication_match_key','staff_save_publication_rule','owner_save_article_photo_order')
 OR right(p.proname,4)='_17b')
), relaciones AS (
 SELECT oid,relname,relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('articulos','postulaciones','chats','publication_text_rules','staff_audit','usuarios_publicos')
), contratos AS (
 SELECT
 (SELECT ddl FROM funciones WHERE oid=to_regprocedure('public.staff_queue(text,text,integer,jsonb)')) cola,
 (SELECT ddl FROM funciones WHERE oid=to_regprocedure('public.staff_edit_article(uuid,text,text,jsonb,text,text,text,jsonb)')) editor,
 (SELECT ddl FROM funciones WHERE oid=to_regprocedure('public.guard_publication_text()')) texto,
 (SELECT ddl FROM funciones WHERE oid=to_regprocedure('public.canonical_article_faq(jsonb)')) faq,
 (SELECT ddl FROM funciones WHERE oid=to_regprocedure('public.request_sale_purchase(uuid,integer,numeric,text)')) compra,
 $anchor$and (coalesce(p_filters->>'chat','')='' or$anchor$ ancla
)
SELECT jsonb_build_object(
'contratos',jsonb_build_object(
 'anclas_cola',(length(cola)-length(replace(cola,ancla,'')))/length(ancla),
 'filtro_solicitudes',strpos(cola,'purchase_requests')>0,
 'editor_anterior',strpos(editor,$old$contact_text:=translate(lower(v_title||' '||v_description),'áéíóúüñ','aeiouun');
  if contact_text ~ '@[a-z0-9]|https?://|www[.]|wa[.]me|wa[.]link|t[.]me/|whats[ ]*app|wasap|wsp|facebook|instagram|telegram|correo|e-mail|email|gmail|hotmail|outlook|llamame|escribeme|contactame'
    or contact_text ~ '[0-9]([[:space:]().+-]*[0-9]){6,}'
    or contact_text ~ '\m(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)([[:space:]]+(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)){3,}\M' then
    raise exception 'Retira telefonos, correos y formas de contacto externo del titulo y la descripcion.';
  end if;$old$)>0,
 'editor_update',strpos(editor,'update public.articulos set title=v_title,description=v_description,faq=revised_faq')>0,
 'editor_faq',strpos(editor,'public.canonical_article_faq(p_faq)')>0,
 'texto',strpos(texto,'problem:=public.publication_text_problem(value);')>0,
 'faq',strpos(faq,'canonical_article_faq(p_faq jsonb)')>0 AND strpos(faq,'issue:=public.publication_text_problem(value);')>0 AND strpos(faq,'folded:=public.publication_text_fold(value);')>0,
 'compra',strpos(compra,'public.purchase_message_issue(')>0),
'funciones_firma_definer_anon_authenticated_huella',(SELECT jsonb_agg(jsonb_build_array(firma,definer,
 has_function_privilege('anon',oid,'execute'),has_function_privilege('authenticated',oid,'execute'),md5(ddl)) ORDER BY firma) FROM funciones),
'columnas',(SELECT jsonb_object_agg(relname||'.'||attname,format_type(atttypid,atttypmod)) FROM relaciones r
 JOIN pg_attribute a ON a.attrelid=r.oid AND NOT a.attisdropped AND a.attnum>0 AND
 attname IN ('id','articulo_id','owner_id','title','titulo','description','descripcion','faq','mode','justificacion','purchase_request','buyer_id','seller_id','status','created_at','nombre','active','term_key','actor_id','action','target_id','reason','changes')),
'triggers',(SELECT jsonb_agg(jsonb_build_array(tgenabled,pg_get_triggerdef(t.oid)) ORDER BY tgname)
 FROM pg_trigger t JOIN relaciones r ON r.oid=t.tgrelid WHERE NOT tgisinternal AND
 tgname ~ '(faq|purchase|application|publication_text|content|split_contact|split_edit)'),
'privilegios_tabla_rol_rls_insert_update',(SELECT jsonb_agg(jsonb_build_array(r.relname,u.rolname,r.relrowsecurity,
 has_any_column_privilege(u.oid,r.oid,'insert'),has_any_column_privilege(u.oid,r.oid,'update')) ORDER BY r.relname,u.rolname)
 FROM relaciones r CROSS JOIN pg_roles u WHERE u.rolname IN ('anon','authenticated')),
'politicas',(SELECT jsonb_agg(jsonb_build_array(tablename,policyname,roles,cmd,permissive,qual,with_check) ORDER BY tablename,policyname)
 FROM pg_policies WHERE schemaname='public' AND tablename IN (SELECT relname FROM relaciones) AND cmd IN ('INSERT','UPDATE','ALL'))
) AS resultado_17b FROM contratos;
