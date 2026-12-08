import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { api } from '../server/app.mjs';

const migration = name => readFileSync(new URL(`../drizzle/${name}.sql`, import.meta.url), 'utf8');
const account = { name: 'Khách mẫu', phone: '0900000001', birthYear: '1998', consent: true };

function game(t, seedLegacy) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(migration('0001_initial'));
  seedLegacy?.(sql);
  sql.exec(migration('0002_gift_boxes'));
  const db = {
    first: (query, ...args) => sql.prepare(query).get(...args),
    all: (query, ...args) => sql.prepare(query).all(...args),
    run: (query, ...args) => sql.prepare(query).run(...args),
  };
  const env = { ADMIN_PASSWORD: 'test-only-fixture-key' };
  const send = (path, init) => api(new Request(new URL(path, 'http://localhost'), init), db, env);
  const post = (path, body) => send(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { sql, send, post };
}

test('simultaneous wheel and gift requests for one normalized phone produce one recoverable award', async t => {
  const { sql, post, send } = game(t);
  const wheel = { ...account, token: crypto.randomUUID(), mode: 'wheel' };
  const gift = { ...account, token: crypto.randomUUID(), mode: 'gift', box: 'green', phone: '+84 900 000 001' };
  const plays = [gift, wheel];
  const responses = await Promise.all(plays.map(play => post('/api/play', play)));
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const winner = responses.findIndex(r => r.ok);
  const result = await responses[winner].json();
  assert.equal(result.mode, plays[winner].mode);
  assert.match(result.code, /^NOEL-[A-F0-9]{16}$/);
  const retry = await post('/api/play', { ...plays[winner], phone: '0084900000001' });
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), result);
  const restore = await send('/api/play', { headers: { authorization: `Bearer ${plays[winner].token}` } });
  assert.deepEqual(await restore.json(), result);
  const changed = await post('/api/play', { ...plays[1 - winner], token: plays[winner].token });
  assert.equal(changed.status, 409);
  assert.deepEqual((await changed.json()).result, result);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM plays').get().n, 1);
});

test('migration preserves earlier awards, admin records and CSV identify each method and box', async t => {
  const legacyToken = crypto.randomUUID();
  const { post, send } = game(t, db => {
    db.prepare(`INSERT INTO plays (token,name,phone,birth_year,prize_id,prize_name,prize_index,claim_code,created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(legacyToken, 'Khách cũ', account.phone, 1998, 'gift-noel', 'Bộ quà Noel', 2, 'NOEL-0000000000000001', 1);
  });
  const gift = { ...account, token: crypto.randomUUID(), mode: 'gift', box: 'cream' };
  assert.equal((await post('/api/play', gift)).status, 409);
  const legacy = await send('/api/play', { headers: { authorization: 'Bearer ' + legacyToken } });
  assert.equal((await legacy.json()).mode, 'wheel');
  const award = await (await post('/api/play', { ...gift, phone: '0900000002' })).json();
  assert.equal(award.box, 'cream');
  assert.equal((await post('/api/spin', { ...account, phone: '84900000002', token: crypto.randomUUID() })).status, 409);
  assert.equal((await post('/api/spin', { ...account, phone: '0900000003', token: crypto.randomUUID() })).status, 200);
  const path = '/api/admin/vouchers.csv';
  assert.equal((await send(path)).status, 401);
  const login = await post('/api/admin/login', { password: 'test-only-fixture-key' });
  const admin = { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } };
  const { records } = await (await send('/api/admin/plays', admin)).json();
  assert.equal(records.length, 3);
  assert.equal(records.find(row => row.phone === account.phone).mode_name, 'Vòng quay');
  assert.equal(records.find(row => row.claim_code === award.code).box_name, 'Kem tuyết');
  const csv = await (await send(path + '?q=0900000002', admin)).text();
  assert.match(csv, /"Cách chơi","Hộp đã chọn"/);
  assert.match(csv, /"Mở hộp quà","Kem tuyết"/);
  assert.ok(csv.includes(award.code));
  assert.ok(!csv.includes(account.phone));
});

test('invalid mode, box and missing consent cannot use up a turn', async t => {
  const { post, sql } = game(t);
  for (const selection of [{}, { mode: 'gift' }, { mode: 'gift', box: 'unknown' }, { mode: 'wheel', box: 'red' }, { mode: 'gift', box: 'red', consent: false }]) {
    const r = await post('/api/play', { ...account, token: crypto.randomUUID(), ...selection });
    assert.equal(r.status, 422);
  }
  assert.equal(sql.prepare('SELECT count(*) AS n FROM plays').get().n, 0);
});
