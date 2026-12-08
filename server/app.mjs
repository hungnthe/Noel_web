import { decodeBase64, defaultConfig, detectImageMime, encodeBase64, normalizeConfig } from './config.mjs';

const encoder = new TextEncoder();
const hour = 60 * 60 * 1000;
const playKey = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const claimKey = /^NOEL-[A-F0-9]{16}$/;
const digits = /^\d{1,32}$/;
const webhookKey = /^[a-zA-Z0-9_-]{32,128}$/;
const states = ['pending', 'sending', 'sent', 'failed'];
const giftBoxes = { red: 'Đỏ nhung', green: 'Xanh thông', cream: 'Kem tuyết' };

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

async function sign(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

function equal(left, right) {
  let diff = left.length ^ right.length;
  for (let i = 0; i < right.length; i += 1) diff |= (left.charCodeAt(i) || 0) ^ right.charCodeAt(i);
  return diff === 0;
}

function normalizePhone(value) {
  if (typeof value !== 'string' || value.length > 30) return '';
  const phone = value.trim().replace(/[\s().-]/g, '').replace(/^(?:\+84|0084|84)/, '0');
  return /^0[35789]\d{8}$/.test(phone) ? phone : '';
}

function randomPrize(prizes) {
  const weights = prizes.map(prize => Math.max(0, Math.round(prize.weight * 100)));
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return 0;
  const bound = 2 ** 32 - (2 ** 32 % total);
  let number;
  do {
    [number] = crypto.getRandomValues(new Uint32Array(1));
  } while (number >= bound);
  let remaining = number % total;
  const picked = weights.findIndex(weight => (remaining -= weight) < 0);
  return picked >= 0 ? picked : 0;
}

async function readSetting(db, key) {
  try {
    return await db.first('SELECT value, updated_at FROM site_settings WHERE key = ?', key);
  } catch {
    return null;
  }
}

async function writeSetting(db, key, value, now = Date.now()) {
  await db.run(`INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, key, value, now);
}

async function readImageMeta(db, key) {
  const row = await readSetting(db, key);
  if (!row) return { hasImage: false, mime: null, updatedAt: 0 };
  try {
    const parsed = JSON.parse(row.value);
    const hasImage = Boolean(parsed?.mime && parsed?.data);
    return { hasImage, mime: parsed?.mime ?? null, updatedAt: row.updated_at || 0 };
  } catch {
    return { hasImage: false, mime: null, updatedAt: 0 };
  }
}

async function loadMediaMeta(db) {
  const [banner, giftBanner, red, green, cream] = await Promise.all([
    readImageMeta(db, 'banner_image'),
    readImageMeta(db, 'gift_banner_image'),
    readImageMeta(db, 'gift_box_red'),
    readImageMeta(db, 'gift_box_green'),
    readImageMeta(db, 'gift_box_cream'),
  ]);
  return {
    bannerInfo: { hasCustomBanner: banner.hasImage, mime: banner.mime, updatedAt: banner.updatedAt },
    giftBannerInfo: { hasCustomBanner: giftBanner.hasImage, mime: giftBanner.mime, updatedAt: giftBanner.updatedAt },
    boxImages: { red, green, cream },
  };
}

async function loadConfig(db) {
  const [configRow, media] = await Promise.all([readSetting(db, 'campaign_config'), loadMediaMeta(db)]);
  if (!configRow) {
    const config = defaultConfig();
    for (const box of ['red', 'green', 'cream']) {
      if (media.boxImages[box]?.hasImage) config.giftPage.boxes[box].updatedAt = media.boxImages[box].updatedAt || 1;
    }
    return { config, ...media };
  }
  try {
    const parsed = JSON.parse(configRow.value);
    const config = normalizeConfig(parsed, {
      hasCustomBanner: media.bannerInfo.hasCustomBanner,
      hasGiftBanner: media.giftBannerInfo.hasCustomBanner,
      boxImages: media.boxImages,
    });
    return { config, ...media };
  } catch {
    return { config: defaultConfig(), ...media };
  }
}

function reply(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

async function readBody(request, limit) {
  if (!request.body) throw new Error('empty body');
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error('invalid body size');
    }
    chunks.push(value);
  }
  const raw = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    raw.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return raw;
}

function parseBody(raw) {
  const data = JSON.parse(new TextDecoder().decode(raw));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid body');
  return data;
}

export function pancakeReady(env) {
  return digits.test(env.PANCAKE_PAGE_ID ?? '') && Boolean(env.PANCAKE_PAGE_TOKEN?.trim())
    && webhookKey.test(env.PANCAKE_WEBHOOK_TOKEN ?? '');
}

function publicResult(row, env) {
  return {
    mode: row.gift_box ? 'gift' : 'wheel',
    box: row.gift_box,
    prize: row.prize_name,
    voucherCode: row.voucher_code || null,
    index: row.prize_index,
    code: row.claim_code,
    messageStatus: row.message_status,
    messengerUrl: pancakeReady(env) ? `https://m.me/${env.PANCAKE_PAGE_ID}` : null,
  };
}

async function createPlay(body, db, env) {
  const isGift = body.mode === 'gift';
  const validGift = isGift && typeof body.box === 'string' && Object.hasOwn(giftBoxes, body.box);
  const validWheel = body.mode === 'wheel' && body.box == null;
  if (!validGift && !validWheel) {
    return reply({ error: 'Hãy chọn cách chơi và hộp quà hợp lệ.' }, 422);
  }
  const box = isGift ? body.box : null;
  const name = typeof body.name === 'string' ? body.name.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
  const phone = normalizePhone(body.phone);
  const year = /^\d{4}$/.test(String(body.birthYear)) ? Number(body.birthYear) : 0;
  const currentYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  const token = typeof body.token === 'string' ? body.token : '';
  const adId = typeof body.adId === 'string' && digits.test(body.adId) ? body.adId : null;
  const fields = {};
  if (name.length < 2 || name.length > 100 || !/\p{L}/u.test(name) || /[\p{Cc}\p{Cf}]/u.test(name)) fields.name = 'Nhập họ và tên từ 2 đến 100 ký tự.';
  if (!phone) fields.phone = 'Nhập số di động Việt Nam hợp lệ.';
  if (year < 1900 || year > currentYear) fields.birthYear = `Nhập năm sinh từ 1900 đến ${currentYear}.`;
  if (body.consent !== true) fields.consent = 'Bạn cần đồng ý để tham gia.';
  if (Object.keys(fields).length || !playKey.test(token)) return reply({ error: 'Kiểm tra thông tin tham gia.', fields }, 422);

  const { config } = await loadConfig(db);
  const index = randomPrize(config.prizes);
  const prize = config.prizes[index];
  const code = `NOEL-${hex(crypto.getRandomValues(new Uint8Array(8))).toUpperCase()}`;
  await db.run(`INSERT INTO plays (token, name, phone, birth_year, prize_id, prize_name, prize_index, claim_code, ad_id, ad_source, created_at, gift_box, voucher_code)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    token, name, phone, year, prize.id, prize.name, index, code, adId, adId ? 'url' : null, Date.now(), box, prize.voucherCode || null);
  const row = await db.first('SELECT * FROM plays WHERE token = ? AND phone = ?', token, phone);
  if (row) {
    const result = publicResult(row, env);
    if (row.gift_box !== box) return reply({ error: 'Bạn đã dùng lượt chơi.', result }, 409);
    return reply(result);
  }
  const existing = await db.first('SELECT 1 FROM plays WHERE phone = ? OR token = ?', phone, token);
  if (existing) return reply({ error: 'Lượt chơi đã được sử dụng.', fields: { phone: 'Mỗi số điện thoại chỉ được quay hoặc mở hộp một lần.' } }, 409);
  return reply({ error: 'Chưa thể lưu lượt chơi. Bạn thử lại nhé.' }, 503);
}

export const localDemoSessionKey = Symbol('localDemoSessionKey');

function adminSessionKey(env) {
  if (env[localDemoSessionKey]) return env[localDemoSessionKey];
  return typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length >= 16 ? env.ADMIN_PASSWORD : null;
}

function isSiteOwner(request, env) {
  const email = request.headers.get('oai-authenticated-user-email');
  return Boolean(env.SITE_ADMIN_EMAIL && request.headers.has('oai-authenticated-user-id') && email?.toLowerCase() === env.SITE_ADMIN_EMAIL.toLowerCase());
}

function adminCookie(value, maxAge, url) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `noel_admin=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Strict${secure}`;
}

async function isAdmin(request, env) {
  const sessionKey = adminSessionKey(env);
  if (!sessionKey) return false;
  const cookie = (request.headers.get('cookie') ?? '').match(/(?:^|;\s*)noel_admin=(\d{13}\.[a-f0-9]{64})(?:;|$)/)?.[1];
  if (!cookie) return false;
  const [expiration, signature] = cookie.split('.');
  return Number(expiration) > Date.now() && equal(signature, await sign(sessionKey, `admin:${expiration}`));
}

async function login(body, db, env, url, client) {
  const sessionKey = adminSessionKey(env);
  if (!sessionKey) return reply({ error: 'Quản trị chưa được bật. Cần cấu hình mật khẩu quản trị.' }, 503);
  const now = Date.now();
  const attempts = await db.first('SELECT count, until FROM admin_failures WHERE client = ?', client);
  if (attempts?.until > now && attempts.count >= 8) return reply({ error: 'Thử đăng nhập lại sau 15 phút.' }, 429);
  const password = typeof body.password === 'string' ? body.password.slice(0, 512) : '';
  if (!equal(await sign(env.ADMIN_PASSWORD, password), await sign(env.ADMIN_PASSWORD, env.ADMIN_PASSWORD))) {
    await db.run('DELETE FROM admin_failures WHERE until <= ?', now);
    await db.run(`INSERT INTO admin_failures (client, count, until) VALUES (?, 1, ?)
      ON CONFLICT(client) DO UPDATE SET count = count + 1`, client, now + hour / 4);
    return reply({ error: 'Mật khẩu chưa đúng.' }, 401);
  }
  await db.run('DELETE FROM admin_failures WHERE client = ?', client);
  const expires = now + 8 * hour;
  const value = `${expires}.${await sign(sessionKey, `admin:${expires}`)}`;
  return reply({ ok: true }, 200, { 'set-cookie': adminCookie(value, 8 * 3600, url) });
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

async function adminData(url, db, platformOwned) {
  const { config } = await loadConfig(db);
  const boxLabels = {
    red: config.texts.giftBoxRed || giftBoxes.red,
    green: config.texts.giftBoxGreen || giftBoxes.green,
    cream: config.texts.giftBoxCream || giftBoxes.cream,
  };
  const status = url.searchParams.get('status');
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  const conditions = [];
  const args = [];
  if (states.includes(status)) {
    conditions.push('message_status = ?');
    args.push(status);
  }
  if (q) {
    conditions.push('(instr(lower(name), lower(?)) > 0 OR instr(phone, ?) > 0 OR instr(claim_code, upper(?)) > 0)');
    args.push(q, q, q);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const select = `SELECT name, phone, birth_year, psid, ad_id, ad_source, prize_name, voucher_code, claim_code, message_status, created_at, message_sent_at, gift_box FROM plays${where} ORDER BY created_at DESC, token DESC`;
  const playDetails = row => ({ ...row, mode_name: row.gift_box ? 'Mở hộp quà' : 'Vòng quay', box_name: boxLabels[row.gift_box] ?? null });
  if (url.pathname.endsWith('.csv')) {
    const records = (await db.all(select, ...args)).map(playDetails);
    const headings = ['Tên', 'SĐT', 'Năm sinh', 'PSID', 'Ad ID', 'Nguồn Ad ID', 'Phần quà', 'Mã voucher', 'Mã nhận', 'Trạng thái Messenger', 'Lượt chơi (UTC)', 'Đã gửi (UTC)', 'Cách chơi', 'Hộp đã chọn'];
    const format = row => [row.name, row.phone, row.birth_year, row.psid, row.ad_id, row.ad_source, row.prize_name, row.voucher_code, row.claim_code,
      row.message_status, new Date(row.created_at).toISOString(), row.message_sent_at ? new Date(row.message_sent_at).toISOString() : '', row.mode_name, row.box_name];
    const csv = [headings, ...records.map(format)].map(line => line.map(csvCell).join(',')).join('\r\n');
    return new Response(`\uFEFF${csv}\r\n`, { headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="phat-voucher-noel.csv"', 'cache-control': 'no-store',
    } });
  }
  const { count } = await db.first(`SELECT COUNT(*) AS count FROM plays${where}`, ...args);
  const pages = Math.max(1, Math.ceil(count / 25));
  const page = Math.min(pages, Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1));
  const [records, totals] = await Promise.all([
    db.all(`${select} LIMIT 25 OFFSET ?`, ...args, (page - 1) * 25),
    db.all('SELECT message_status AS status, COUNT(*) AS count FROM plays GROUP BY message_status'),
  ]);
  return reply({ records: records.map(playDetails), totals: Object.fromEntries(totals.map(row => [row.status, row.count])), count, page, pages, platformOwned });
}

function messageCode(message) {
  const text = message?.original_message || message?.message;
  return typeof text === 'string' ? text.trim().toUpperCase() : '';
}

function pancakeAdId(thread, message, playedAt) {
  const people = Array.isArray(thread.conv_customers) ? thread.conv_customers : [];
  const customer = message.from.page_customer_id || people.find(person => person?.fb_id === message.from.id)?.id;
  const clicks = customer && thread.ad_clicks?.[customer];
  if (!Array.isArray(clicks)) return null;
  let latest = playedAt - 24 * hour;
  let id = null;
  for (const click of clicks) {
    if (typeof click?.ad_id !== 'string' || !digits.test(click.ad_id) || typeof click.inserted_at !== 'string') continue;
    const stamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(click.inserted_at) ? click.inserted_at : `${click.inserted_at}Z`;
    const time = Date.parse(stamp);
    if (time >= latest && time <= playedAt) {
      latest = time;
      id = click.ad_id;
    }
  }
  return id;
}

async function pancakeRequest(env, conversation, message) {
  const url = new URL(`https://pages.fm/api/public_api/v1/pages/${env.PANCAKE_PAGE_ID}/conversations/${encodeURIComponent(conversation)}/messages`);
  url.searchParams.set('page_access_token', env.PANCAKE_PAGE_TOKEN.trim());
  const options = { redirect: 'error', signal: AbortSignal.timeout(6500) };
  if (message) {
    options.method = 'POST';
    options.headers = { 'content-type': 'application/json' };
    options.body = JSON.stringify({ action: 'reply_inbox', message });
  }
  const response = await fetch(url, options);
  const data = response.ok ? await response.json() : null;
  if (data?.success !== true) throw new Error('Pancake request failed');
  return data;
}

const claimable = `claim_code = ? AND (psid IS NULL OR psid = ?)
  AND (message_status IN ('pending', 'failed') OR (message_status = 'sending' AND message_attempt_at < ?))`;

async function claim(db, env, { code, psid, conversation, messageId }) {
  const play = await db.first(`SELECT created_at FROM plays WHERE ${claimable}`, code, psid, Date.now() - 60_000);
  if (!play) return;

  const thread = await pancakeRequest(env, conversation);
  if (thread.conversation_id !== conversation || !Array.isArray(thread.messages)) return;
  const message = thread.messages.find(item => item?.id === messageId && item.from?.id === psid && item.type === 'INBOX'
    && !item.is_removed && messageCode(item) === code);
  if (!message) return;

  const adId = pancakeAdId(thread, message, play.created_at);
  const now = Date.now();
  const row = await db.first(`UPDATE plays SET psid = ?, ad_id = COALESCE(ad_id, ?),
    ad_source = CASE WHEN ad_id IS NULL AND ? IS NOT NULL THEN 'messenger' ELSE ad_source END,
    message_status = 'sending', message_attempt_at = ? WHERE ${claimable}
    RETURNING name, prize_name, voucher_code`, psid, adId, adId, now, code, psid, now - 60_000);
  if (!row) return;

  let sentAt = null;
  try {
    const voucherNote = row.voucher_code ? ` (Mã voucher: ${row.voucher_code})` : '';
    await pancakeRequest(env, conversation,
      `Chúc mừng ${row.name}! Quà Noel của bạn là ${row.prize_name}${voucherNote}. Mã nhận quà: ${code}. Vui lòng giữ mã này để đối chiếu với Fanpage.`);
    sentAt = Date.now();
  } catch {
    console.error('Pancake chưa xác nhận gửi tin nhận quà.');
  }
  await db.run('UPDATE plays SET message_status = ?, message_sent_at = ? WHERE claim_code = ? AND message_attempt_at = ?',
    sentAt ? 'sent' : 'failed', sentAt, code, now);
}

async function pancakeWebhook(request, url, db, env, defer) {
  const key = url.searchParams.get('key') ?? '';
  if (!pancakeReady(env) || !equal(key, env.PANCAKE_WEBHOOK_TOKEN)) return reply({ error: 'Forbidden' }, 403);
  if (request.method === 'GET' || request.method === 'HEAD') {
    return new Response(request.method === 'GET' ? 'OK' : null, { headers: { 'cache-control': 'no-store' } });
  }
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  let body;
  try {
    const raw = request.body ? await readBody(request, 512 * 1024) : null;
    if (!raw?.byteLength) return reply({ ok: true });
    body = parseBody(raw);
  } catch {
    return reply({ error: 'Invalid event' }, 400);
  }
  if (body.event_type !== 'messaging' || body.page_id !== env.PANCAKE_PAGE_ID) return reply({ ok: true });
  const message = body.data?.message;
  if (message?.type !== 'INBOX' || message.is_removed || (message.page_id && message.page_id !== body.page_id)) return reply({ ok: true });
  const { conversation_id: conversation, id: messageId } = message;
  const psid = message.from?.id;
  const code = messageCode(message);
  if (typeof psid !== 'string' || !digits.test(psid) || psid === body.page_id || !claimKey.test(code)) return reply({ ok: true });
  if (typeof conversation !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,169}$/.test(conversation)
    || typeof messageId !== 'string' || !messageId) return reply({ ok: true });

  const task = claim(db, env, { code, psid, conversation, messageId }).catch(() => {
    console.error('Pancake chưa xác minh được tin nhắn nhận quà.');
  });
  // Ack quickly. Node keeps the task running and the Worker registers it with waitUntil.
  defer?.(task);
  return reply({ ok: true });
}

async function authorizeAdmin(request, env) {
  const platformOwned = isSiteOwner(request, env);
  if (platformOwned || await isAdmin(request, env)) return { ok: true, platformOwned };
  return {
    ok: false,
    response: reply({ error: 'Cần đăng nhập quản trị.', siteSignIn: Boolean(env.SITE_ADMIN_EMAIL), passwordLogin: Boolean(adminSessionKey(env)) }, 401),
  };
}

async function serveImageSetting(request, db, key) {
  const row = await readSetting(db, key);
  if (!row) return reply({ error: 'Chưa có ảnh tùy chỉnh.' }, 404);
  try {
    const parsed = JSON.parse(row.value);
    if (!parsed?.mime || !parsed?.data) return reply({ error: 'Chưa có ảnh tùy chỉnh.' }, 404);
    const body = request.method === 'HEAD' ? null : decodeBase64(parsed.data);
    return new Response(body, { headers: { 'content-type': parsed.mime, 'cache-control': 'public, max-age=3600' } });
  } catch {
    return reply({ error: 'Chưa có ảnh tùy chỉnh.' }, 404);
  }
}

async function saveSettings(request, db) {
  let body;
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('invalid content type');
    body = parseBody(await readBody(request, 128 * 1024));
  } catch {
    return reply({ error: 'Dữ liệu cài đặt gửi lên chưa hợp lệ.' }, 400);
  }
  const { config: current, bannerInfo, giftBannerInfo, boxImages } = await loadConfig(db);
  let next;
  try {
    next = normalizeConfig(body, {
      strict: true,
      hasCustomBanner: bannerInfo.hasCustomBanner,
      hasGiftBanner: giftBannerInfo.hasCustomBanner,
      boxImages,
    });
  } catch (error) {
    return reply({ error: error.message || 'Cài đặt chưa hợp lệ.' }, 422);
  }
  if (next.banner.mode === 'custom' && !next.banner.updatedAt) {
    next.banner.updatedAt = bannerInfo.updatedAt || current.banner.updatedAt || Date.now();
  }
  if (next.giftPage.bannerMode === 'custom' && !next.giftPage.bannerUpdatedAt) {
    next.giftPage.bannerUpdatedAt = giftBannerInfo.updatedAt || current.giftPage.bannerUpdatedAt || Date.now();
  }
  await writeSetting(db, 'campaign_config', JSON.stringify(next));
  return reply({ config: next, bannerInfo, giftBannerInfo });
}

async function uploadImageSetting(request, db, key, applyToConfig) {
  let raw;
  try {
    raw = await readBody(request, 2 * 1024 * 1024);
  } catch {
    return reply({ error: 'Ảnh tải lên tối đa 2 MB.' }, 413);
  }
  const mime = detectImageMime(raw);
  if (!mime) return reply({ error: 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP hợp lệ.' }, 422);
  const now = Date.now();
  await writeSetting(db, key, JSON.stringify({ mime, data: encodeBase64(raw) }), now);
  const loaded = await loadConfig(db);
  applyToConfig(loaded.config, now);
  await writeSetting(db, 'campaign_config', JSON.stringify(loaded.config), now);
  return reply({ config: loaded.config, bannerInfo: loaded.bannerInfo, giftBannerInfo: loaded.giftBannerInfo });
}

async function deleteImageSetting(db, key, applyToConfig) {
  await db.run('DELETE FROM site_settings WHERE key = ?', key);
  const loaded = await loadConfig(db);
  applyToConfig(loaded.config);
  await writeSetting(db, 'campaign_config', JSON.stringify(loaded.config));
  return reply({ config: loaded.config, bannerInfo: loaded.bannerInfo, giftBannerInfo: loaded.giftBannerInfo });
}

export async function api(request, db, env, client = 'unknown', defer) {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname === '/api/pancake/webhook') return pancakeWebhook(request, url, db, env, defer);
  if (request.method === 'GET' && pathname === '/api/config') {
    const { config } = await loadConfig(db);
    return reply({ prizes: config.prizes, texts: config.texts, banner: config.banner, giftPage: config.giftPage, messengerEnabled: pancakeReady(env) });
  }
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (pathname === '/api/banner') return serveImageSetting(request, db, 'banner_image');
    if (pathname === '/api/gift-banner') return serveImageSetting(request, db, 'gift_banner_image');
    const boxMatch = pathname.match(/^\/api\/gift-box\/(red|green|cream)$/);
    if (boxMatch) return serveImageSetting(request, db, `gift_box_${boxMatch[1]}`);
  }
  if (request.method === 'GET' && pathname === '/api/play') {
    const token = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    const row = playKey.test(token) ? await db.first('SELECT * FROM plays WHERE token = ?', token) : null;
    return row ? reply(publicResult(row, env)) : reply({ error: 'Không tìm thấy lượt chơi.' }, 404);
  }
  if (['POST', 'PUT', 'DELETE'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== (env.PUBLIC_ORIGIN || url.origin)) return reply({ error: 'Forbidden' }, 403);
    if (request.method === 'POST' && pathname === '/api/admin/logout') {
      return reply({ ok: true }, 200, { 'set-cookie': adminCookie('', 0, url) });
    }
    if (request.method === 'POST' && ['/api/spin', '/api/play', '/api/admin/login'].includes(pathname)) {
      let body;
      try {
        if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('invalid content type');
        body = parseBody(await readBody(request, 4096));
      } catch {
        return reply({ error: 'Dữ liệu gửi lên chưa hợp lệ.' }, 400);
      }
      if (pathname === '/api/admin/login') return login(body, db, env, url, client);
      if (pathname === '/api/spin') body.mode = 'wheel';
      return createPlay(body, db, env);
    }
    if (pathname === '/api/admin/settings' && request.method === 'PUT') {
      const auth = await authorizeAdmin(request, env);
      return auth.ok ? saveSettings(request, db) : auth.response;
    }
    if (pathname === '/api/admin/banner') {
      const auth = await authorizeAdmin(request, env);
      if (!auth.ok) return auth.response;
      if (request.method === 'POST') return uploadImageSetting(request, db, 'banner_image', (c, now) => { c.banner.mode = 'custom'; c.banner.updatedAt = now; });
      if (request.method === 'DELETE') return deleteImageSetting(db, 'banner_image', c => { if (c.banner.mode === 'custom') c.banner.mode = 'default'; c.banner.updatedAt = 0; });
    }
    if (pathname === '/api/admin/gift-banner') {
      const auth = await authorizeAdmin(request, env);
      if (!auth.ok) return auth.response;
      if (request.method === 'POST') return uploadImageSetting(request, db, 'gift_banner_image', (c, now) => { c.giftPage.bannerMode = 'custom'; c.giftPage.bannerUpdatedAt = now; });
      if (request.method === 'DELETE') return deleteImageSetting(db, 'gift_banner_image', c => { if (c.giftPage.bannerMode === 'custom') c.giftPage.bannerMode = 'inherit'; c.giftPage.bannerUpdatedAt = 0; });
    }
    const adminBoxMatch = pathname.match(/^\/api\/admin\/gift-box\/(red|green|cream)$/);
    if (adminBoxMatch) {
      const box = adminBoxMatch[1];
      const auth = await authorizeAdmin(request, env);
      if (!auth.ok) return auth.response;
      if (request.method === 'POST') return uploadImageSetting(request, db, `gift_box_${box}`, (c, now) => { c.giftPage.boxes[box].updatedAt = now; });
      if (request.method === 'DELETE') return deleteImageSetting(db, `gift_box_${box}`, c => { c.giftPage.boxes[box].updatedAt = 0; });
    }
  }
  if (request.method === 'GET' && ['/api/admin/plays', '/api/admin/vouchers.csv', '/api/admin/settings'].includes(pathname)) {
    const auth = await authorizeAdmin(request, env);
    if (!auth.ok) return auth.response;
    if (pathname === '/api/admin/settings') {
      const { config, bannerInfo, giftBannerInfo } = await loadConfig(db);
      return reply({ config, bannerInfo, giftBannerInfo });
    }
    return adminData(url, db, auth.platformOwned);
  }
  return reply({ error: 'Không tìm thấy trang.' }, 404);
}
