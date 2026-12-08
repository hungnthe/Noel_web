import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { api, localDemoSessionKey, pancakeReady } from './app.mjs';
import { assetPath, assetResponse, failure, protect } from './http.mjs';

const env = { ...process.env };
delete env.SITE_ADMIN_EMAIL;
if (env.PUBLIC_ORIGIN) {
  const publicUrl = URL.parse(env.PUBLIC_ORIGIN);
  if (!publicUrl || !['http:', 'https:'].includes(publicUrl.protocol) || publicUrl.username || publicUrl.password) {
    throw new Error('PUBLIC_ORIGIN cần là địa chỉ HTTP hoặc HTTPS của website.');
  }
  env.PUBLIC_ORIGIN = publicUrl.origin;
}
const host = env.HOST || '127.0.0.1';
const port = Number(env.PORT || 3000);
const demo = (host === '127.0.0.1' || host === 'localhost') && !env.PUBLIC_ORIGIN && !env.PANCAKE_PAGE_ID;
if (!env.ADMIN_PASSWORD && demo) {
  env.ADMIN_PASSWORD = randomBytes(18).toString('base64url');
  console.log(`Mật khẩu quản trị tạm thời: ${env.ADMIN_PASSWORD}`);
}
if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 16) {
  if (!demo) throw new Error('ADMIN_PASSWORD cần ít nhất 16 ký tự.');
  env[localDemoSessionKey] = randomBytes(32).toString('base64url');
}

const dataDir = env.DATA_DIR || './data';
await mkdir(dataDir, { recursive: true });
const connection = new DatabaseSync(join(dataDir, 'noel.sqlite'));
connection.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
const migrations = new URL('../drizzle/', import.meta.url);
connection.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for (const file of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
  if (connection.prepare('SELECT 1 FROM local_migrations WHERE name = ?').get(file)) continue;
  const sql = await readFile(new URL(file, migrations), 'utf8');
  connection.exec('BEGIN IMMEDIATE');
  try {
    if (!connection.prepare('SELECT 1 FROM local_migrations WHERE name = ?').get(file)) {
      connection.exec(sql);
      connection.prepare('INSERT INTO local_migrations (name) VALUES (?)').run(file);
    }
    connection.exec('COMMIT');
  } catch (error) {
    connection.exec('ROLLBACK');
    throw error;
  }
}
const db = {
  first: (sql, ...args) => connection.prepare(sql).get(...args),
  all: (sql, ...args) => connection.prepare(sql).all(...args),
  run: (sql, ...args) => connection.prepare(sql).run(...args),
};

const server = createServer(async (incoming, outgoing) => {
  let response;
  try {
    const origin = env.PUBLIC_ORIGIN || `http://${incoming.headers.host || `${host}:${port}`}`;
    const url = new URL(incoming.url, origin);
    const { method } = incoming;
    if (url.pathname.startsWith('/api/')) {
      const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(incoming);
      const request = new Request(url, { method, headers: incoming.headers, body, duplex: 'half' });
      const client = createHash('sha256').update(`${env.ADMIN_PASSWORD}:${incoming.socket.remoteAddress ?? ''}`).digest('hex');
      response = await api(request, db, env, client);
    } else if (method === 'GET' || method === 'HEAD') {
      const asset = assetPath(url.pathname);
      const file = asset ? await readFile(new URL(`../public/${asset}`, import.meta.url)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      }) : null;
      if (file) response = assetResponse(asset, method === 'HEAD' ? null : file);
    }
  } catch (error) {
    console.error('Yêu cầu gặp lỗi:', error.name);
    response = failure();
  }
  const secured = protect(response || new Response('Không tìm thấy trang.', { status: 404 }));
  outgoing.writeHead(secured.status, Object.fromEntries(secured.headers));
  if (secured.body && !outgoing.destroyed) {
    const source = Readable.fromWeb(secured.body);
    outgoing.once('close', () => source.destroy());
    source.pipe(outgoing);
  } else outgoing.end();
});

server.listen(port, host, () => {
  console.log(`Vòng quay Noel: http://${host}:${server.address().port}`);
  if (pancakeReady(env)) {
    console.log('Pancake: đã nạp cấu hình. Kiểm tra kết nối bằng một lượt nhận quà.');
  } else {
    console.log('Pancake: đang chạy thử. Điền các mục PANCAKE trong .env để bật nhận quà.');
  }
});
