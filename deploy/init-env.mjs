import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const origin = URL.parse(process.argv[2] ?? '');
if (!origin || !['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password ||
    origin.pathname !== '/' || origin.search || origin.hash) {
  console.error('Cần địa chỉ gốc HTTP hoặc HTTPS, ví dụ: node init-env.mjs http://14.225.168.98:3000');
  process.exit(1);
}

const template = readFileSync(new URL('./.env.example', import.meta.url), 'utf8');
const config = template
  .replace(/^PUBLIC_ORIGIN=.*$/m, () => 'PUBLIC_ORIGIN=' + origin.origin)
  .replace(/^ADMIN_PASSWORD=$/m, () => 'ADMIN_PASSWORD=' + randomBytes(32).toString('hex'))
  .replace(/^PANCAKE_WEBHOOK_TOKEN=$/m, () => 'PANCAKE_WEBHOOK_TOKEN=' + randomBytes(32).toString('hex'));

try {
  writeFileSync('.env', config, { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error('Đã có .env trong thư mục này. Mở tệp đó để cập nhật.');
  process.exit(1);
}
console.log('Đã tạo .env. Mở tệp trên VPS để điền PANCAKE_PAGE_TOKEN.');
