begin;
do $migration$
declare
  definition text:=pg_get_functiondef('public.my_rescue_applications()'::regprocedure);
  cutoff text:=$a$where usuario_id=auth.uid() and created_at>now()-interval '24 hours'$a$;
begin
  if strpos(definition,cutoff)=0 then
    if strpos(definition,$a$from public.postulaciones_rechazadas
    where usuario_id=auth.uid()$a$)>0 then return; end if;
    raise exception 'Revisar la consulta privada de postulaciones.';
  end if;
  execute replace(definition,cutoff,'where usuario_id=auth.uid()');
end;
$migration$;
notify pgrst,'reload schema';
commit;
