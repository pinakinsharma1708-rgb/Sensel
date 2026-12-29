import { CATEGORIES } from '../data/marketplaceData';
import type { CategoryKey, CuratedLook, ProductRecord } from '../types';
import { ID_PATTERN, MAX_ID_LEN } from './validation';

const MAX_SHARED_IDS = 8;

export interface ParsedSharedLook {
  look: CuratedLook | null;
  missingIds: string[];
  hadShareParam: boolean;
}

export function buildShareLookUrl(
  look: CuratedLook,
  occasion?: string,
  area?: string,
): string {
  const orderedIds = look.neededCategories
    .map((catKey) => look.items[catKey]?.id)
    .filter((id): id is string => Boolean(id) && ID_PATTERN.test(id!) && id!.length <= MAX_ID_LEN);

  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('buy', orderedIds.join(','));
  if (look.title) url.searchParams.set('t', look.title.slice(0, 80));
  if (occasion || look.occasion) {
    url.searchParams.set('o', String(occasion || look.occasion).slice(0, 80));
  }
  if (area || look.area) {
    url.searchParams.set('a', String(area || look.area).slice(0, 80));
  }
  return url.toString();
}

export function getShareIdsFromLocation(): string[] | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('buy');
    if (!raw) return null;
    const ids = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 1 && s.length <= MAX_ID_LEN && ID_PATTERN.test(s))
      .slice(0, MAX_SHARED_IDS);
    return ids.length > 0 ? ids : [];
  } catch {
    return null;
  }
}

export function resolveSharedLook(catalog: ProductRecord[]): ParsedSharedLook {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('buy');
  if (!raw) {
    return { look: null, missingIds: [], hadShareParam: false };
  }

  const ids = getShareIdsFromLocation() || [];
  const byId = new Map<string, ProductRecord>();
  catalog.forEach((p) => {
    if (p.available) byId.set(p.id, p);
  });

  const items: Partial<Record<CategoryKey, ProductRecord>> = {};
  const neededCategories: CategoryKey[] = [];
  const missingIds: string[] = [];

  for (const id of ids) {
    const found = byId.get(id);
    if (!found) {
      missingIds.push(id);
      continue;
    }
    if (!items[found.category]) {
      items[found.category] = found;
      neededCategories.push(found.category);
    }
  }

  if (neededCategories.length === 0) {
    return { look: null, missingIds: ids, hadShareParam: true };
  }

  // Order categories canonically
  const orderedCats = CATEGORIES.map((c) => c.key).filter((k) =>
    neededCategories.includes(k),
  );
  const resolvedItems = orderedCats
    .map((k) => items[k])
    .filter((it): it is ProductRecord => Boolean(it));
  const hasAffiliateItems = resolvedItems.some((it) => Boolean(it.isAffiliateListing));
  const pricedItems = resolvedItems.filter((it) => !it.isAffiliateListing);
  const totalPrice = pricedItems.reduce((sum, it) => sum + Number(it.price || 0), 0);
  const sellerKeys = new Set(
    resolvedItems.map(
      (it) => it.shopId || `${it.sourceType}:${it.sellerName || it.shopName}`,
    ),
  );
  const signature = orderedCats.map((k) => `${k}:${items[k]?.id || ''}`).join('|');

  const safeTitle = (params.get('t') || '').trim().slice(0, 80) || 'Shared Look';
  const safeOccasion = (params.get('o') || '').trim().slice(0, 80) || undefined;
  const safeArea = (params.get('a') || '').trim().slice(0, 80) || undefined;

  return {
    hadShareParam: true,
    missingIds,
    look: {
      id: `SHARED-${signature}`,
      lookNumber: 1,
      title: safeTitle,
      subtitle: 'Shared complete look',
      neededCategories: orderedCats,
      ownedCategories: [],
      skippedCategories: [],
      items,
      totalPrice,
      hasAffiliateItems,
      pricedItemCount: pricedItems.length,
      sellerCount: sellerKeys.size,
      saved: false,
      signature,
      occasion: safeOccasion,
      area: safeArea,
    },
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function clearShareParamsFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('buy');
    url.searchParams.delete('t');
    url.searchParams.delete('o');
    url.searchParams.delete('a');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore history errors
  }
}
