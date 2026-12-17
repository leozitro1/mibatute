import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('el comprador no cancela una reserva aceptada y el vendedor sí puede cancelarla', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.uid',true),'')::uuid$$;
      create table public.sale_reservations(id integer primary key,buyer_id uuid,seller_id uuid,ended_at timestamptz,canceled_by uuid);
      create table public.articulos(id integer primary key,mode text,status text,buyer_id uuid);`);
    await db.exec(await readFile(new URL('../supabase/migrations/20270125000000_restrict_accepted_purchase_cancellation.sql', import.meta.url), 'utf8'));
    const buyer='77777777-7777-4777-8777-777777777771', seller='77777777-7777-4777-8777-777777777772';
    await db.query('insert into sale_reservations(id,buyer_id,seller_id) values(1,$1,$2)', [buyer,seller]);
    await db.query("insert into articulos values(1,'venta','reservado',$1)", [buyer]);
    await db.query("select set_config('request.uid',$1,false)", [buyer]);
    await assert.rejects(db.query('update sale_reservations set ended_at=now(),canceled_by=$1 where id=1',[buyer]), /comprador no puede/);
    await assert.rejects(db.exec("update articulos set status='disponible',buyer_id=null where id=1"), /comprador no puede/);
    await db.query("select set_config('request.uid',$1,false)", [seller]);
    await db.query('update sale_reservations set ended_at=now(),canceled_by=$1 where id=1',[seller]);
    await db.exec("update articulos set status='disponible',buyer_id=null where id=1");
    assert.equal((await db.query('select canceled_by from sale_reservations where id=1')).rows[0].canceled_by,seller);
  } finally {
    await db.close();
  }
});
