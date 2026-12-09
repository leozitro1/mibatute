begin;

-- Update fixed message copy. Internal settings, action IDs and audited user
-- content retain their existing values.
do $$
declare
 signature regprocedure;
 original text;
 revised text;
begin
 foreach signature in array array[
   'public.capture_market_email()'::regprocedure,
   'public.capture_credit_email()'::regprocedure,
   'public.staff_action(text,uuid,text,text,jsonb)'::regprocedure
 ] loop
   original := pg_get_functiondef(signature);
   revised := replace(replace(original, 'MiBatute', 'Mercaremate'), 'hola@mibatute.com', 'info@mercaremate.com');
   if revised is distinct from original then execute revised; end if;
 end loop;
end $$;

commit;
