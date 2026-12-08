const icons = ['ticket', 'gift', 'truck', 'percent'];
const hexColor = /^#[0-9a-f]{6}$/i;
const slugPattern = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
const voucherPattern = /^[a-zA-Z0-9_-]{0,40}$/;

export const defaultPrizes = [
  { id: 'voucher-50', name: 'Voucher 50.000đ', voucherCode: 'NOEL50K', lines: ['Voucher', '50.000đ'], icon: 'ticket', color: '#a21f36', ink: '#fff2d6', weight: 1 },
  { id: 'voucher-100', name: 'Voucher 100.000đ', voucherCode: 'NOEL100K', lines: ['Voucher', '100.000đ'], icon: 'ticket', color: '#f4e4bc', ink: '#61272c', weight: 1 },
  { id: 'gift-noel', name: 'Bộ quà Noel', voucherCode: 'QUANOEL', lines: ['Bộ quà', 'Noel'], icon: 'gift', color: '#1d513e', ink: '#fff0c8', weight: 1 },
  { id: 'shipping', name: 'Miễn phí vận chuyển', voucherCode: 'FREESHIP', lines: ['Miễn phí', 'vận chuyển'], icon: 'truck', color: '#ad2842', ink: '#fff2d6', weight: 1 },
  { id: 'voucher-15', name: 'Giảm 15%', voucherCode: 'GIAM15', lines: ['Giảm', '15%'], icon: 'percent', color: '#e8c77b', ink: '#5f292a', weight: 1 },
];

export const defaultTexts = {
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
};

export const defaultBanner = {
  mode: 'default',
  opacity: 0.68,
  bgColor: '#faf4ea',
  updatedAt: 0,
};

export const defaultGiftPage = {
  defaultMode: 'wheel',
  allowModeSwitch: true,
  bannerMode: 'inherit',
  bannerOpacity: 0.48,
  stubColor: '#722037',
  bannerUpdatedAt: 0,
  boxes: {
    red: { updatedAt: 0 },
    green: { updatedAt: 0 },
    cream: { updatedAt: 0 },
  },
};

export function defaultConfig() {
  return {
    prizes: defaultPrizes.map(item => ({ ...item, lines: [...item.lines] })),
    texts: { ...defaultTexts, wheelRules: [...defaultTexts.wheelRules] },
    banner: { ...defaultBanner },
    giftPage: {
      ...defaultGiftPage,
      boxes: {
        red: { ...defaultGiftPage.boxes.red },
        green: { ...defaultGiftPage.boxes.green },
        cream: { ...defaultGiftPage.boxes.cream },
      },
    },
  };
}

function cleanText(value, fallback, maxLen = 200, allowEmpty = false) {
  if (typeof value !== 'string') return fallback;
  const text = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  if (!text && !allowEmpty) return fallback;
  return text.slice(0, maxLen);
}

function splitLines(name) {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [name];
  if (words.length === 2) return words;
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

function makeSlug(name, index, used) {
  const ascii = name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  let base = ascii || `qua-${index + 1}`;
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base.slice(0, 20)}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Validate and normalize campaign settings coming from storage or admin payload.
 * Throws an Error with a user-facing Vietnamese message when invalid in strict mode.
 */
export function normalizeConfig(input, { strict = false, hasCustomBanner = false, hasGiftBanner = false, boxImages = {} } = {}) {
  const base = defaultConfig();
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    if (strict) throw new Error('Dữ liệu cấu hình chưa hợp lệ.');
    return base;
  }

  let prizes = base.prizes;
  if (Array.isArray(input.prizes)) {
    if (strict && (input.prizes.length < 2 || input.prizes.length > 12)) {
      throw new Error('Cần từ 2 đến 12 phần quà trong danh sách.');
    }
    const usedIds = new Set();
    const list = [];
    for (const [index, item] of input.prizes.slice(0, 12).entries()) {
      if (!item || typeof item !== 'object') {
        if (strict) throw new Error(`Phần quà thứ ${index + 1} chưa hợp lệ.`);
        continue;
      }
      const name = cleanText(item.name, '', 60);
      if (!name) {
        if (strict) throw new Error(`Phần quà thứ ${index + 1} cần có tên.`);
        continue;
      }
      const rawVoucher = typeof item.voucherCode === 'string' ? item.voucherCode.trim().toUpperCase() : '';
      if (strict && !voucherPattern.test(rawVoucher)) {
        throw new Error(`Mã voucher của "${name}" chỉ gồm chữ, số, "_" hoặc "-" (tối đa 40 ký tự).`);
      }
      const voucherCode = voucherPattern.test(rawVoucher) ? rawVoucher : '';
      const rawWeight = Number(item.weight);
      if (!Number.isFinite(rawWeight) || rawWeight < 0 || rawWeight > 100000) {
        if (strict) throw new Error(`Tỉ lệ của "${name}" cần từ 0 đến 100000.`);
        continue;
      }
      const weight = Math.round(rawWeight * 100) / 100;
      const rawId = typeof item.id === 'string' && slugPattern.test(item.id.trim()) && !usedIds.has(item.id.trim())
        ? item.id.trim()
        : null;
      const id = rawId ? (usedIds.add(rawId), rawId) : makeSlug(name, index, usedIds);
      const rawLines = Array.isArray(item.lines)
        ? item.lines.map(line => cleanText(line, '', 24, true)).filter(Boolean).slice(0, 3)
        : [];
      const lines = rawLines.length ? rawLines : splitLines(name);
      const icon = icons.includes(item.icon) ? item.icon : defaultPrizes[index % defaultPrizes.length].icon;
      const color = typeof item.color === 'string' && hexColor.test(item.color) ? item.color.toLowerCase() : defaultPrizes[index % defaultPrizes.length].color;
      const ink = typeof item.ink === 'string' && hexColor.test(item.ink) ? item.ink.toLowerCase() : defaultPrizes[index % defaultPrizes.length].ink;
      list.push({ id, name, voucherCode, lines, icon, color, ink, weight });
    }
    const totalWeight = list.reduce((sum, item) => sum + item.weight, 0);
    if (list.length >= 2 && totalWeight > 0) {
      prizes = list;
    } else if (strict) {
      throw new Error(list.length < 2 ? 'Cần ít nhất 2 phần quà hợp lệ.' : 'Tổng tỉ lệ ra quà phải lớn hơn 0.');
    }
  }

  const rawTexts = input.texts && typeof input.texts === 'object' ? input.texts : {};
  const texts = {
    brandName: cleanText(rawTexts.brandName, base.texts.brandName, 60),
    footerText: cleanText(rawTexts.footerText, base.texts.footerText, 80),
    rulesButtonText: cleanText(rawTexts.rulesButtonText, base.texts.rulesButtonText, 30),
    wheelTabLabel: cleanText(rawTexts.wheelTabLabel, base.texts.wheelTabLabel, 30),
    giftTabLabel: cleanText(rawTexts.giftTabLabel, base.texts.giftTabLabel, 30),
    wheelTitle: cleanText(rawTexts.wheelTitle, base.texts.wheelTitle, 60),
    wheelTitleAccent: cleanText(rawTexts.wheelTitleAccent, base.texts.wheelTitleAccent, 60, true),
    wheelLead: cleanText(rawTexts.wheelLead, base.texts.wheelLead, 240),
    entryTitle: cleanText(rawTexts.entryTitle, base.texts.entryTitle, 60),
    spinButtonText: cleanText(rawTexts.spinButtonText, base.texts.spinButtonText, 40),
    wheelNote: cleanText(rawTexts.wheelNote, base.texts.wheelNote, 80, true),
    giftTitle: cleanText(rawTexts.giftTitle, base.texts.giftTitle, 60),
    giftTitleAccent: cleanText(rawTexts.giftTitleAccent, base.texts.giftTitleAccent, 60, true),
    giftLead: cleanText(rawTexts.giftLead, base.texts.giftLead, 240),
    giftContinueText: cleanText(rawTexts.giftContinueText, base.texts.giftContinueText, 40),
    giftOpenText: cleanText(rawTexts.giftOpenText, base.texts.giftOpenText, 40),
    giftNote: cleanText(rawTexts.giftNote, base.texts.giftNote, 200),
    giftBoxRed: cleanText(rawTexts.giftBoxRed, base.texts.giftBoxRed, 30),
    giftBoxGreen: cleanText(rawTexts.giftBoxGreen, base.texts.giftBoxGreen, 30),
    giftBoxCream: cleanText(rawTexts.giftBoxCream, base.texts.giftBoxCream, 30),
    giftOpenedIntro: cleanText(rawTexts.giftOpenedIntro, base.texts.giftOpenedIntro, 120),
    resultTitle: cleanText(rawTexts.resultTitle, base.texts.resultTitle, 80),
    voucherCodeLabel: cleanText(rawTexts.voucherCodeLabel, base.texts.voucherCodeLabel, 40),
    claimCodeLabel: cleanText(rawTexts.claimCodeLabel, base.texts.claimCodeLabel, 40),
    newPlayerButtonText: cleanText(rawTexts.newPlayerButtonText, base.texts.newPlayerButtonText, 50),
    messengerButtonText: cleanText(rawTexts.messengerButtonText, base.texts.messengerButtonText, 50),
    wheelRulesTitle: cleanText(rawTexts.wheelRulesTitle, base.texts.wheelRulesTitle, 60),
    wheelRules: Array.isArray(rawTexts.wheelRules)
      ? rawTexts.wheelRules.map(item => cleanText(item, '', 260, true)).filter(Boolean).slice(0, 6)
      : base.texts.wheelRules,
    giftRulesTitle: cleanText(rawTexts.giftRulesTitle, base.texts.giftRulesTitle, 60),
    giftRules: cleanText(rawTexts.giftRules, base.texts.giftRules, 500),
    rulesDataNote: cleanText(rawTexts.rulesDataNote, base.texts.rulesDataNote, 400),
  };
  if (!texts.wheelRules.length) texts.wheelRules = [...base.texts.wheelRules];

  const rawBanner = input.banner && typeof input.banner === 'object' ? input.banner : {};
  let mode = ['default', 'custom', 'none'].includes(rawBanner.mode) ? rawBanner.mode : base.banner.mode;
  if (mode === 'custom' && !hasCustomBanner) mode = 'default';
  const rawOpacity = Number(rawBanner.opacity);
  const opacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0, Math.round(rawOpacity * 100) / 100)) : base.banner.opacity;
  const bgColor = typeof rawBanner.bgColor === 'string' && hexColor.test(rawBanner.bgColor)
    ? rawBanner.bgColor.toLowerCase()
    : base.banner.bgColor;
  const updatedAt = Number.isFinite(Number(rawBanner.updatedAt)) && Number(rawBanner.updatedAt) >= 0
    ? Math.floor(Number(rawBanner.updatedAt))
    : 0;

  const rawGift = input.giftPage && typeof input.giftPage === 'object' ? input.giftPage : {};
  const defaultMode = ['wheel', 'gift'].includes(rawGift.defaultMode) ? rawGift.defaultMode : base.giftPage.defaultMode;
  const allowModeSwitch = typeof rawGift.allowModeSwitch === 'boolean' ? rawGift.allowModeSwitch : base.giftPage.allowModeSwitch;
  let giftBannerMode = ['inherit', 'default', 'custom', 'none'].includes(rawGift.bannerMode) ? rawGift.bannerMode : base.giftPage.bannerMode;
  if (giftBannerMode === 'custom' && !hasGiftBanner) giftBannerMode = 'inherit';
  const rawGiftOpacity = Number(rawGift.bannerOpacity);
  const bannerOpacity = Number.isFinite(rawGiftOpacity)
    ? Math.min(1, Math.max(0, Math.round(rawGiftOpacity * 100) / 100))
    : base.giftPage.bannerOpacity;
  const stubColor = typeof rawGift.stubColor === 'string' && hexColor.test(rawGift.stubColor)
    ? rawGift.stubColor.toLowerCase()
    : base.giftPage.stubColor;
  const bannerUpdatedAt = Number.isFinite(Number(rawGift.bannerUpdatedAt)) && Number(rawGift.bannerUpdatedAt) >= 0
    ? Math.floor(Number(rawGift.bannerUpdatedAt))
    : 0;
  const boxes = {};
  for (const box of ['red', 'green', 'cream']) {
    const meta = boxImages?.[box];
    boxes[box] = { updatedAt: meta?.hasImage ? (Number(meta.updatedAt) || 1) : 0 };
  }

  return {
    prizes,
    texts,
    banner: { mode, opacity, bgColor, updatedAt },
    giftPage: { defaultMode, allowModeSwitch, bannerMode: giftBannerMode, bannerOpacity, stubColor, bannerUpdatedAt, boxes },
  };
}

/**
 * Inspect binary magic bytes to ensure uploaded banner files are PNG, JPEG, or WebP.
 */
export function detectImageMime(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return 'image/png';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return 'image/webp';
  }
  return null;
}

export function encodeBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
