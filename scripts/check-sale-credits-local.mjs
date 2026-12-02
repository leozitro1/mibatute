import { execFileSync } from 'node:child_process';

const container = 'supabase_db_mibatute';
const project = execFileSync('docker', ['inspect', '--format',
  '{{index .Config.Labels "com.supabase.cli.project"}}', container], { encoding: 'utf8' }).trim();
if (project !== 'mibatute') throw new Error('La verificación requiere el contenedor local de MiBatute.');

// This fixture uses the existing local applicants and rolls back every write.
const fixture = String.raw`begin;
do $$
declare
 seller uuid; buyer uuid; item uuid;
 ids uuid[]:='{}'; price numeric; result jsonb;
 image text; draft jsonb; n int;
begin
 select image_url into strict image from public.articulos where image_url like 'http://127.0.0.1:54321/storage/v1/object/public/%' limit 1;
 select id into strict seller from auth.users where email='aspirante1@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='aspirante2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,10),(buyer,0) on conflict(usuario_id) do update set saldo=excluded.saldo;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 draft:=jsonb_build_object('mode','venta','title','Mesa de madera','description','Mesa de madera en buen estado.',
   'city','Bogotá','locality','Chapinero','category','Hogar, muebles y decoración','subcategory','Muebles','location_reference','Cerca al parque principal','imagenes',jsonb_build_array(image));
 foreach price in array array[50000,5000000,500000000] loop
   item:=gen_random_uuid();
   result:=public.publish_article_with_credit(draft||jsonb_build_object('price',price),item,false);
   if (result->>'cost')::int is distinct from 0 or (result->'article'->>'price')::numeric is distinct from price then
     raise exception 'Precio o cupo gratuito incorrecto: %',result;
   end if;
   ids:=array_append(ids,item);
 end loop;
 foreach price in array array[-1::numeric,0,'NaN'::numeric,'Infinity'::numeric] loop
   begin
     perform public.publish_article_with_credit(draft||jsonb_build_object('price',price::text),gen_random_uuid(),false);
     raise exception 'El precio inválido % fue aceptado',price;
   exception when others then
     if sqlerrm not ilike '%precio de venta%' then raise; end if;
   end;
 end loop;
 result:=public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}'::jsonb,gen_random_uuid(),false);
 if (result->>'cost')::int is distinct from 0 then raise exception 'Donación no gratuita: %',result; end if;
 item:=gen_random_uuid();
 result:=public.publish_article_with_credit(draft||'{"price":75000}'::jsonb,item,false);
 if (result->>'cost')::int is distinct from 0 then raise exception 'Falló cuarto cupo por donación: %',result; end if;
 ids:=array_append(ids,item);
 item:=gen_random_uuid();
 result:=public.publish_article_with_credit(draft||'{"price":95000}'::jsonb,item,true,true);
 if (result->'article'->>'is_featured')::boolean is distinct from true
   or (select saldo from public.cupos where usuario_id=seller)<>8 then raise exception 'Falló publicación adicional o destacado: %',result; end if;
 ids:=array_append(ids,item);
 for n in 1..5 loop
   item:=gen_random_uuid();
   result:=public.publish_article_with_credit(draft||'{"price":50000}'::jsonb,item,true);
   if result->'article'->>'id' is distinct from item::text then raise exception 'No se pudo preparar una venta: %',result; end if;
   ids:=array_append(ids,item);
 end loop;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 foreach item in array ids loop
   result:=public.transition_sale_with_credit(item,'reserve',true);
   if result->'chat'->>'status' <> 'pending' or result->'article'->>'buyer_id' <> buyer::text then raise exception 'Falló solicitud gratuita: %',result; end if;
 end loop;
 if (select saldo from public.cupos where usuario_id=buyer)<>0 or exists(select 1 from public.cupos_historial where usuario_id=buyer and cantidad<0 and created_at>=transaction_timestamp()) then
   raise exception 'El comprador pagó créditos';
 end if;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.transition_sale(ids[1],'approve_chat');
 if result->'chat'->>'status' is distinct from 'open' then raise exception 'Falló chat: %',result; end if;
 raise notice 'Precios, 10 solicitudes con saldo cero, cupos, donación, destacado y aprobación comprobados.';
end $$;
rollback;
`;
execFileSync('docker', ['exec', '-i', container, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U',
  'postgres', '-d', 'postgres', '-f', '-'], { input: fixture, stdio: ['pipe', 'inherit', 'inherit'] });
