begin read only;
with fixture_users as (
 select id from auth.users where raw_app_meta_data->>'local_fixture'='mercaremate-stage11-local'
), fixture_articles as (
 select a.id,a.mode,a.is_featured,a.faq
 from public.articulos a join fixture_users u on u.id=a.owner_id
), fixture_chats as (
 select c.id from public.chats c join fixture_articles a on a.id=c.articulo_id
)
select (select count(*) from fixture_users) as usuarios,
       (select count(*) from fixture_articles) as publicaciones,
       (select count(*) from fixture_articles where is_featured) as destacados,
       (select count(*) from fixture_articles where mode='donacion') as donaciones,
       (select sum(jsonb_array_length(faq)) from fixture_articles) as preguntas,
       (select count(*) from fixture_chats) as conversaciones,
       (select count(*) from public.chat_messages m join fixture_chats c on c.id=m.chat_id) as mensajes,
       (select count(*) from public.article_favorites f join fixture_users u on u.id=f.user_id) as favoritos,
       (select count(*) from public.reputacion r join fixture_articles a on a.id=r.articulo_id) as calificaciones;
with fixture_owners as (
 select id, raw_app_meta_data->>'local_fixture' as fixture
 from auth.users where raw_app_meta_data->>'local_fixture'='mercaremate-stage11-local'
), owned as (
 select a.* from public.articulos a join fixture_owners o on a.owner_id=o.id
), totals as (
 select owner_id, count(*) filter(where status in ('disponible','pausado','reservado')) as active,
  count(*) filter(where mode='donacion' and status in ('disponible','pausado','reservado')) as donations
 from owned group by owner_id
)
select (select max(active) from totals) as max_activas,
       (select max(donations) from totals) as max_donaciones,
       (select max(jsonb_array_length(faq)) from owned) as max_faq,
       (select count(*) from owned where mode='venta' and (inventory_added<>
         inventory_available+inventory_reserved+inventory_sold+inventory_withdrawn
         or least(inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn)<0)) as inventarios_inconsistentes,
       (select count(*) from owned a where a.mode='venta' and
         not exists(select 1 from public.article_publication_credits p where p.article_id=a.id and p.usuario_id=a.owner_id)) as ventas_sin_recibo,
       (select count(*) from public.cupos c join fixture_owners o on c.usuario_id=o.id where saldo<0) as saldos_negativos;
rollback;
