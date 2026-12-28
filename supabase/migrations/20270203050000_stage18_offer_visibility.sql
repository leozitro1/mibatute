begin;
-- Evaluate catalogue visibility once even when the planner estimates very few offers.
create or replace view public.current_sale_offers with (security_barrier=true) as
with candidates as materialized (
 select article,amount from public.sale_offers where not retired and due<=statement_timestamp()
), visible as materialized (
 select id from public.seo_public_articles where availability='disponible'
)
select c.article,c.amount from candidates c join visible v on v.id=c.article;
commit;
