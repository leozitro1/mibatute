import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_FILTERS, filterProfileItems, canRateProfileArticle, hasPendingProfileRequest } from '../src/components/profileFilters.js';

const filters = changes => ({ ...DEFAULT_PROFILE_FILTERS, ...changes });
const articles = [
  { id: 'a', titulo: 'Bicicleta eléctrica', mode: 'venta', tipo: '', estado: 'reservado', created_at: '2026-09-01' },
  { id: 'b', titulo: 'Libros de regalo', mode: 'donacion', estado: 'disponible', is_featured: true, created_at: '2026-09-02' },
  { id: 'c', titulo: 'Mesa para regalar', mode: 'donacion', estado: 'reservado', ganador_id: 'buyer', created_at: '2026-09-03' },
];
const ids = rows => rows.map(row => row.id);

test('pending ratings stay pinned and rated deliveries go last for every sort', () => {
  const rows = [
    { id: 'rated', mode: 'venta', estado: 'entregado', buyer_id: 'buyer', created_at: '2026-10-01' },
    ...articles,
    { id: 'pending', mode: 'donacion', estado: 'entregado', ganador_id: 'buyer', created_at: '2026-01-01' },
  ];
  for (const sort of ['priority', 'newest', 'oldest']) {
    const ordered = ids(filterProfileItems(rows, filters({ sort }), { rated: new Set(['rated']) }));
    assert.equal(ordered[0], 'pending');
    assert.equal(ordered.at(-1), 'rated');
    const afterRating = ids(filterProfileItems(rows, filters({ sort }), { rated: new Set(['rated', 'pending']) }));
    assert.ok(afterRating.slice(-2).includes('pending'));
  }
});

test('only the recipient can have a pending rescue rating, never rejected applicants', () => {
  const gift = { id: 'gift', mode: 'donacion', estado: 'entregado', ganador_id: 'winner', owner_id: 'donor' };
  assert.equal(canRateProfileArticle(gift), true);
  assert.equal(canRateProfileArticle(gift, { rescates: true, userId: 'winner' }), true);
  assert.equal(canRateProfileArticle(gift, { rescates: true, userId: 'other' }), false);
  assert.equal(canRateProfileArticle({ ...gift, estado: 'reservado' }), false);
  const rows = [{ id: 'active', articulo: articles[0] }, { id: 'gift-row', articulo: gift }];
  assert.deepEqual(ids(filterProfileItems(rows, filters({}), { rescates: true, userId: 'winner' })), ['gift-row', 'active']);
  assert.deepEqual(ids(filterProfileItems(rows, filters({}), { rescates: true, userId: 'other' })), ['active', 'gift-row']);
});

test('combines title, type, status and featured filters without mutating input', () => {
  const before = structuredClone(articles);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ search: ' ELECTRICA ', type: 'venta', status: 'reservado' }))), ['a']);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ type: 'donacion', featured: true }))), ['b']);
  assert.deepEqual(articles, before);
});

test('requests include gifts already assigned, pending requests exclude them and sales', () => {
  const options = { posts: new Map([['a', true], ['b', true], ['c', true]]), now: Date.parse('2026-09-05T12:00:00Z') };
  assert.deepEqual(ids(filterProfileItems(articles, filters({ activity: 'requests' }), options)), ['b', 'c']);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ activity: 'pending' }), options)), ['b']);
});

test('unread messages differ from simply having a chat', () => {
  const options = { chats: new Map([['a', true], ['c', true]]), unread: new Map([['c', true]]) };
  assert.deepEqual(ids(filterProfileItems(articles, filters({ activity: 'unread' }), options)), ['c']);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ activity: 'chat' }), options)), ['c', 'a']);
});

test('uses latest status and explicit featured overrides', () => {
  const options = { overrides: new Map([['b', { estado: 'entregado', updated_at: '2026-10-01' }]]), featured: { a: true, b: false } };
  assert.deepEqual(ids(filterProfileItems(articles, filters({ status: 'entregado' }), options)), ['b']);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ featured: true }), options)), ['a']);
});

test('priority puts unread before reservations and requests; date ordering is selectable and stable', () => {
  const options = { unread: new Map([['b', true]]) };
  assert.deepEqual(ids(filterProfileItems(articles, filters({}), options)), ['b', 'c', 'a']);
  assert.deepEqual(ids(filterProfileItems(articles, filters({ sort: 'oldest' }), options)), ['a', 'b', 'c']);
  const tied = [{ id: 'x' }, { id: 'y' }];
  assert.deepEqual(ids(filterProfileItems(tied, filters({}))), ['x', 'y']);
});

test('rescue requests preserve metadata and separate pending from closed or assigned gifts', () => {
  const rows = [
    { id: 'r1', articulo: articles[1], _source: 'postulaciones' },
    { id: 'r2', articulo: articles[2], _source: 'chats', _chatId: 'chat2' },
    { id: 'r3', articulo: { ...articles[1], id: 'd' }, _source: 'chats', _chatStatus: 'closed' },
    { id: 'r4', articulo: articles[0], _source: 'compras' },
  ];
  const options = { rescates: true, now: Date.parse('2026-09-05T12:00:00Z') };
  assert.deepEqual(ids(filterProfileItems(rows, filters({ activity: 'requests' }), options)), ['r1', 'r2', 'r3']);
  const pending = filterProfileItems(rows, filters({ status: 'pendiente' }), options);
  assert.deepEqual(ids(pending), ['r1']);
  assert.equal(pending[0]._source, 'postulaciones');
  assert.deepEqual(ids(filterProfileItems(rows, filters({ activity: 'chat' }), options)), ['r2']);
});


test('pending requests stay above unread, reservations and ratings in every sort, even after reading', () => {
  const now = Date.parse('2026-11-19T12:00:00Z');
  const pending = { id: 'request', mode: 'donacion', estado: 'disponible', interested_count: 1, created_at: '2026-11-01' };
  const rows = [
    { id: 'new', mode: 'venta', estado: 'disponible', created_at: '2026-11-19' },
    { id: 'rating', mode: 'venta', estado: 'entregado', buyer_id: 'buyer', created_at: '2026-11-18' },
    { id: 'reserved', mode: 'venta', estado: 'reservado', created_at: '2026-11-18' }, pending,
  ];
  for (const sort of ['priority','newest','oldest']) {
    assert.equal(filterProfileItems(rows, filters({sort}), {now,unread:new Map([['new',true]])})[0].id,'request');
    assert.equal(filterProfileItems(rows, filters({sort}), {now})[0].id,'request');
    const resolved = filterProfileItems(rows,filters({sort}),{now,posts:new Map([['request',false]])});
    assert.equal(resolved[0].id,'rating');
  }
  assert.equal(hasPendingProfileRequest({...pending,ganador_id:'chosen'},{now}),false);
  assert.equal(hasPendingProfileRequest({...pending,estado:'pausado'},{now}),false);
  assert.equal(hasPendingProfileRequest({...pending,created_at:'2026-01-01'},{now}),false);
  assert.equal(hasPendingProfileRequest(pending,{now,posts:new Map([['request',false]]),notifications:{request:{newSolicitudes:2}}}),false);
});

test('pending purchases are pinned for seller and buyer until approved or canceled', () => {
  const article = {id:'sale',mode:'venta',estado:'reservado',buyer_id:'buyer',transaction_chat:{id:'chat',status:'pending'}};
  assert.equal(hasPendingProfileRequest(article),true);
  assert.equal(hasPendingProfileRequest({...article,transaction_chat:{status:'open'}}),false);
  assert.equal(hasPendingProfileRequest(article,{row:{_chatStatus:'pending',_chatApprovedAt:'2026-11-19'}}),false);
  assert.equal(hasPendingProfileRequest(article,{row:{_chatStatus:'closed'}}),false);
  const rows = [
    {id:'ordinary',articulo:{id:'other',mode:'donacion',estado:'disponible'}},
    {id:'purchase',articulo:article,_source:'compras',_chatStatus:'pending'},
  ];
  for(const sort of ['priority','newest','oldest'])assert.equal(filterProfileItems(rows,filters({sort}),{rescates:true})[0].id,'purchase');
});

test('a new purchase request highlights an available listing until it resolves or expires', () => {
  const now = Date.parse('2026-11-19T10:00:00Z');
  const chat = { status: 'pending', purchase_request: { outcome: 'pending', expires_at: '2026-11-20T22:00:00Z' } };
  const article = { id: 'sale', mode: 'venta', status: 'disponible', transaction_chat: chat };
  assert.equal(hasPendingProfileRequest(article, { now }), true);
  assert.deepEqual(filterProfileItems([article], filters({ activity: 'requests' }), { now }), [article]);
  assert.equal(hasPendingProfileRequest({ ...article, transaction_chat: { ...chat, status: 'open' } }, { now }), false);
  assert.equal(hasPendingProfileRequest(article, { now: Date.parse('2026-11-21T00:00:00Z') }), false);
});


test('the exhausted filter uses zero available and reserved units on current sales only', () => {
  const now = Date.parse('2026-11-20');
  const sale = { mode: 'venta', estado: 'disponible', inventory_available: 0, inventory_reserved: 0 };
  const rows = [
    { ...sale, id: 'agotada' },
    { ...sale, id: 'reservas', inventory_reserved: 1 },
    { ...sale, id: 'stock', inventory_available: 1 },
    { ...sale, id: 'sin-inventario', inventory_available: null },
    { ...sale, id: 'donacion', mode: 'donacion' },
    { ...sale, id: 'entregada', estado: 'entregado' },
    { ...sale, id: 'vencida', publication_expires_at: '2026-11-19' },
  ];
  assert.deepEqual(ids(filterProfileItems(rows, filters({ status: 'agotado' }), { now })), ['agotada']);
  assert.deepEqual(ids(filterProfileItems(rows, filters({ status: 'vencido' }), { now })), ['vencida']);
});

test('Con descuento combina ofertas vigentes con destacados y búsqueda en Mis publicaciones', () => {
  const sale = { mode: 'venta', estado: 'disponible', inventory_available: 1, title: 'Bicicleta',
    created_at: '2026-09-01', sale_offer: { active: true, amount: 90000 } };
  const rows = [
    { ...sale, id: 'active', is_featured: true },
    { ...sale, id: 'other', title: 'Mesa' },
    { ...sale, id: 'pending', sale_offer: { active: false } },
    { ...sale, id: 'retired', sale_offer: { active: true, retired: true } },
    { ...sale, id: 'paused', estado: 'pausado' },
    { ...sale, id: 'sold', inventory_available: 0 },
    { ...sale, id: 'gift', mode: 'donacion' },
  ];
  const options = { publicationAdministration: true, now: Date.parse('2026-09-15') };
  assert.deepEqual(ids(filterProfileItems(rows, filters({ discounted: true }), options)), ['active', 'other']);
  assert.deepEqual(ids(filterProfileItems(rows, filters({ discounted: true, featured: true, search: 'bicicleta' }), options)), ['active']);
  assert.equal(filterProfileItems(rows, DEFAULT_PROFILE_FILTERS, options).length, rows.length);
});
