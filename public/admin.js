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
    const cells = [record.name, record.phone, record.birth_year, record.psid, record.ad_id, record.prize_name, record.voucher_code, record.claim_code, statuses[record.message_status], dateFormat.format(record.created_at), record.mode_name, record.box_name];
    for (const [index, value] of cells.entries()) {
      const cell = row.insertCell();
      if ((index === 6 || index === 7) && value) {
        const code = document.createElement('code');
        code.textContent = value;
        cell.append(code);
      } else {
        cell.textContent = value ?? '—';
      }
      if (index === 8) cell.className = `status-${record.message_status}`;
      if (index === 4 && record.ad_source) cell.title = record.ad_source === 'messenger' ? 'Nguồn Messenger' : 'Nguồn liên kết quảng cáo';
    }
  }
  if (!data.records.length) {
    const cell = records.insertRow().insertCell();
    cell.colSpan = 12;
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
    settingsLoaded = false;
    switchTab('plays');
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

const iconOptions = [
  ['ticket', 'Vé / Voucher'],
  ['gift', 'Hộp quà'],
  ['truck', 'Vận chuyển'],
  ['percent', 'Phần trăm'],
];
const textKeys = [
  'brandName', 'footerText', 'rulesButtonText', 'wheelTabLabel', 'giftTabLabel',
  'wheelTitle', 'wheelTitleAccent', 'wheelLead', 'entryTitle', 'spinButtonText', 'wheelNote',
  'giftTitle', 'giftTitleAccent', 'giftLead', 'giftContinueText', 'giftOpenText', 'giftNote',
  'giftBoxRed', 'giftBoxGreen', 'giftBoxCream', 'giftOpenedIntro',
  'resultTitle', 'voucherCodeLabel', 'claimCodeLabel', 'newPlayerButtonText', 'messengerButtonText',
  'wheelRulesTitle', 'giftRulesTitle', 'giftRules', 'rulesDataNote',
];
const giftBoxSpecs = [
  { key: 'red', title: 'Hộp Đỏ' },
  { key: 'green', title: 'Hộp Xanh' },
  { key: 'cream', title: 'Hộp Kem' },
];
const defaultConfigSnapshot = {
  prizes: [
    { id: 'voucher-50', name: 'Voucher 50.000đ', voucherCode: 'NOEL50K', lines: ['Voucher', '50.000đ'], icon: 'ticket', color: '#a21f36', ink: '#fff2d6', weight: 1 },
    { id: 'voucher-100', name: 'Voucher 100.000đ', voucherCode: 'NOEL100K', lines: ['Voucher', '100.000đ'], icon: 'ticket', color: '#f4e4bc', ink: '#61272c', weight: 1 },
    { id: 'gift-noel', name: 'Bộ quà Noel', voucherCode: 'QUANOEL', lines: ['Bộ quà', 'Noel'], icon: 'gift', color: '#1d513e', ink: '#fff0c8', weight: 1 },
    { id: 'shipping', name: 'Miễn phí vận chuyển', voucherCode: 'FREESHIP', lines: ['Miễn phí', 'vận chuyển'], icon: 'truck', color: '#ad2842', ink: '#fff2d6', weight: 1 },
    { id: 'voucher-15', name: 'Giảm 15%', voucherCode: 'GIAM15', lines: ['Giảm', '15%'], icon: 'percent', color: '#e8c77b', ink: '#5f292a', weight: 1 },
  ],
  texts: {
    brandName: 'Noel may mắn',
    footerText: 'Noel may mắn',
    rulesButtonText: 'Thể lệ',
    wheelTabLabel: 'Vòng quay',
    giftTabLabel: 'Hộp quà bí mật',
    wheelTitle: 'Vòng quay',
    wheelTitleAccent: 'Quà Noel',
    wheelLead: 'Mỗi số điện thoại có một lượt chơi. Chọn quay vòng quay hoặc mở một hộp quà.',
    entryTitle: 'Thông tin tham gia',
    spinButtonText: 'Quay nhận quà',
    wheelNote: '',
    giftTitle: 'Hộp quà',
    giftTitleAccent: 'bí mật',
    giftLead: 'Chọn chiếc hộp bạn thích, điền thông tin rồi mở để nhận quà.',
    giftContinueText: 'Tiếp tục',
    giftOpenText: 'Mở hộp nhận quà',
    giftNote: 'Mỗi số điện thoại có một lượt chơi, dùng cho vòng quay hoặc hộp quà.',
    giftBoxRed: 'Đỏ nhung',
    giftBoxGreen: 'Xanh thông',
    giftBoxCream: 'Kem tuyết',
    giftOpenedIntro: 'Chiếc hộp bạn chọn đã mở!',
    resultTitle: 'Bạn đã trúng quà!',
    voucherCodeLabel: 'Mã voucher',
    claimCodeLabel: 'Mã nhận quà',
    newPlayerButtonText: 'Dùng số điện thoại khác',
    messengerButtonText: 'Mở Messenger nhận quà',
    wheelRulesTitle: 'Thể lệ vòng quay',
    wheelRules: [
      'Nhập họ tên, số điện thoại và năm sinh. Mỗi số điện thoại có một lượt chung cho vòng quay và hộp quà.',
      'Quay để nhận ngẫu nhiên một trong các phần quà.',
      'Sao chép mã nhận quà, mở Messenger từ trang kết quả rồi gửi mã cho Fanpage.',
    ],
    giftRulesTitle: 'Cách mở hộp quà',
    giftRules: 'Chọn một trong ba hộp và bấm “Tiếp tục”. Điền thông tin rồi bấm “Mở hộp nhận quà”. Máy chủ chọn quà ngẫu nhiên và cấp mã nhận. Mỗi số điện thoại chỉ có một lượt cho cả hai cách chơi.',
    rulesDataNote: 'Thông tin bạn nhập được dùng để quản lý lượt chơi, đối chiếu và phát quà. Hệ thống lưu PSID khi bạn nhận quà qua Messenger và lưu Ad ID khi có thông tin nguồn quảng cáo.',
  },
  banner: { mode: 'default', opacity: 0.68, bgColor: '#faf4ea', updatedAt: 0 },
  giftPage: {
    defaultMode: 'wheel',
    allowModeSwitch: true,
    bannerMode: 'inherit',
    bannerOpacity: 0.48,
    stubColor: '#722037',
    bannerUpdatedAt: 0,
    boxes: { red: { updatedAt: 0 }, green: { updatedAt: 0 }, cream: { updatedAt: 0 } },
  },
};

let settingsLoaded = false;
let currentBannerInfo = { hasCustomBanner: false, updatedAt: 0 };
let currentGiftBannerInfo = { hasCustomBanner: false, updatedAt: 0 };
let currentGiftBoxes = { red: { updatedAt: 0 }, green: { updatedAt: 0 }, cream: { updatedAt: 0 } };
let draftPrizes = [];

function setSettingsMessage(statusText = '', errorText = '') {
  const status = $('settings-status');
  status.textContent = statusText;
  status.hidden = !statusText;
  error('settings-error', errorText);
}

function syncWeightPercentages() {
  const total = draftPrizes.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);
  const rows = $('prizes-editor').querySelectorAll('.prize-pct');
  draftPrizes.forEach((item, index) => {
    const pct = total > 0 ? ((Math.max(0, Number(item.weight) || 0) / total) * 100).toFixed(1) : '0.0';
    if (rows[index]) rows[index].textContent = `${pct}%`;
  });
  const summary = $('weight-summary');
  summary.textContent = total > 0
    ? `Tổng trọng số: ${Math.round(total * 100) / 100} (tương ứng 100% cơ hội chia đều theo tỉ lệ từng ô).`
    : 'Tổng trọng số đang bằng 0 — cần ít nhất 1 phần quà có tỉ lệ lớn hơn 0.';
  summary.classList.toggle('invalid', total <= 0);
}

function makeField(labelText, control) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const label = document.createElement('label');
  label.textContent = labelText;
  wrap.append(label, control);
  return wrap;
}

function renderPrizesEditor() {
  const host = $('prizes-editor');
  host.replaceChildren();
  draftPrizes.forEach((prize, index) => {
    const row = document.createElement('div');
    row.className = 'prize-row';

    const nameInput = document.createElement('input');
    nameInput.value = prize.name;
    nameInput.maxLength = 60;
    nameInput.placeholder = 'VD: Voucher 50.000đ';
    nameInput.addEventListener('input', () => { prize.name = nameInput.value; });

    const voucherInput = document.createElement('input');
    voucherInput.value = prize.voucherCode || '';
    voucherInput.maxLength = 40;
    voucherInput.placeholder = 'VD: NOEL50K';
    voucherInput.addEventListener('input', () => { prize.voucherCode = voucherInput.value.toUpperCase(); });

    const linesInput = document.createElement('input');
    linesInput.value = (prize.lines || []).join(' | ');
    linesInput.maxLength = 60;
    linesInput.placeholder = 'Dòng 1 | Dòng 2';
    linesInput.addEventListener('input', () => {
      prize.lines = linesInput.value.split('|').map(part => part.trim()).filter(Boolean).slice(0, 3);
    });

    const weightInput = document.createElement('input');
    weightInput.type = 'number';
    weightInput.min = '0';
    weightInput.max = '100000';
    weightInput.step = 'any';
    weightInput.value = String(prize.weight);
    weightInput.addEventListener('input', () => {
      prize.weight = Number(weightInput.value);
      syncWeightPercentages();
    });

    const pctBadge = document.createElement('div');
    pctBadge.className = 'prize-pct';

    const iconSelect = document.createElement('select');
    for (const [value, label] of iconOptions) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      iconSelect.append(option);
    }
    iconSelect.value = prize.icon || 'ticket';
    iconSelect.addEventListener('change', () => { prize.icon = iconSelect.value; });

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = prize.color || '#a21f36';
    colorInput.addEventListener('input', () => { prize.color = colorInput.value; });

    const inkInput = document.createElement('input');
    inkInput.type = 'color';
    inkInput.value = prize.ink || '#fff2d6';
    inkInput.addEventListener('input', () => { prize.ink = inkInput.value; });

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'outline';
    removeButton.textContent = 'Xóa';
    removeButton.disabled = draftPrizes.length <= 2;
    removeButton.addEventListener('click', () => {
      if (draftPrizes.length <= 2) return;
      draftPrizes.splice(index, 1);
      renderPrizesEditor();
    });

    row.append(
      makeField('Tên quà', nameInput),
      makeField('Mã voucher', voucherInput),
      makeField('Chữ vòng quay (| xuống dòng)', linesInput),
      makeField('Tỉ lệ', weightInput),
      makeField('Xác suất', pctBadge),
      makeField('Icon', iconSelect),
      makeField('Nền ô', colorInput),
      makeField('Chữ ô', inkInput),
      removeButton,
    );
    host.append(row);
  });
  $('add-prize').disabled = draftPrizes.length >= 12;
  syncWeightPercentages();
}

function syncBannerPreview() {
  const modeSelect = $('banner-mode');
  const customOption = modeSelect.querySelector('option[value="custom"]');
  customOption.disabled = !currentBannerInfo.hasCustomBanner;
  if (modeSelect.value === 'custom' && !currentBannerInfo.hasCustomBanner) modeSelect.value = 'default';
  const mode = modeSelect.value;
  const opacity = Number($('banner-opacity').value);
  $('banner-opacity-value').textContent = opacity.toFixed(2);
  const box = $('banner-preview-box');
  const img = $('banner-preview-img');
  box.style.backgroundColor = $('banner-bg').value;
  box.classList.toggle('no-image', mode === 'none');
  img.style.opacity = String(opacity);
  if (mode === 'custom') img.src = `/api/banner?v=${currentBannerInfo.updatedAt || Date.now()}`;
  else if (mode === 'default') img.src = '/noel.webp';
  $('delete-banner').hidden = !currentBannerInfo.hasCustomBanner;
  syncGiftBannerPreview();
}

function syncGiftBannerPreview() {
  const modeSelect = $('gift-banner-mode');
  const customOption = modeSelect.querySelector('option[value="custom"]');
  customOption.disabled = !currentGiftBannerInfo.hasCustomBanner;
  if (modeSelect.value === 'custom' && !currentGiftBannerInfo.hasCustomBanner) modeSelect.value = 'inherit';
  const mode = modeSelect.value;
  const opacity = Number($('gift-banner-opacity').value);
  $('gift-banner-opacity-value').textContent = opacity.toFixed(2);
  const box = $('gift-banner-preview-box');
  const img = $('gift-banner-preview-img');
  box.style.backgroundColor = $('banner-bg').value;
  const resolvedMode = mode === 'inherit' ? $('banner-mode').value : mode;
  box.classList.toggle('no-image', resolvedMode === 'none');
  img.style.opacity = String(opacity);
  if (mode === 'custom') img.src = `/api/gift-banner?v=${currentGiftBannerInfo.updatedAt || Date.now()}`;
  else if (resolvedMode === 'custom') img.src = `/api/banner?v=${currentBannerInfo.updatedAt || Date.now()}`;
  else if (resolvedMode === 'default') img.src = '/noel.webp';
  $('delete-gift-banner').hidden = !currentGiftBannerInfo.hasCustomBanner;
}

function renderGiftBoxesEditor() {
  const host = $('gift-boxes-editor');
  host.replaceChildren();
  for (const spec of giftBoxSpecs) {
    const stamp = currentGiftBoxes?.[spec.key]?.updatedAt || 0;
    const card = document.createElement('div');
    card.className = 'gift-box-card';
    const title = document.createElement('h3');
    title.textContent = spec.title;
    const preview = document.createElement('div');
    preview.className = 'gift-box-preview';
    const img = document.createElement('img');
    img.src = stamp ? `/api/gift-box/${spec.key}?v=${stamp}` : `/gift-${spec.key}.webp`;
    img.alt = spec.title;
    preview.append(img);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/jpeg,image/webp';

    const actions = document.createElement('div');
    actions.className = 'gift-box-actions';
    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'outline';
    uploadBtn.textContent = 'Đổi ảnh';
    uploadBtn.addEventListener('click', () => uploadImageAsset(
      fileInput,
      uploadBtn,
      `/api/admin/gift-box/${spec.key}`,
      body => {
        currentGiftBoxes = body.config.giftPage.boxes;
        renderGiftBoxesEditor();
      },
      `Đã cập nhật ảnh ${spec.title}!`,
    ));

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'outline';
    resetBtn.textContent = 'Về mặc định';
    resetBtn.hidden = !stamp;
    resetBtn.addEventListener('click', () => deleteImageAsset(
      resetBtn,
      `/api/admin/gift-box/${spec.key}`,
      body => {
        currentGiftBoxes = body.config.giftPage.boxes;
        renderGiftBoxesEditor();
      },
      `Đã đưa ảnh ${spec.title} về mặc định.`,
    ));

    actions.append(uploadBtn, resetBtn);
    card.append(title, preview, fileInput, actions);
    host.append(card);
  }
}

function applySettingsToForm(config, bannerInfo, giftBannerInfo) {
  currentBannerInfo = bannerInfo || { hasCustomBanner: false, updatedAt: 0 };
  currentGiftBannerInfo = giftBannerInfo || { hasCustomBanner: false, updatedAt: 0 };
  currentGiftBoxes = config.giftPage?.boxes || { red: { updatedAt: 0 }, green: { updatedAt: 0 }, cream: { updatedAt: 0 } };
  draftPrizes = config.prizes.map(item => ({ ...item, lines: [...(item.lines || [])] }));
  renderPrizesEditor();
  for (const key of textKeys) {
    const input = $(`txt-${key}`);
    if (input) input.value = config.texts?.[key] ?? '';
  }
  $('txt-wheelRules').value = (config.texts?.wheelRules || []).join('\n');
  $('banner-mode').value = config.banner?.mode || 'default';
  $('banner-opacity').value = String(config.banner?.opacity ?? 0.68);
  $('banner-bg').value = config.banner?.bgColor || '#faf4ea';
  $('gift-default-mode').value = config.giftPage?.defaultMode || 'wheel';
  $('gift-allow-switch').checked = config.giftPage?.allowModeSwitch !== false;
  $('gift-banner-mode').value = config.giftPage?.bannerMode || 'inherit';
  $('gift-banner-opacity').value = String(config.giftPage?.bannerOpacity ?? 0.48);
  $('gift-stub-color').value = config.giftPage?.stubColor || '#722037';
  syncBannerPreview();
  renderGiftBoxesEditor();
}

async function loadSettings() {
  try {
    const response = await fetch('/api/admin/settings', { cache: 'no-store' });
    if (response.status === 401) return;
    if (!response.ok) throw new Error('settings failed');
    const data = await response.json();
    settingsLoaded = true;
    applySettingsToForm(data.config, data.bannerInfo, data.giftBannerInfo);
  } catch {
    setSettingsMessage('', 'Không tải được cài đặt hiện tại.');
  }
}

function switchTab(target) {
  const isSettings = target === 'settings';
  $('tab-plays').setAttribute('aria-selected', String(!isSettings));
  $('tab-settings').setAttribute('aria-selected', String(isSettings));
  $('panel-plays').hidden = isSettings;
  $('panel-settings').hidden = !isSettings;
  if (isSettings && !settingsLoaded) loadSettings();
}

$('tab-plays').addEventListener('click', () => switchTab('plays'));
$('tab-settings').addEventListener('click', () => switchTab('settings'));

$('add-prize').addEventListener('click', () => {
  if (draftPrizes.length >= 12) return;
  const palette = defaultConfigSnapshot.prizes[draftPrizes.length % defaultConfigSnapshot.prizes.length];
  draftPrizes.push({
    id: '',
    name: `Quà mới ${draftPrizes.length + 1}`,
    voucherCode: `QUAMOI${draftPrizes.length + 1}`,
    lines: [`Quà mới`, `${draftPrizes.length + 1}`],
    icon: palette.icon,
    color: palette.color,
    ink: palette.ink,
    weight: 1,
  });
  renderPrizesEditor();
});

$('banner-mode').addEventListener('change', syncBannerPreview);
$('banner-opacity').addEventListener('input', syncBannerPreview);
$('banner-bg').addEventListener('input', syncBannerPreview);
$('gift-banner-mode').addEventListener('change', syncGiftBannerPreview);
$('gift-banner-opacity').addEventListener('input', syncGiftBannerPreview);

async function uploadImageAsset(fileInput, button, endpoint, onDone, successMessage) {
  const file = fileInput.files?.[0];
  if (!file) return setSettingsMessage('', 'Hãy chọn một file ảnh PNG, JPG hoặc WEBP trước.');
  if (file.size > 2 * 1024 * 1024) return setSettingsMessage('', 'Ảnh tải lên tối đa 2 MB.');
  button.disabled = true;
  setSettingsMessage('');
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': file.type || 'application/octet-stream' },
      body: file,
    });
    const body = await response.json();
    if (!response.ok) return setSettingsMessage('', body.error || 'Tải ảnh thất bại.');
    fileInput.value = '';
    onDone(body);
    setSettingsMessage(successMessage);
  } catch {
    setSettingsMessage('', 'Chưa tải được ảnh. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
  }
}

async function deleteImageAsset(button, endpoint, onDone, successMessage) {
  button.disabled = true;
  setSettingsMessage('');
  try {
    const response = await fetch(endpoint, { method: 'DELETE' });
    const body = await response.json();
    if (!response.ok) return setSettingsMessage('', body.error || 'Chưa xóa được ảnh.');
    onDone(body);
    setSettingsMessage(successMessage);
  } catch {
    setSettingsMessage('', 'Chưa xóa được ảnh. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
  }
}

$('upload-banner').addEventListener('click', () => uploadImageAsset(
  $('banner-file'),
  $('upload-banner'),
  '/api/admin/banner',
  body => {
    currentBannerInfo = body.bannerInfo;
    $('banner-mode').value = body.config.banner.mode;
    syncBannerPreview();
  },
  'Đã tải banner mới lên và kích hoạt hiển thị!',
));

$('delete-banner').addEventListener('click', () => deleteImageAsset(
  $('delete-banner'),
  '/api/admin/banner',
  body => {
    currentBannerInfo = body.bannerInfo;
    $('banner-mode').value = body.config.banner.mode;
    syncBannerPreview();
  },
  'Đã xóa ảnh banner tùy chỉnh và quay về ảnh mặc định.',
));

$('upload-gift-banner').addEventListener('click', () => uploadImageAsset(
  $('gift-banner-file'),
  $('upload-gift-banner'),
  '/api/admin/gift-banner',
  body => {
    currentGiftBannerInfo = body.giftBannerInfo;
    $('gift-banner-mode').value = body.config.giftPage.bannerMode;
    syncGiftBannerPreview();
  },
  'Đã tải banner riêng cho trang Hộp quà bí mật!',
));

$('delete-gift-banner').addEventListener('click', () => deleteImageAsset(
  $('delete-gift-banner'),
  '/api/admin/gift-banner',
  body => {
    currentGiftBannerInfo = body.giftBannerInfo;
    $('gift-banner-mode').value = body.config.giftPage.bannerMode;
    syncGiftBannerPreview();
  },
  'Đã xóa banner riêng trang Hộp quà.',
));

$('save-settings').addEventListener('click', async () => {
  const button = $('save-settings');
  button.disabled = true;
  setSettingsMessage('');
  const texts = {};
  for (const key of textKeys) texts[key] = $(`txt-${key}`).value;
  texts.wheelRules = $('txt-wheelRules').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const payload = {
    prizes: draftPrizes,
    texts,
    banner: {
      mode: $('banner-mode').value,
      opacity: Number($('banner-opacity').value),
      bgColor: $('banner-bg').value,
      updatedAt: currentBannerInfo.updatedAt || 0,
    },
    giftPage: {
      defaultMode: $('gift-default-mode').value,
      allowModeSwitch: $('gift-allow-switch').checked,
      bannerMode: $('gift-banner-mode').value,
      bannerOpacity: Number($('gift-banner-opacity').value),
      stubColor: $('gift-stub-color').value,
      bannerUpdatedAt: currentGiftBannerInfo.updatedAt || 0,
      boxes: currentGiftBoxes,
    },
  };
  try {
    const response = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) return setSettingsMessage('', body.error || 'Chưa lưu được cài đặt.');
    applySettingsToForm(body.config, body.bannerInfo, body.giftBannerInfo);
    setSettingsMessage('Đã lưu cài đặt! Mở hoặc tải lại trang chơi để xem giao diện mới.');
  } catch {
    setSettingsMessage('', 'Chưa lưu được cài đặt. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
  }
});

$('reset-settings').addEventListener('click', () => {
  applySettingsToForm(defaultConfigSnapshot, currentBannerInfo, currentGiftBannerInfo);
  setSettingsMessage('Đã điền lại cấu hình mặc định vào biểu mẫu. Bấm "Lưu cài đặt" để áp dụng.');
});

load();
