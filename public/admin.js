const $ = id => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const statuses = { pending: 'Chờ xác nhận', sending: 'Đang gửi', sent: 'Đã gửi', failed: 'Lỗi gửi' };
let page = 1;
let filters = new URLSearchParams();
let requestId = 0;

function error(id, message) {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function showLogin({ siteSignIn = false, passwordLogin = true } = {}) {
  $('loading').hidden = true;
  $('dashboard').hidden = true;
  $('logout').hidden = true;
  $('records').replaceChildren();
  $('site-sign-in').hidden = !siteSignIn;
  $('login-form').hidden = !passwordLogin;
  $('login').hidden = false;
}

function render(data) {
  $('loading').hidden = true;
  $('login').hidden = true;
  $('dashboard').hidden = false;
  $('logout').hidden = data.platformOwned;
  const total = state => data.totals[state] || 0;
  $('total-all').textContent = Object.values(data.totals).reduce((sum, value) => sum + value, 0);
  $('total-sent').textContent = total('sent');
  $('total-pending').textContent = total('pending') + total('sending');
  $('total-failed').textContent = total('failed');
  const records = $('records');
  records.replaceChildren();
  for (const record of data.records) {
    const row = records.insertRow();
    const cells = [record.name, record.phone, record.birth_year, record.psid, record.ad_id, record.prize_name, record.claim_code, statuses[record.message_status], dateFormat.format(record.created_at), record.mode_name, record.box_name];
    for (const [index, value] of cells.entries()) {
      const cell = row.insertCell();
      if (index === 6) {
        const code = document.createElement('code');
        code.textContent = value;
        cell.append(code);
      } else {
        cell.textContent = value ?? '—';
      }
      if (index === 7) cell.className = `status-${record.message_status}`;
      if (index === 4 && record.ad_source) cell.title = record.ad_source === 'messenger' ? 'Nguồn Messenger' : 'Nguồn liên kết quảng cáo';
    }
  }
  if (!data.records.length) {
    const cell = records.insertRow().insertCell();
    cell.colSpan = 11;
    cell.className = 'admin-empty';
    cell.textContent = filters.size ? 'Không có lượt chơi khớp bộ lọc.' : 'Chưa có lượt chơi.';
  }
  page = data.page;
  $('page').textContent = `Trang ${data.page}/${data.pages}`;
  $('previous').disabled = data.page <= 1;
  $('next').disabled = data.page >= data.pages;
  $('download').href = `/api/admin/vouchers.csv${filters.size ? `?${filters}` : ''}`;
}

async function load() {
  const id = ++requestId;
  const query = new URLSearchParams(filters);
  query.set('page', page);
  error('dashboard-error', '');
  try {
    const response = await fetch(`/api/admin/plays?${query}`, { cache: 'no-store' });
    if (id !== requestId) return;
    if (response.status === 401) {
      const access = await response.json();
      if (id === requestId) showLogin(access);
      return;
    }
    if (!response.ok) throw new Error('request failed');
    const data = await response.json();
    if (id === requestId) render(data);
  } catch {
    if (id !== requestId) return;
    const message = 'Chưa tải được danh sách. Vui lòng tải lại trang.';
    if ($('dashboard').hidden) $('loading').textContent = message;
    else error('dashboard-error', message);
  }
}

$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  error('login-error', '');
  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('password').value }),
    });
    const body = await response.json();
    if (!response.ok) return error('login-error', body.error);
    $('password').value = '';
    await load();
  } catch {
    error('login-error', 'Chưa kết nối được. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
  }
});

$('logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/admin/logout', { method: 'POST' });
    if (!response.ok) throw new Error('logout failed');
    requestId += 1;
    showLogin();
    $('password').focus();
  } catch {
    error('dashboard-error', 'Chưa đăng xuất được. Vui lòng thử lại.');
  }
});

$('filters').addEventListener('submit', event => {
  event.preventDefault();
  filters = new URLSearchParams();
  const search = $('search').value.trim();
  if (search) filters.set('q', search);
  if ($('status').value) filters.set('status', $('status').value);
  page = 1;
  load();
});
for (const [id, delta] of [['previous', -1], ['next', 1]]) {
  $(id).addEventListener('click', () => {
    page += delta;
    load();
  });
}
load();
