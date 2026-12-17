-- Fixture exclusiva de una base PostgreSQL temporal local.
create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text default 'test@example.com');
      create table usuarios(id uuid primary key,nombre text,movil text default '3001234567',is_blocked boolean default false,bloqueado boolean default false,ban_until timestamptz);
      create table staff_accounts(user_id uuid primary key,role text,active boolean,permissions text[] default '{}');
      create table staff_audit(actor_id uuid,action text,target_id uuid,reason text,changes jsonb);
      create function staff_require(text) returns void language plpgsql as $$begin
        if current_setting('request.aal',true) is distinct from 'aal2' or not exists(select 1 from public.staff_accounts where user_id=auth.uid() and active and role='master')
          then raise exception 'Acceso no autorizado' using errcode='42501';end if;end;$$;
      create table patrocinadores(id uuid primary key default gen_random_uuid(),texto text,descripcion text,imagen_url text,enlace text,activo boolean default true,impresiones bigint default 0,clics bigint default 0,created_at timestamptz default now());
      create table market_product_categories(filter_key text primary key,active boolean);
      insert into market_product_categories values('Mascotas',true);
      create function catalog_campaign_category_matches(jsonb,text) returns boolean language sql as $$select $1 ? $2$$;
      create table email_outbox(user_id uuid,kind text check(kind in ('review')),event_key text unique);
      create table email_controls(id boolean,events jsonb);insert into email_controls values(true,'{}');
      create function queue_market_email(uuid,text,text,text,text) returns void language sql as
        $$insert into public.email_outbox values($1,$2,$3) on conflict(event_key) do nothing$$;
      create function staff_email_save(boolean,integer,jsonb,timestamptz,boolean,time,time,integer) returns jsonb
        language plpgsql as $$declare items text[]:=array['unread_digest','expiry_digest'];begin return to_jsonb(items);end;$$;
      grant usage on schema public,auth to anon,authenticated,service_role;
      insert into auth.users(id,email_confirmed_at) values('77777777-7777-4777-8777-000000000001',now()),('77777777-7777-4777-8777-000000000002',now()),('77777777-7777-4777-8777-000000000003',now());
      insert into usuarios(id,nombre) select id,'Prueba' from auth.users;
      insert into staff_accounts(user_id,role,active) values('77777777-7777-4777-8777-000000000001','master',true);
