-- Complemento local de catálogo. Aplicar la sección inicial antes del esquema público.
create text search dictionary public.article_unaccent (template=public.unaccent,rules='unaccent');
create text search configuration public.article_search (copy=pg_catalog.simple);
alter text search configuration public.article_search
  alter mapping for asciiword,word,hword,asciihword,hword_part,hword_asciipart
  with public.article_unaccent,pg_catalog.simple;

create schema seller_transition authorization postgres;
revoke all on schema seller_transition from public;
grant usage on schema seller_transition to anon,authenticated,service_role;
create function seller_transition.offer_paused(p_mode text,p_owner uuid)
returns boolean language plpgsql stable security definer set search_path='' set plan_cache_mode=force_generic_plan as $$
begin
  return case when p_mode is distinct from 'venta' then false else
    exists(select 1 from public.seller_registration_settings where enabled and visibility_starts_at<=now())
    and not exists(select 1 from public.seller_registrations where user_id=p_owner and consent_version='seller-2026-11-10.1')
  end;
end;
$$;
alter function seller_transition.offer_paused(text,uuid) owner to postgres;
revoke all on function seller_transition.offer_paused(text,uuid) from public;
grant execute on function seller_transition.offer_paused(text,uuid) to anon,authenticated,service_role;
create function seller_transition.guard_new_reservation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.buyer_id is not null and new.buyer_id is distinct from old.buyer_id)
    or (new.comprador_id is not null and new.comprador_id is distinct from old.comprador_id)
    or (coalesce(nullif(new.estado,''),new.status,'') in ('reservado','reserved')
      and coalesce(nullif(old.estado,''),old.status,'') not in ('reservado','reserved')) then
    if seller_transition.offer_paused(new.mode,coalesce(new.owner_id,new.usuario_id)) then
      raise exception 'Esta venta no está disponible para nuevas reservas.' using errcode='P0001';
    end if;
  end if;
  return new;
end;
$$;
alter function seller_transition.guard_new_reservation() owner to postgres;
revoke all on function seller_transition.guard_new_reservation() from public,anon,authenticated,service_role;

-- AFTER_PUBLIC_SCHEMA
revoke all on schema public from public;
grant usage on schema public to public,postgres,anon,authenticated,service_role;
grant select (articulo_id,id,"position",url) on table public.articulo_imagenes to anon,authenticated;
grant select (catalog_attributes,catalog_hide_at,catalog_search_identity,catalog_search_rank_document,
  categoria,category,city,created_at,description,estado,estado_producto,id,image_url,imagen_url_principal,imagenes,
  interested_count,inventory_available,inventory_reserved,is_featured,locality,mode,owner_id,price,publication_expires_at,
  seo_slug,size_class,status,subcategoria,subcategory,tipo,title,titulo,updated_at,usuario_id)
  on table public.articulos to anon,authenticated;
grant insert (articulo_id,comentario,estrellas,reviewed_id,reviewer_id,sale_reservation_id)
  on table public.reputacion to authenticated;

create trigger capture_testing_registration after insert on auth.users for each row execute function public.capture_testing_registration();
create trigger create_profile_for_new_user after insert on auth.users for each row execute function public.create_profile_for_new_user();
create trigger guard_email_sanction before insert or update of email on auth.users for each row execute function public.guard_email_sanction();
create trigger snapshot_sale_welcome after insert on auth.users for each row execute function public.snapshot_sale_welcome();
create trigger snapshot_sale_welcome_confirmed after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function public.snapshot_sale_welcome();
create trigger validate_registration_mobile before insert on auth.users for each row execute function public.validate_registration_mobile();
create trigger zz_capture_referral_signup after insert on auth.users for each row
  when (new.raw_user_meta_data ? 'referral_token') execute function public.capture_referral_signup();
create trigger zz_confirm_referral_signup after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function public.confirm_referral_signup();

create policy chat_presence_publish on realtime.messages for insert to authenticated
  with check (extension='presence' and topic=(select realtime.topic()) and public.chat_presence_allowed(topic));
create policy chat_presence_publish_guard on realtime.messages as restrictive for insert to authenticated
  with check (topic not like 'mb:chat:%' or (extension='presence' and topic=(select realtime.topic()) and public.chat_presence_allowed(topic)));
create policy chat_presence_receive on realtime.messages for select to authenticated
  using (extension='presence' and topic=(select realtime.topic()) and public.chat_presence_allowed(topic));
create policy chat_presence_receive_guard on realtime.messages as restrictive for select to authenticated
  using (topic not like 'mb:chat:%' or (extension='presence' and topic=(select realtime.topic()) and public.chat_presence_allowed(topic)));
create policy mb_inbox_publish_guard on realtime.messages as restrictive for insert to authenticated with check (topic not like 'mb:inbox:%');
create policy mb_inbox_receive on realtime.messages for select to authenticated
  using (extension='broadcast' and topic=(select realtime.topic()) and (select auth.uid()) is not null
    and (topic='mb:inbox:all' or topic='mb:inbox:user:'||(select auth.uid())::text));
create policy mb_inbox_receive_guard on realtime.messages as restrictive for select to authenticated
  using (topic not like 'mb:inbox:%' or (extension='broadcast' and topic=(select realtime.topic())
    and (select auth.uid()) is not null and (topic='mb:inbox:all' or topic='mb:inbox:user:'||(select auth.uid())::text)));
create policy support_publish_guard on realtime.messages as restrictive for insert to authenticated with check (topic not like 'mb:support:%');
create policy support_staff_guard on realtime.messages as restrictive for select to authenticated
  using (topic not like 'mb:support:%' or (extension='broadcast' and topic=(select realtime.topic())
    and topic='mb:support:staff' and public.staff_permission('access')));
create policy support_staff_receive on realtime.messages for select to authenticated
  using (extension='broadcast' and topic=(select realtime.topic()) and topic='mb:support:staff' and public.staff_permission('access'));
create policy "Registered users read private avatars" on storage.objects for select to authenticated
  using (bucket_id='profile-photos' and (select auth.uid()) is not null and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy sponsor_media_master on storage.objects for all to authenticated
  using (bucket_id='sponsor-media' and public.staff_permission('sponsors'))
  with check (bucket_id='sponsor-media' and public.staff_permission('sponsors'));

-- Membresías existentes de la publicación administrada por Supabase.
alter publication supabase_realtime add table public.chat_messages,public.chat_pickups,public.chats,public.usuarios;

-- Permisos predeterminados observados en el catálogo de producción.
alter default privileges for role postgres in schema public
  revoke all on functions from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema public
  revoke all on tables from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema public
  grant select,references,trigger,maintain on tables to anon;
alter default privileges for role postgres in schema public
  grant insert,select,update,delete,references,trigger,maintain on tables to authenticated;
alter default privileges for role postgres in schema public
  grant truncate,references,trigger,maintain on tables to service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant usage,select on sequences to anon,authenticated;
alter default privileges for role supabase_admin in schema public
  revoke all on functions from public,postgres,anon,authenticated,service_role;
alter default privileges for role supabase_admin in schema public
  grant execute on functions to postgres,anon,authenticated,service_role;
alter default privileges for role supabase_admin in schema public
  grant all on tables to postgres,anon,authenticated,service_role;
alter default privileges for role supabase_admin in schema public
  grant all on sequences to postgres,anon,authenticated,service_role;
