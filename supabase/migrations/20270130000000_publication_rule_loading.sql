begin;
-- staff_require updates the staff session, so this RPC needs a writable transaction.
alter function public.staff_publication_rules() volatile;
notify pgrst,'reload schema';
commit;
