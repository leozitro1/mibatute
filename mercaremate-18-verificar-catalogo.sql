select jsonb_build_object(
 'catalogo',pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure),
 'vista',pg_get_viewdef('public.seo_public_articles'::regclass,true),
 'favoritos',pg_get_functiondef('public.my_article_favorites()'::regprocedure)
) as definiciones;
