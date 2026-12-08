const $ = id => document.getElementById(id);
const form = $('entry');
const wheel = $('wheel');
const submit = form.querySelector('button[type="submit"]');
const submitLabel = submit.querySelector('span');
const prizeList = $('prize-list');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const storageKey = 'noel-2026-play';
const pendingAdKey = 'noel-2026-pending-ad';

const icons = {
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V7zm12 2v1m0 2v1m0 2v1',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zm9 0v13m0-13C6.9 7 5.7 4 7.7 3.2c1.7-.7 3.6 1.2 4.3 3.8Zm0 0c5.1 0 6.3-3 4.3-3.8-1.7-.7-3.6 1.2-4.3 3.8Z',
  truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8m-7 3a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  percent: 'M5 19 19 5M9 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
};

let prizes = [];
let currentResult;
let settledAngle = 0;
let busy = false;
let poll;
let token;
let storage;
let tabAdId = null;
try {
  storage = window.localStorage;
  token = storage.getItem(storageKey);
} catch { /* The current tab can still play. */ }

function validAdId(value) {
  return typeof value === 'string' && /^\d{1,32}$/.test(value) ? value : null;
}

function rememberAd(id) {
  tabAdId = id;
  try {
    if (id) storage?.setItem(pendingAdKey, id);
    else storage?.removeItem(pendingAdKey);
  } catch { storage = null; }
}

function pendingAd() {
  try {
    if (storage) return validAdId(storage.getItem(pendingAdKey));
  } catch { /* Use the link seen in this tab when storage is unavailable. */ }
  return tabAdId;
}

function linkAd() {
  return validAdId(new URLSearchParams(location.search).get('ad_id'));
}

function createPlayToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

const landingAd = linkAd();
if (landingAd) rememberAd(landingAd);

const giftForm = $('gift-form');
const openGift = $('open-gift');
const modeLinks = document.querySelector('.play-modes');
let giftIntro = $('gift-intro').textContent;
let siteTexts = {
  brandName: 'Noel may mắn',
  wheelTitle: 'Vòng quay',
  wheelTitleAccent: 'Quà Noel',
  giftTitle: 'Hộp quà',
  giftTitleAccent: 'bí mật',
  giftContinueText: 'Tiếp tục',
  giftOpenText: 'Mở hộp nhận quà',
  giftOpenedIntro: 'Chiếc hộp bạn chọn đã mở!',
  spinButtonText: 'Quay nhận quà',
  wheelNote: '',
  wheelRulesTitle: 'Thể lệ vòng quay',
  giftRulesTitle: 'Cách mở hộp quà',
};
let giftPageSettings = {
  defaultMode: 'wheel',
  allowModeSwitch: true,
};
let activeMode = 'wheel';
let ready = false;
let giftEntryOpen = false;

function defaultWheelNote() {
  return siteTexts.wheelNote || `${prizes.length} phần quà Noel`;
}

function showMode() {
  if (currentResult || busy) {
    activeMode = currentResult?.mode ?? activeMode;
    const hash = activeMode === 'gift' ? '#hop-qua' : '#vong-quay';
    if (location.hash !== hash) history.replaceState(null, '', hash);
  } else if (!giftPageSettings.allowModeSwitch) {
    activeMode = giftPageSettings.defaultMode === 'gift' ? 'gift' : 'wheel';
  } else if (!location.hash) {
    activeMode = giftPageSettings.defaultMode === 'gift' ? 'gift' : 'wheel';
  } else if (['#vong-quay', '#hop-qua'].includes(location.hash)) {
    activeMode = location.hash === '#hop-qua' ? 'gift' : 'wheel';
  }
  const gifts = activeMode === 'gift';
  $('wheel-screen').hidden = gifts;
  $('gift-screen').hidden = !gifts;
  $('wheel-rules').hidden = gifts;
  $('gift-rules').hidden = !gifts;
  $('rules-title').textContent = gifts ? siteTexts.giftRulesTitle : siteTexts.wheelRulesTitle;
  const wheelDocTitle = `${siteTexts.wheelTitle} ${siteTexts.wheelTitleAccent}`.trim();
  const giftDocTitle = `${siteTexts.giftTitle} ${siteTexts.giftTitleAccent}`.trim();
  document.title = gifts ? `${giftDocTitle} · ${siteTexts.brandName}` : wheelDocTitle;
  $(gifts ? 'mode-gifts' : 'mode-wheel').setAttribute('aria-current', 'page');
  $(gifts ? 'mode-wheel' : 'mode-gifts').removeAttribute('aria-current');
  modeLinks.hidden = Boolean(currentResult) || !giftPageSettings.allowModeSwitch;
  modeLinks.inert = busy;
  giftForm.hidden = Boolean(currentResult);
  giftForm.querySelector('fieldset').disabled = busy;
  openGift.hidden = giftEntryOpen;
  openGift.textContent = siteTexts.giftContinueText;
  openGift.disabled = !ready || !giftForm.elements.box.value;
  $('gift-entry-panel').hidden = !giftEntryOpen || Boolean(currentResult);
  $('gift-reveal').hidden = !currentResult || !gifts;
  const formPanel = $(gifts ? 'gift-entry-panel' : 'wheel-entry-panel');
  if (form.parentNode !== formPanel) formPanel.prepend(form);
  form.hidden = Boolean(currentResult);
  submit.disabled = !ready || busy || Boolean(currentResult);
  if (gifts) submitLabel.textContent = busy ? 'Đang mở hộp…' : siteTexts.giftOpenText;
  else submitLabel.textContent = busy ? 'Đang quay…' : siteTexts.spinButtonText;
}

giftForm.addEventListener('change', showMode);
giftForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!giftForm.elements.box.value || !ready || busy || currentResult) return;
  giftEntryOpen = true;
  showMode();
  $('name').focus();
});

$('new-player').addEventListener('click', () => {
  clearInterval(poll);
  remember(null);
  rememberAd(linkAd());
  currentResult = null;
  giftEntryOpen = false;
  form.reset();
  giftForm.reset();
  $('result').hidden = true;
  $('gift-intro').textContent = giftIntro;
  $('wheel-label').textContent = defaultWheelNote();
  $('copy-button').textContent = 'Sao chép';
  $('copy-voucher-button').textContent = 'Sao chép';
  $('voucher-row').hidden = true;
  $('copy-status').textContent = '';
  document.querySelector('.wheel-area').classList.remove('won');
  settledAngle = 0;
  drawWheel();
  showError('');
  showMode();
  if (activeMode === 'gift') giftForm.querySelector('input').focus();
  else $('name').focus();
});

window.addEventListener('hashchange', showMode);
showMode();

function remember(value) {
  token = value;
  try {
    if (value) localStorage.setItem(storageKey, value);
    else localStorage.removeItem(storageKey);
  } catch { /* Storage may be disabled. */ }
}

function drawWheel() {
  const context = wheel.getContext('2d');
  if (!context || !prizes.length) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  const size = 560;
  wheel.width = size * scale;
  wheel.height = size * scale;
  const radius = size / 2;
  const step = Math.PI * 2 / prizes.length;
  context.scale(scale, scale);
  context.translate(radius, radius);
  context.fillStyle = '#813343';
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  const sliceRadius = radius - 18;

  const compact = prizes.length > 6;
  const textRadius = compact ? 178 : 170;
  const maxTextWidth = compact ? Math.max(72, Math.round(520 / prizes.length)) : 112;
  for (const [index, prize] of prizes.entries()) {
    const angle = -Math.PI / 2 + step * index + settledAngle * Math.PI / 180;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, sliceRadius, angle - step / 2, angle + step / 2);
    context.closePath();
    context.fillStyle = prize.color;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#e8c681';
    context.stroke();

    const x = Math.cos(angle) * textRadius;
    const y = Math.sin(angle) * textRadius;
    context.save();
    context.translate(x - (compact ? 13 : 17), y - (compact ? 29 : 34));
    context.scale(compact ? 1.12 : 1.42, compact ? 1.12 : 1.42);
    context.lineWidth = 1.6;
    context.strokeStyle = prize.ink;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke(new Path2D(icons[prize.icon] || icons.gift));
    context.restore();
    context.fillStyle = prize.ink;
    context.textAlign = 'center';
    (prize.lines || [prize.name]).forEach((line, row) => {
      context.font = row === 0
        ? `600 ${compact ? 17 : 22}px "Be Vietnam Pro", Arial`
        : `600 ${compact ? 19 : 25}px "Be Vietnam Pro", Arial`;
      context.fillText(line, x, y + (compact ? 13 : 19) + row * (compact ? 23 : 30), maxTextWidth);
    });
  }

  for (let i = 0; i < 36; i += 1) {
    const radians = Math.PI * 2 * i / 36;
    context.beginPath();
    context.arc(Math.cos(radians) * 271, Math.sin(radians) * 271, i % 2 === 0 ? 3.3 : 2.4, 0, Math.PI * 2);
    context.fillStyle = i % 2 === 0 ? '#ffe8a6' : '#d7a861';
    context.fill();
  }
}

async function stopAt(index, animate) {
  const target = (360 - index * 360 / prizes.length) % 360;
  if (animate && !motion.matches) {
    const turn = 360 * 5 + (target - settledAngle + 360) % 360;
    $('wheel-label').textContent = 'Vòng quay đang chạy…';
    const animation = wheel.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${turn}deg)` }], {
      duration: 4500, easing: 'cubic-bezier(.15,.68,.12,1)', fill: 'forwards',
    });
    await animation.finished.catch(() => {});
    animation.cancel();
  }
  settledAngle = target;
  drawWheel();
}

function showError(message, fields = {}) {
  const general = $('form-error');
  general.textContent = Object.keys(fields).length ? '' : message;
  general.hidden = !general.textContent;
  for (const key of ['name', 'phone', 'birthYear', 'consent']) {
    $(key).setAttribute('aria-invalid', String(Boolean(fields[key])));
    const error = $(`${key}-error`);
    error.textContent = fields[key] || '';
    error.hidden = !fields[key];
  }
  if (Object.keys(fields).length) $(Object.keys(fields)[0]).focus();
}

function syncMessage(result) {
  const link = $('messenger-link');
  link.hidden = !result.messengerUrl || result.messageStatus === 'sent';
  if (result.messengerUrl) link.href = result.messengerUrl;
  const descriptions = {
    pending: 'Sao chép mã bên dưới, mở Messenger và gửi mã cho Fanpage để nhận thông tin quà.',
    sending: 'Fanpage đang gửi thông tin quà cho bạn.',
    sent: 'Thông tin quà đã được gửi qua Messenger.',
    failed: 'Tin nhắn chưa gửi được. Hãy mở Messenger và gửi lại mã nhận quà cho Fanpage.',
  };
  const status = result.messengerUrl ? descriptions[result.messageStatus] : 'Hãy giữ mã bên dưới để đối chiếu khi nhận quà.';
  if ($('message-status').textContent !== status) $('message-status').textContent = status;
}

async function readPlay() {
  const response = await fetch('/api/play', { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not load play');
  return response.json();
}

async function refreshMessage() {
  try {
    const state = await readPlay();
    if (!state || state.code !== currentResult?.code) return;
    syncMessage(state);
    if (state.messageStatus === 'sent') clearInterval(poll);
  } catch { /* The claim code remains available while offline. */ }
}

async function showResult(result, animate) {
  rememberAd(null);
  if (result.mode === 'gift') {
    const choice = giftForm.elements.box;
    choice.value = result.box;
    const label = giftForm.querySelector('input:checked').closest('label');
    $('opened-box').src = label.querySelector('img').src;
    $('opened-name').textContent = label.querySelector('.gift-name').textContent;
    $('gift-intro').textContent = siteTexts.giftOpenedIntro;
    $('gift-ticket-body').append($('result'));
  } else {
    if (animate && innerWidth <= 740) $('wheel-stage').scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'center' });
    await stopAt(result.index, animate);
    $('wheel-entry-panel').append($('result'));
    $('wheel-label').textContent = 'Quà của bạn';
    if (animate) document.querySelector('.wheel-area').classList.add('won');
  }
  currentResult = result;
  showMode();
  $('prize-name').textContent = result.prize;
  $('voucher-code').textContent = result.voucherCode || '';
  $('voucher-row').hidden = !result.voucherCode;
  $('claim-code').textContent = result.code;
  syncMessage(result);
  $('result').hidden = false;
  if (animate) {
    $('result-title').focus({ preventScroll: true });
    $('result').scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'nearest' });
  }
  if (result.messengerUrl && result.messageStatus !== 'sent') {
    poll = setInterval(() => { if (!document.hidden) refreshMessage(); }, 6500);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !ready || currentResult) return;
  const box = activeMode === 'gift' ? giftForm.elements.box.value : null;
  if (activeMode === 'gift' && (!box || !giftEntryOpen)) return;
  showError('');
  const values = new FormData(form);
  const fields = {};
  if (String(values.get('name') || '').trim().length < 2) fields.name = 'Nhập họ và tên.';
  if (!String(values.get('phone') || '').trim()) fields.phone = 'Nhập số điện thoại.';
  if (!/^\d{4}$/.test(String(values.get('birthYear')))) fields.birthYear = 'Nhập năm sinh gồm 4 chữ số.';
  if (!values.has('consent')) fields.consent = 'Bạn cần đồng ý để tham gia.';
  if (Object.keys(fields).length) return showError('', fields);

  remember(token || createPlayToken());
  busy = true;
  showMode();
  form.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch('/api/play', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: activeMode, box, name: values.get('name'), phone: values.get('phone'), birthYear: values.get('birthYear'), consent: true, token, adId: pendingAd() }),
    });
    const body = await response.json();
    const recovered = response.status === 409 && body.result;
    if (!response.ok && !recovered) return showError(body.error, body.fields);
    const url = new URL(location.href);
    if (url.searchParams.has('ad_id')) {
      url.searchParams.delete('ad_id');
      history.replaceState(null, '', url);
    }
    await showResult(recovered || body, response.ok);
  } catch {
    showError('Chưa nhận được kết quả. Hãy thử lại để kiểm tra lượt chơi của bạn.');
  } finally {
    busy = false;
    showMode();
    form.removeAttribute('aria-busy');
  }
});

async function copyText(text, button, codeNode, statusText) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Đã chép';
    $('copy-status').textContent = statusText;
  } catch {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(codeNode);
    selection.removeAllRanges();
    selection.addRange(range);
    $('copy-status').textContent = 'Mã đã được chọn để sao chép.';
  }
}

$('rules-button').addEventListener('click', () => $('rules').showModal());
$('copy-button').addEventListener('click', () => {
  if (currentResult) copyText(currentResult.code, $('copy-button'), $('claim-code'), 'Đã sao chép mã nhận quà.');
});
$('copy-voucher-button').addEventListener('click', () => {
  if (currentResult?.voucherCode) copyText(currentResult.voucherCode, $('copy-voucher-button'), $('voucher-code'), 'Đã sao chép mã voucher.');
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentResult?.messengerUrl) refreshMessage();
});

function applyConfig(config) {
  if (config.texts) {
    siteTexts = { ...siteTexts, ...config.texts };
    const t = siteTexts;
    $('brand-name').textContent = t.brandName;
    $('footer-brand').textContent = t.footerText;
    $('rules-button-label').textContent = t.rulesButtonText;
    $('mode-wheel-label').textContent = t.wheelTabLabel;
    $('mode-gifts-label').textContent = t.giftTabLabel;
    $('wheel-title-main').textContent = t.wheelTitle;
    $('wheel-title-accent').textContent = t.wheelTitleAccent;
    $('wheel-title-accent').hidden = !t.wheelTitleAccent;
    $('wheel-lead').textContent = t.wheelLead;
    $('entry-title').textContent = t.entryTitle;
    $('gift-title-main').textContent = t.giftTitle;
    $('gift-title-accent').textContent = t.giftTitleAccent;
    $('gift-title-accent').hidden = !t.giftTitleAccent;
    giftIntro = t.giftLead;
    $('gift-intro').textContent = giftIntro;
    $('gift-note').textContent = t.giftNote;
    $('box-name-red').textContent = t.giftBoxRed;
    $('box-name-green').textContent = t.giftBoxGreen;
    $('box-name-cream').textContent = t.giftBoxCream;
    $('result-title').textContent = t.resultTitle;
    if (t.voucherCodeLabel) $('voucher-code-label').textContent = t.voucherCodeLabel;
    if (t.claimCodeLabel) $('claim-code-label').textContent = t.claimCodeLabel;
    if (t.newPlayerButtonText) $('new-player').textContent = t.newPlayerButtonText;
    $('messenger-link-label').textContent = t.messengerButtonText;
    $('gift-rules').textContent = t.giftRules;
    $('wheel-data-note').textContent = t.rulesDataNote;
    if (Array.isArray(t.wheelRules) && t.wheelRules.length) {
      const rulesList = $('wheel-rules');
      rulesList.replaceChildren();
      for (const item of t.wheelRules) {
        const li = document.createElement('li');
        li.textContent = item;
        rulesList.append(li);
      }
    }
  }
  const rootStyle = document.documentElement.style;
  if (config.banner) {
    if (config.banner.bgColor) rootStyle.setProperty('--paper', config.banner.bgColor);
    const image = config.banner.mode === 'none'
      ? 'none'
      : (config.banner.mode === 'custom' ? `url('/api/banner?v=${config.banner.updatedAt || 1}')` : "url('/noel.webp')");
    rootStyle.setProperty('--banner-image', image);
    rootStyle.setProperty('--banner-opacity', String(config.banner.opacity ?? 0.68));
  }
  if (config.giftPage) {
    giftPageSettings = {
      defaultMode: config.giftPage.defaultMode === 'gift' ? 'gift' : 'wheel',
      allowModeSwitch: config.giftPage.allowModeSwitch !== false,
    };
    const giftMode = config.giftPage.bannerMode || 'inherit';
    if (giftMode === 'inherit') {
      rootStyle.removeProperty('--gift-banner-image');
    } else {
      const giftImage = giftMode === 'none'
        ? 'none'
        : (giftMode === 'custom' ? `url('/api/gift-banner?v=${config.giftPage.bannerUpdatedAt || 1}')` : "url('/noel.webp')");
      rootStyle.setProperty('--gift-banner-image', giftImage);
    }
    if (config.giftPage.bannerOpacity != null) {
      rootStyle.setProperty('--gift-banner-opacity', String(config.giftPage.bannerOpacity));
    } else {
      rootStyle.removeProperty('--gift-banner-opacity');
    }
    if (config.giftPage.stubColor) {
      rootStyle.setProperty('--gift-stub-color', config.giftPage.stubColor);
    }
    for (const box of ['red', 'green', 'cream']) {
      const stamp = config.giftPage.boxes?.[box]?.updatedAt;
      $(`box-img-${box}`).src = stamp ? `/api/gift-box/${box}?v=${stamp}` : `/gift-${box}.webp`;
    }
  }
}

async function init() {
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load config');
    const config = await response.json();
    prizes = config.prizes;
    if (!prizes.length) throw new Error('Empty prize list');
    applyConfig(config);
    $('wheel-label').textContent = defaultWheelNote();
    drawWheel();
    document.fonts.load('600 22px "Be Vietnam Pro"', 'Miễn phí vận chuyển').then(drawWheel).catch(() => {});
    prizeList.replaceChildren();
    for (const prize of prizes) {
      const li = document.createElement('li');
      li.textContent = prize.voucherCode ? `${prize.name} (${prize.voucherCode})` : prize.name;
      prizeList.append(li);
    }
    if (token) {
      const result = await readPlay();
      if (result) await showResult(result, false);
      // Keep the key after a missing read so an interrupted submission can be retried safely.
    }
    ready = true;
    showMode();
  } catch {
    const message = 'Chưa tải được thông tin lượt chơi. Vui lòng tải lại trang.';
    $('gift-note').textContent = message;
    showError(message);
  }
}

init();
