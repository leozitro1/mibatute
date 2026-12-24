begin;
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
commit;
