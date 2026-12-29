import type { CategoryKey, ProductSourceType } from '../types';

// Constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const HTTP_URL_PATTERN = /^https?:\/\/[^\s]+$/;
export const MAX_ID_LEN = 128;
export const MAX_SKU_LEN = 64;
export const MAX_NAME_LEN = 160;
export const MAX_SHOP_NAME_LEN = 120;
export const MAX_AREA_LEN = 80;
export const MAX_CITY_LEN = 80;
export const MAX_SUBTYPE_LEN = 80;
export const MAX_COLOR_LEN = 64;
export const MAX_URL_LEN = 500;
export const MAX_SPECIALTY_LEN = 240;
export const MAX_PRICE = 100000000;
export const MAX_TAG_LIST = 20;
export const MAX_CATEGORY_LIST = 4;

export const ALLOWED_CATEGORIES: CategoryKey[] = [
  'outfit',
  'jewellery',
  'footwear',
  'bag',
];

export function getSafeProductUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LEN) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function slugifyDocId(prefix: string, raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  const base = clean ? `${prefix}-${clean}` : `${prefix}-${Date.now()}`;
  return base.slice(0, MAX_ID_LEN);
}

export function makeUniqueDocId(prefix: string, raw: string): string {
  const suffix = Math.random().toString(36).slice(2, 7);
  const slug = slugifyDocId(prefix, raw).slice(0, MAX_ID_LEN - 6);
  return `${slug}-${suffix}`;
}

export interface ShopDraftInput {
  id?: string;
  sourceType: ProductSourceType;
  name: string;
  area: string;
  city: string;
  delivers: boolean;
  websiteUrl: string;
  specialty: string;
  categories: CategoryKey[];
  ownerUid?: string;
  ownerEmail?: string;
  approved?: boolean;
  active: boolean;
  isSample?: boolean;
}

export interface ValidatedShopPayload {
  sourceType: ProductSourceType;
  name: string;
  area: string;
  city: string;
  delivers: boolean;
  websiteUrl: string;
  specialty: string;
  categories: CategoryKey[];
  ownerUid: string;
  ownerEmail: string;
  approved: boolean;
  active: boolean;
  isSample: boolean;
}

export function validateShopDraft(
  draft: ShopDraftInput,
): { ok: true; data: ValidatedShopPayload } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name || name.length > MAX_SHOP_NAME_LEN) {
    return { ok: false, error: `Name is required (1–${MAX_SHOP_NAME_LEN} chars).` };
  }
  const sourceType: ProductSourceType =
    draft.sourceType === 'online' ? 'online' : 'local_shop';
  const area = sourceType === 'local_shop' ? draft.area.trim() : draft.area.trim() || 'Online';
  if (sourceType === 'local_shop' && (!area || area.length > MAX_AREA_LEN)) {
    return { ok: false, error: `Area is required for local shops (1–${MAX_AREA_LEN} chars).` };
  }
  if (area.length > MAX_AREA_LEN) {
    return { ok: false, error: `Area must be at most ${MAX_AREA_LEN} chars.` };
  }
  const city = draft.city.trim().slice(0, MAX_CITY_LEN);
  const specialty = draft.specialty.trim().slice(0, MAX_SPECIALTY_LEN);
  const rawUrl = draft.websiteUrl.trim();
  let websiteUrl = '';
  if (sourceType === 'online' && rawUrl) {
    const safe = getSafeProductUrl(rawUrl);
    if (!safe || !HTTP_URL_PATTERN.test(rawUrl)) {
      return {
        ok: false,
        error: 'Website URL must start with http:// or https:// and contain no spaces.',
      };
    }
    websiteUrl = rawUrl;
  }
  const categories = draft.categories
    .filter((c): c is CategoryKey => ALLOWED_CATEGORIES.includes(c))
    .slice(0, MAX_CATEGORY_LIST);

  const rawOwnerUid = (draft.ownerUid || '').trim();
  if (rawOwnerUid && (rawOwnerUid.length > MAX_ID_LEN || !ID_PATTERN.test(rawOwnerUid))) {
    return { ok: false, error: 'Owner UID contains invalid characters.' };
  }
  const ownerEmail = (draft.ownerEmail || '').trim().toLowerCase().slice(0, 160);

  return {
    ok: true,
    data: {
      sourceType,
      name,
      area,
      city: sourceType === 'local_shop' ? city || 'Mumbai' : city,
      delivers: sourceType === 'local_shop' ? Boolean(draft.delivers) : true,
      websiteUrl,
      specialty,
      categories,
      ownerUid: rawOwnerUid,
      ownerEmail,
      approved: Boolean(draft.approved),
      active: Boolean(draft.active),
      isSample: Boolean(draft.isSample),
    },
  };
}

export interface ProductDraftInput {
  id?: string;
  sku: string;
  sourceType: ProductSourceType;
  shopId: string;
  ownerUid?: string;
  shopName: string;
  area: string;
  delivers: boolean;
  sellerName: string;
  productUrl: string;
  isAffiliate?: boolean;
  category: CategoryKey;
  subtype: string;
  name: string;
  price: number;
  color: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  approved?: boolean;
  isSample?: boolean;
}

export interface ValidatedProductPayload {
  sku: string;
  sourceType: ProductSourceType;
  shopId: string;
  ownerUid: string;
  shopName: string;
  area: string;
  delivers: boolean;
  sellerName: string;
  productUrl: string;
  isAffiliate: boolean;
  category: CategoryKey;
  subtype: string;
  name: string;
  price: number;
  color: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  approved: boolean;
  isSample: boolean;
}

export function validateProductDraft(
  draft: ProductDraftInput,
): { ok: true; data: ValidatedProductPayload } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name || name.length > MAX_NAME_LEN) {
    return { ok: false, error: `Product name is required (1–${MAX_NAME_LEN} chars).` };
  }
  const sku = draft.sku.trim();
  if (!sku || sku.length > MAX_SKU_LEN) {
    return { ok: false, error: `SKU is required (1–${MAX_SKU_LEN} chars).` };
  }
  if (!ALLOWED_CATEGORIES.includes(draft.category)) {
    return { ok: false, error: 'Category must be outfit, jewellery, footwear, or bag.' };
  }
  const price = Number(draft.price);
  if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) {
    return { ok: false, error: 'Price must be a positive INR number.' };
  }
  const color = draft.color.trim();
  if (!color || color.length > MAX_COLOR_LEN) {
    return { ok: false, error: `Colour is required (1–${MAX_COLOR_LEN} chars).` };
  }

  const sourceType: ProductSourceType =
    draft.sourceType === 'online' ? 'online' : 'local_shop';
  const shopIdRaw = draft.shopId.trim();
  const shopId = shopIdRaw && ID_PATTERN.test(shopIdRaw) && shopIdRaw.length <= MAX_ID_LEN
    ? shopIdRaw
    : '';

  let shopName = '';
  let area = '';
  let delivers = false;
  let sellerName = '';
  let productUrl = '';
  let isAffiliate = false;

  if (sourceType === 'local_shop') {
    shopName = draft.shopName.trim();
    if (!shopName || shopName.length > MAX_SHOP_NAME_LEN) {
      return { ok: false, error: 'Local shop name is required.' };
    }
    area = draft.area.trim();
    if (!area || area.length > MAX_AREA_LEN) {
      return { ok: false, error: 'Area is required for local shop products.' };
    }
    delivers = Boolean(draft.delivers);
    sellerName = '';
    productUrl = '';
    isAffiliate = false;
  } else {
    sellerName = (draft.sellerName || draft.shopName).trim();
    if (!sellerName || sellerName.length > MAX_SHOP_NAME_LEN) {
      return { ok: false, error: 'Seller name is required for online products.' };
    }
    shopName = sellerName;
    const rawUrl = draft.productUrl.trim();
    const safeUrl = getSafeProductUrl(rawUrl);
    if (!rawUrl || !safeUrl || !HTTP_URL_PATTERN.test(rawUrl)) {
      return {
        ok: false,
        error: 'Valid product link (https:// or http://) is required for online products.',
      };
    }
    productUrl = rawUrl;
    isAffiliate = Boolean(draft.isAffiliate);
    area = 'Online';
    delivers = true;
  }

  const occasions = draft.occasions
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_TAG_LIST);
  const styles = draft.styles
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_TAG_LIST);

  const rawOwnerUid = (draft.ownerUid || '').trim();
  const ownerUid =
    rawOwnerUid && ID_PATTERN.test(rawOwnerUid) && rawOwnerUid.length <= MAX_ID_LEN
      ? rawOwnerUid
      : '';

  return {
    ok: true,
    data: {
      sku,
      sourceType,
      shopId,
      ownerUid,
      shopName,
      area,
      delivers,
      sellerName,
      productUrl,
      isAffiliate,
      category: draft.category,
      subtype: draft.subtype.trim().slice(0, MAX_SUBTYPE_LEN),
      name,
      price,
      color,
      occasions,
      styles,
      available: Boolean(draft.available),
      approved: Boolean(draft.approved),
      isSample: Boolean(draft.isSample),
    },
  };
}

// RFC-4180 style CSV parser supporting quoted commas and newlines
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      cell = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export interface ParsedImportRow {
  rowNumber: number;
  rawName: string;
  valid: boolean;
  error?: string;
  payload?: ValidatedProductPayload;
}

function parseBoolYesNo(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toLowerCase();
  if (['yes', 'y', 'true', '1'].includes(s)) return true;
  if (['no', 'n', 'false', '0'].includes(s)) return false;
  return fallback;
}

function parseSourceType(val: unknown): ProductSourceType {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'online' || s === 'web' || s === 'ecommerce') return 'online';
  return 'local_shop';
}

function splitListField(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  return String(val ?? '')
    .split(/[;|]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function parseImportInput(rawText: string): ParsedImportRow[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  let objects: Record<string, unknown>[] = [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    objects = list.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item),
    );
  } else {
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    objects = rows.slice(1).map((r) => {
      const rec: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        rec[h] = r[idx] ?? '';
      });
      return rec;
    });
  }

  return objects.map((obj, idx) => {
    const get = (...keys: string[]): unknown => {
      for (const k of keys) {
        if (k in obj && obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
          return obj[k];
        }
      }
      return '';
    };

    const sourceType = parseSourceType(get('sourcetype', 'source_type', 'source', 'type'));
    const rawName = String(get('name', 'productname', 'title') || `Row ${idx + 2}`);
    const draft: ProductDraftInput = {
      sku: String(get('sku', 'code') || `IMP-${idx + 1}`),
      sourceType,
      shopId: String(get('shopid', 'shop_id') || ''),
      shopName: String(get('shopname', 'shop_name', 'shop', 'sellername', 'seller_name', 'seller')),
      area: String(get('area', 'neighbourhood', 'neighborhood', 'locality')),
      delivers: parseBoolYesNo(get('delivers', 'shopdelivers', 'shop_delivers', 'delivery'), false),
      sellerName: String(get('sellername', 'seller_name', 'seller', 'shopname', 'shop_name')),
      productUrl: String(get('producturl', 'product_url', 'link', 'url')),
      isAffiliate: parseBoolYesNo(get('isaffiliate', 'is_affiliate', 'affiliate'), false),
      category: String(get('category', 'cat')).trim().toLowerCase() as CategoryKey,
      subtype: String(get('subtype', 'sub_type')),
      name: String(get('name', 'productname', 'title')),
      price: Number(String(get('price', 'mrp', 'amount')).replace(/[^0-9.]/g, '')),
      color: String(get('color', 'colour')),
      occasions: splitListField(get('occasions', 'occasion')),
      styles: splitListField(get('styles', 'style')),
      available: parseBoolYesNo(get('available', 'instock', 'active'), true),
      isSample: parseBoolYesNo(get('issample', 'is_sample', 'sample'), false),
    };

    const result = validateProductDraft(draft);
    if (!result.ok) {
      return {
        rowNumber: idx + 1,
        rawName,
        valid: false,
        error: result.error,
      };
    }
    return {
      rowNumber: idx + 1,
      rawName: result.data.name,
      valid: true,
      payload: result.data,
    };
  });
}

export const CSV_IMPORT_TEMPLATE = [
  'sku,sourceType,shopName,area,delivers,sellerName,productUrl,isAffiliate,category,subtype,name,price,color,occasions,styles,available',
  'LOC-001,local_shop,Zari Atelier,Bandra West,yes,,,,outfit,Lehenga,Sindoor Silk Bridal Lehenga,78000,Sindoor Red,Wedding / Pheras;Reception,Regal Heritage;Heirloom Zardozi,yes',
  'ONL-001,online,,,yes,Meera Online Studio,https://example.com/product/kundan-choker,yes,jewellery,Choker Set,Ivory Kundan Choker,12500,Ivory & Gold,Wedding / Pheras;Sangeet,Regal Heritage,yes',
].join('\n');

export const PHONE_PATTERN = /^[0-9+\-() ]+$/;
export const MAX_PHONE_LEN = 20;
export const MAX_ADDRESS_LEN = 400;
export const MAX_NOTE_LEN = 300;
export const REQUEST_CONSENT_TEXT =
  'I consent to sharing my name, phone, and address with this local shop to confirm availability, delivery, and charges by phone. No payment is taken here.';

export const ITEM_REQUEST_STATUSES = [
  'new',
  'confirmed',
  'delivered',
  'cancelled',
  'returned',
] as const;

export interface ItemRequestDraftInput {
  customerName: string;
  phone: string;
  address: string;
  notes: string;
  consentGiven: boolean;
}

export interface ValidatedItemRequestInput {
  customerName: string;
  phone: string;
  address: string;
  notes: string;
  consentGiven: true;
  consentText: string;
}

export function validateItemRequestDraft(
  draft: ItemRequestDraftInput,
): { ok: true; data: ValidatedItemRequestInput } | { ok: false; error: string } {
  const customerName = draft.customerName.trim();
  if (!customerName || customerName.length > MAX_SHOP_NAME_LEN) {
    return { ok: false, error: `Please enter your name (1–${MAX_SHOP_NAME_LEN} chars).` };
  }
  const phone = draft.phone.trim();
  if (
    phone.length < 7 ||
    phone.length > MAX_PHONE_LEN ||
    !PHONE_PATTERN.test(phone)
  ) {
    return {
      ok: false,
      error: 'Please enter a valid phone number (7–20 digits, spaces, +, -, or parentheses).',
    };
  }
  const address = draft.address.trim();
  if (address.length < 5 || address.length > MAX_ADDRESS_LEN) {
    return {
      ok: false,
      error: `Please enter your full address (5–${MAX_ADDRESS_LEN} chars).`,
    };
  }
  if (!draft.consentGiven) {
    return {
      ok: false,
      error: 'Please tick the consent box before submitting your request.',
    };
  }
  const notes = draft.notes.trim().slice(0, MAX_NOTE_LEN);

  return {
    ok: true,
    data: {
      customerName,
      phone,
      address,
      notes,
      consentGiven: true,
      consentText: REQUEST_CONSENT_TEXT,
    },
  };
}

export const ANALYTICS_EVENT_TYPES = ['search', 'link_click', 'order_request'] as const;
export const MAX_ANALYTICS_BUDGET_BAND_LEN = 32;

export function getBudgetBand(budget: number): string {
  if (!Number.isFinite(budget) || budget <= 0) return '';
  if (budget <= 25000) return 'Under 25k';
  if (budget <= 50000) return '25k-50k';
  if (budget <= 100000) return '50k-100k';
  if (budget <= 200000) return '100k-200k';
  return '200k+';
}

export function sanitizeAnalyticsPayload(
  input: import('../types').AnalyticsEventInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    eventType: input.eventType,
  };
  if (input.category && ALLOWED_CATEGORIES.includes(input.category)) {
    payload.category = input.category;
  }
  if (
    input.sourceType &&
    (input.sourceType === 'all' ||
      input.sourceType === 'local_shop' ||
      input.sourceType === 'online')
  ) {
    payload.sourceType = input.sourceType;
  }
  if (typeof input.isAffiliate === 'boolean') {
    payload.isAffiliate = input.isAffiliate;
  }
  if (typeof input.area === 'string') {
    const area = input.area.trim().slice(0, MAX_AREA_LEN);
    if (area) payload.area = area;
  }
  if (typeof input.occasion === 'string') {
    const occasion = input.occasion.trim().slice(0, MAX_AREA_LEN);
    if (occasion) payload.occasion = occasion;
  }
  if (typeof input.budgetBand === 'string') {
    const band = input.budgetBand.trim().slice(0, MAX_ANALYTICS_BUDGET_BAND_LEN);
    if (band) payload.budgetBand = band;
  }
  if (typeof input.productId === 'string') {
    const pid = input.productId.trim();
    if (pid && pid.length <= MAX_ID_LEN && ID_PATTERN.test(pid)) {
      payload.productId = pid;
    }
  }
  return payload;
}

export const PAYMENT_STATUSES = ['pending', 'paid', 'refunded', 'cancelled'] as const;
export const PAYMENT_METHODS = ['upi', 'bank_transfer', 'cash', 'card', 'other'] as const;
export const MAX_REFERENCE_LEN = 120;

export interface PaymentDraftInput {
  shopId: string;
  shopName: string;
  shopOwnerUid: string;
  requestId: string;
  amount: number;
  status: import('../types').PaymentStatus;
  method: import('../types').PaymentMethod;
  reference: string;
  notes: string;
}

export interface ValidatedPaymentPayload {
  shopId: string;
  shopName: string;
  shopOwnerUid: string;
  requestId: string;
  amount: number;
  currency: 'INR';
  status: import('../types').PaymentStatus;
  method: import('../types').PaymentMethod;
  reference: string;
  notes: string;
}

export function validatePaymentDraft(
  draft: PaymentDraftInput,
): { ok: true; data: ValidatedPaymentPayload } | { ok: false; error: string } {
  const shopId = draft.shopId.trim();
  if (!shopId || shopId.length > MAX_ID_LEN || !ID_PATTERN.test(shopId)) {
    return { ok: false, error: 'Please choose a valid shop.' };
  }
  const shopName = draft.shopName.trim().slice(0, MAX_SHOP_NAME_LEN);
  if (!shopName) {
    return { ok: false, error: 'Shop name is required.' };
  }
  const shopOwnerUid = draft.shopOwnerUid.trim();
  if (shopOwnerUid && (shopOwnerUid.length > MAX_ID_LEN || !ID_PATTERN.test(shopOwnerUid))) {
    return { ok: false, error: 'Invalid shop owner UID.' };
  }
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_PRICE) {
    return { ok: false, error: 'Amount must be a positive INR number.' };
  }
  if (!PAYMENT_STATUSES.includes(draft.status)) {
    return { ok: false, error: 'Invalid payment status.' };
  }
  if (!PAYMENT_METHODS.includes(draft.method)) {
    return { ok: false, error: 'Invalid payment method.' };
  }
  return {
    ok: true,
    data: {
      shopId,
      shopName,
      shopOwnerUid,
      requestId: draft.requestId.trim().slice(0, MAX_ID_LEN),
      amount,
      currency: 'INR',
      status: draft.status,
      method: draft.method,
      reference: draft.reference.trim().slice(0, MAX_REFERENCE_LEN),
      notes: draft.notes.trim().slice(0, MAX_NOTE_LEN),
    },
  };
}

// ==================== AFFILIATE PRODUCTS & EARNINGS ====================
export const HTTPS_URL_PATTERN = /^https:\/\/[^\s]+$/;
export const DATE_YYYY_MM_DD_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const MONTH_YYYY_MM_PATTERN = /^[0-9]{4}-[0-9]{2}$/;

export const AFFILIATE_BUDGET_BANDS: {
  key: import('../types').AffiliateBudgetBand;
  label: string;
  internalCap: number;
}[] = [
  { key: 'under_5k', label: 'Under ₹5,000', internalCap: 5000 },
  { key: '5k_15k', label: '₹5,000 – ₹15,000', internalCap: 15000 },
  { key: '15k_35k', label: '₹15,000 – ₹35,000', internalCap: 35000 },
  { key: '35k_75k', label: '₹35,000 – ₹75,000', internalCap: 75000 },
  { key: '75k_plus', label: '₹75,000+', internalCap: 125000 },
];

export const ALLOWED_AFFILIATE_BUDGET_BANDS = AFFILIATE_BUDGET_BANDS.map((b) => b.key);

export function getAffiliateBudgetBandLabel(
  band?: import('../types').AffiliateBudgetBand,
): string {
  return AFFILIATE_BUDGET_BANDS.find((b) => b.key === band)?.label || 'Not set';
}

export function getAffiliateBudgetBandCap(
  band?: import('../types').AffiliateBudgetBand,
): number {
  return AFFILIATE_BUDGET_BANDS.find((b) => b.key === band)?.internalCap || 0;
}

export function getSafeHttpsUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LEN || !HTTPS_URL_PATTERN.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export interface AffiliateProductDraftInput {
  id?: string;
  title: string;
  category: CategoryKey;
  subtype: string;
  color: string;
  styles: string[];
  occasions: string[];
  seller: string;
  affiliateUrl: string;
  budgetBand: import('../types').AffiliateBudgetBand;
  imageUrl: string;
  lastCheckedDate: string;
  hidden: boolean;
}

export interface ValidatedAffiliateProductPayload {
  title: string;
  category: CategoryKey;
  subtype: string;
  color: string;
  styles: string[];
  occasions: string[];
  seller: string;
  affiliateUrl: string;
  budgetBand: import('../types').AffiliateBudgetBand;
  imageUrl: string;
  lastCheckedDate: string;
  hidden: boolean;
}

export function validateAffiliateProductDraft(
  draft: AffiliateProductDraftInput,
): { ok: true; data: ValidatedAffiliateProductPayload } | { ok: false; error: string } {
  const title = draft.title.trim();
  if (!title || title.length > MAX_NAME_LEN) {
    return { ok: false, error: `Title is required (1–${MAX_NAME_LEN} chars, in your own words).` };
  }
  if (!ALLOWED_CATEGORIES.includes(draft.category)) {
    return { ok: false, error: 'Category must be outfit, jewellery, footwear, or bag.' };
  }
  const color = draft.color.trim();
  if (!color || color.length > MAX_COLOR_LEN) {
    return { ok: false, error: `Colour is required (1–${MAX_COLOR_LEN} chars).` };
  }
  const seller = draft.seller.trim();
  if (!seller || seller.length > MAX_SHOP_NAME_LEN) {
    return { ok: false, error: `Seller name is required (1–${MAX_SHOP_NAME_LEN} chars).` };
  }
  const affiliateUrl = draft.affiliateUrl.trim();
  if (!getSafeHttpsUrl(affiliateUrl)) {
    return { ok: false, error: 'Affiliate link must be a valid https:// URL with no spaces.' };
  }
  if (!ALLOWED_AFFILIATE_BUDGET_BANDS.includes(draft.budgetBand)) {
    return { ok: false, error: 'Select a valid internal budget band.' };
  }
  const rawImage = draft.imageUrl.trim();
  if (rawImage && !getSafeHttpsUrl(rawImage)) {
    return {
      ok: false,
      error: 'Optional image URL must start with https:// (use only your own hosted image).',
    };
  }
  const lastCheckedDate = draft.lastCheckedDate.trim();
  if (!DATE_YYYY_MM_DD_PATTERN.test(lastCheckedDate)) {
    return { ok: false, error: 'Last checked date must be in YYYY-MM-DD format.' };
  }
  const styles = draft.styles.map((s) => s.trim()).filter(Boolean).slice(0, MAX_TAG_LIST);
  const occasions = draft.occasions.map((s) => s.trim()).filter(Boolean).slice(0, MAX_TAG_LIST);

  return {
    ok: true,
    data: {
      title,
      category: draft.category,
      subtype: draft.subtype.trim().slice(0, MAX_SUBTYPE_LEN),
      color,
      styles,
      occasions,
      seller,
      affiliateUrl,
      budgetBand: draft.budgetBand,
      imageUrl: rawImage,
      lastCheckedDate,
      hidden: Boolean(draft.hidden),
    },
  };
}

export interface ParsedAffiliateImportRow {
  rowNumber: number;
  rawTitle: string;
  valid: boolean;
  error?: string;
  payload?: ValidatedAffiliateProductPayload;
}

function normalizeBudgetBand(raw: unknown): import('../types').AffiliateBudgetBand {
  const s = String(raw ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  if (['under_5k', 'under5k', 'low', '0_5k'].includes(s)) return 'under_5k';
  if (['5k_15k', '5_15k', '5k-15k'].includes(s)) return '5k_15k';
  if (['15k_35k', '15_35k', 'mid'].includes(s)) return '15k_35k';
  if (['35k_75k', '35_75k', 'high'].includes(s)) return '35k_75k';
  if (['75k_plus', '75k', 'over_75k', 'luxury'].includes(s)) return '75k_plus';
  return String(raw ?? '').trim() as import('../types').AffiliateBudgetBand;
}

export function parseAffiliateImportInput(rawText: string): ParsedAffiliateImportRow[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());

  return rows.slice(1).map((r, idx) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      rec[h] = r[colIdx] ?? '';
    });
    const get = (...keys: string[]): string => {
      for (const k of keys) {
        if (k in rec && rec[k].trim() !== '') return rec[k].trim();
      }
      return '';
    };

    const rawTitle = get('title', 'name') || `Row ${idx + 2}`;
    const draft: AffiliateProductDraftInput = {
      title: get('title', 'name'),
      category: get('category', 'cat').toLowerCase() as CategoryKey,
      subtype: get('subtype', 'sub_type'),
      color: get('color', 'colour'),
      styles: splitListField(get('styles', 'style')),
      occasions: splitListField(get('occasions', 'occasion')),
      seller: get('seller', 'store', 'merchant'),
      affiliateUrl: get('affiliateurl', 'affiliate_url', 'affiliatelink', 'affiliate_link', 'link', 'url'),
      budgetBand: normalizeBudgetBand(get('budgetband', 'budget_band', 'band')),
      imageUrl: get('imageurl', 'image_url', 'image'),
      lastCheckedDate: get('lastcheckeddate', 'last_checked_date', 'lastchecked', 'checkeddate') || getTodayDateString(),
      hidden: parseBoolYesNo(get('hidden'), false),
    };

    const res = validateAffiliateProductDraft(draft);
    if (!res.ok) {
      return { rowNumber: idx + 1, rawTitle, valid: false, error: res.error };
    }
    return { rowNumber: idx + 1, rawTitle: res.data.title, valid: true, payload: res.data };
  });
}

export const AFFILIATE_CSV_TEMPLATE =
  'title,category,subtype,color,styles,occasions,seller,affiliateUrl,budgetBand,imageUrl,lastCheckedDate,hidden\n';

export interface EarningDraftInput {
  id?: string;
  month: string;
  program: string;
  amount: number;
  ordersReported: number;
  notes: string;
}

export interface ValidatedEarningPayload {
  month: string;
  program: string;
  amount: number;
  currency: 'INR';
  ordersReported: number;
  notes: string;
}

export function validateEarningDraft(
  draft: EarningDraftInput,
): { ok: true; data: ValidatedEarningPayload } | { ok: false; error: string } {
  const month = draft.month.trim();
  if (!MONTH_YYYY_MM_PATTERN.test(month)) {
    return { ok: false, error: 'Month must be in YYYY-MM format (e.g. 2026-12).' };
  }
  const program = draft.program.trim();
  if (!program || program.length > MAX_SHOP_NAME_LEN) {
    return { ok: false, error: `Affiliate program or seller is required (1–${MAX_SHOP_NAME_LEN} chars).` };
  }
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_PRICE) {
    return { ok: false, error: 'Commission amount must be 0 or greater.' };
  }
  const ordersReported = Number(draft.ordersReported || 0);
  if (!Number.isFinite(ordersReported) || ordersReported < 0 || ordersReported > 1000000) {
    return { ok: false, error: 'Reported orders must be 0 or greater.' };
  }
  return {
    ok: true,
    data: {
      month,
      program,
      amount,
      currency: 'INR',
      ordersReported: Math.floor(ordersReported),
      notes: draft.notes.trim().slice(0, MAX_NOTE_LEN),
    },
  };
}
