import {
  ALL_AREAS_LABEL,
  CATEGORIES,
  COLOR_PALETTE,
  NEUTRAL_METALLICS,
} from '../data/marketplaceData';
import type {
  CategoryKey,
  CuratedLook,
  CurationResult,
  MatchSignals,
  ProductRecord,
  ShopperRequest,
} from '../types';
import { getAffiliateBudgetBandCap, getSafeHttpsUrl } from './validation';

export function isAffiliateListingItem(item: Partial<ProductRecord>): boolean {
  return Boolean(item.isAffiliateListing);
}

// Internal estimate used ONLY by fixed rules to choose items within budget.
// Never displayed as a product price to shoppers.
export function getItemBudgetEstimate(item: ProductRecord): number {
  if (item.isAffiliateListing) {
    return getAffiliateBudgetBandCap(item.budgetBand);
  }
  return item.price;
}

export function formatINR(amount: number | null | undefined): string {
  return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

export function getColorHex(colorName: string): string {
  return COLOR_PALETTE.find((c) => c.name === colorName)?.hex || '#C8A96A';
}

export function getEffectiveBudget(
  request: ShopperRequest,
  signals: MatchSignals,
): number {
  if (signals.maxPriceCeiling !== null) {
    return Math.min(request.budget, signals.maxPriceCeiling);
  }
  return request.budget;
}

export function getItemVisualSrc(
  item: Pick<ProductRecord, 'color' | 'category' | 'subtype' | 'imageUrl'>,
): string {
  const safeOwnImg = getSafeHttpsUrl(item.imageUrl);
  if (safeOwnImg) return safeOwnImg;
  const hex = getColorHex(item.color);
  const isLight = [
    'Ivory & Gold',
    'Blush Pastel',
    'Marigold Yellow',
    'Champagne Gold',
    'Sage Mint',
  ].includes(item.color);
  const stroke = isLight ? '#7a5b24' : '#f5dca0';
  const bg = isLight ? '#f4efe7' : '#f7f2ec';

  let shape = '';
  if (item.category === 'outfit') {
    shape = item.subtype.toLowerCase().includes('saree')
      ? `<path d="M40 22 L80 22 L75 44 L88 102 L32 102 L45 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M40 22 L78 56 L72 62 L38 30 Z" fill="${stroke}" opacity="0.55"/>`
      : `<path d="M46 20 L74 20 L69 44 L51 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M50 45 L70 45 L94 102 L26 102 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M32 95 Q60 89 88 95" fill="none" stroke="${stroke}" stroke-width="2.2"/>`;
  } else if (item.category === 'jewellery') {
    shape = `<path d="M28 32 Q60 82 92 32" fill="none" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/><circle cx="60" cy="68" r="8" fill="${hex}" stroke="${stroke}" stroke-width="2"/>`;
  } else if (item.category === 'footwear') {
    shape = `<path d="M22 76 Q32 54 50 62 Q72 68 96 52 Q100 66 86 78 Q52 86 22 76 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.8"/>`;
  } else {
    shape = `<path d="M48 26 Q60 16 72 26" fill="none" stroke="${stroke}" stroke-width="2.5"/><path d="M50 44 C30 58 32 94 60 94 C88 94 90 58 70 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.8"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="60" r="46" fill="#fff" opacity="0.58"/>${shape}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function matchesStyleWords(
  item: ProductRecord,
  wantedStyles: string[],
  avoidStylesSet: Set<string>,
): boolean {
  const itemStyles = item.styles.map((s) => s.toLowerCase());
  if (avoidStylesSet.size > 0) {
    const allInAvoid =
      itemStyles.length > 0 && itemStyles.every((is) => avoidStylesSet.has(is));
    if (allInAvoid) return false;
  }
  if (!wantedStyles.length) return true;
  return wantedStyles.some((w) => {
    const lw = w.toLowerCase();
    if (avoidStylesSet.has(lw)) return false;
    return itemStyles.some((is) => is === lw || is.includes(lw) || lw.includes(is));
  });
}

function accessoryCoordinatesWith(
  acc: ProductRecord,
  outfitColor: string | null,
  useColors: string[],
  avoidSet: Set<string>,
): boolean {
  if (useColors.length > 0) {
    if (useColors.includes(acc.color)) return true;
    if (outfitColor && acc.color === outfitColor) return true;
    if (NEUTRAL_METALLICS.includes(acc.color) && !avoidSet.has(acc.color)) return true;
    return false;
  }
  if (!outfitColor) return true;
  if (acc.color === outfitColor) return true;
  if (NEUTRAL_METALLICS.includes(acc.color) && !avoidSet.has(acc.color)) return true;
  return false;
}

function scoreCombination(
  itemsMap: Partial<Record<CategoryKey, ProductRecord>>,
  budget: number,
  activeUseColors: string[],
  request: ShopperRequest,
  signals: MatchSignals,
): number {
  let score = 0;
  const items = Object.values(itemsMap).filter((x): x is ProductRecord => Boolean(x));
  const outfitColor = itemsMap.outfit ? itemsMap.outfit.color : null;

  for (const it of items) {
    if (activeUseColors.includes(it.color)) score += 30;
    else if (outfitColor && it.color === outfitColor) score += 22;
    else if (NEUTRAL_METALLICS.includes(it.color)) score += 12;

    if (request.styleWords.length > 0) {
      const itemStyles = it.styles.map((s) => s.toLowerCase());
      for (const w of request.styleWords) {
        if (itemStyles.some((is) => is.includes(w.toLowerCase()))) score += 15;
      }
    }
    if (signals.boostedIds.has(it.id)) score += 28;
  }
  const sum = items.reduce((s, it) => s + getItemBudgetEstimate(it), 0);
  score += Math.round((sum / Math.max(budget, 1)) * 12);
  return score;
}

interface Combo {
  items: Partial<Record<CategoryKey, ProductRecord>>;
  totalPrice: number;
  score: number;
  signature: string;
}

function pickDistinctLooks(
  sortedCombos: Combo[],
  neededCategories: { key: CategoryKey; label: string }[],
): Combo[] {
  const hasOutfit = neededCategories.some((c) => c.key === 'outfit');
  const chosen: Combo[] = [];
  const usedSignatures = new Set<string>();
  const usedOutfitIds = new Set<string>();
  const usedItemIds = new Set<string>();

  // Pass 1: completely distinct outfits AND distinct accessories
  for (const combo of sortedCombos) {
    if (chosen.length === 3) break;
    if (usedSignatures.has(combo.signature)) continue;
    const outfitId = combo.items.outfit?.id;
    if (hasOutfit && outfitId && usedOutfitIds.has(outfitId)) continue;
    const sharesAcc = neededCategories
      .filter((c) => c.key !== 'outfit')
      .some((c) => {
        const id = combo.items[c.key]?.id;
        return id ? usedItemIds.has(id) : false;
      });
    if (sharesAcc) continue;

    chosen.push(combo);
    usedSignatures.add(combo.signature);
    if (hasOutfit && outfitId) usedOutfitIds.add(outfitId);
    neededCategories.forEach((c) => {
      const id = combo.items[c.key]?.id;
      if (id) usedItemIds.add(id);
    });
  }

  // Pass 2: distinct outfits (allow accessory reuse only if needed)
  if (chosen.length < 3 && hasOutfit) {
    for (const combo of sortedCombos) {
      if (chosen.length === 3) break;
      if (usedSignatures.has(combo.signature)) continue;
      const outfitId = combo.items.outfit?.id;
      if (outfitId && usedOutfitIds.has(outfitId)) continue;
      chosen.push(combo);
      usedSignatures.add(combo.signature);
      if (outfitId) usedOutfitIds.add(outfitId);
    }
  }

  // Pass 3: distinct signatures
  if (chosen.length < 3) {
    for (const combo of sortedCombos) {
      if (chosen.length === 3) break;
      if (usedSignatures.has(combo.signature)) continue;
      chosen.push(combo);
      usedSignatures.add(combo.signature);
    }
  }

  return chosen;
}

export function curateLooksWithRules(
  catalog: ProductRecord[],
  request: ShopperRequest,
  signals: MatchSignals,
  savedLooks: CuratedLook[],
): CurationResult {
  const neededCategories = CATEGORIES.filter((c) => request.itemStatus[c.key] === 'need');
  const ownedCategories = CATEGORIES.filter((c) => request.itemStatus[c.key] === 'owned');
  const skippedCategories = CATEGORIES.filter((c) => request.itemStatus[c.key] === 'skip');

  const isAreaFiltered =
    request.sourceFilter !== 'online' &&
    Boolean(request.area && request.area !== ALL_AREAS_LABEL);

  const scopedCatalog = catalog.filter((p) => {
    if (request.sourceFilter === 'local_shop' && p.sourceType !== 'local_shop') {
      return false;
    }
    if (request.sourceFilter === 'online' && p.sourceType !== 'online') {
      return false;
    }
    if (p.sourceType === 'local_shop') {
      if (isAreaFiltered && p.area !== request.area) return false;
      if (request.deliversOnly && !p.delivers) return false;
    }
    return true;
  });

  const baseEmpty = (failureReason: string): CurationResult => ({
    looks: [],
    ownedCategories,
    skippedCategories,
    neededCategories,
    totalValidFound: 0,
    failureReason,
    partialReason: '',
    scopeCount: scopedCatalog.length,
  });

  if (neededCategories.length === 0) {
    return baseEmpty(
      'No categories are marked as "Need this". Mark at least one item category as needed so SENSEL can assemble looks for you.',
    );
  }

  const effectiveBudget = getEffectiveBudget(request, signals);
  const avoidSet = new Set([...request.avoidColors, ...signals.avoidMoreColors]);
  const excludedIds = new Set([...signals.excludedShownIds, ...signals.excludedFeedbackIds]);

  // Funnel 1: Available listings in selected source/area excluding shown/rejected items
  const availByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const allInScope = scopedCatalog.filter(
      (p) =>
        p.category === cat.key &&
        p.available &&
        (p.isAffiliateListing ? getAffiliateBudgetBandCap(p.budgetBand) > 0 : p.price > 0),
    );
    if (allInScope.length === 0) {
      return baseEmpty(
        isAreaFiltered
          ? `No available "${cat.label}" listings match ${request.area}${request.deliversOnly ? ' with local delivery' : ''}. Switch Area to "${ALL_AREAS_LABEL}" or include online sellers.`
          : `No available "${cat.label}" listings match your current source filter.`,
      );
    }
    const remaining = allInScope.filter((p) => !excludedIds.has(p.id));
    if (remaining.length === 0) {
      return baseEmpty(
        `All matching "${cat.label}" listings have already been shown or skipped in this browsing session. Reset excluded items to view them again.`,
      );
    }
    availByCat[cat.key] = remaining;
  }

  // Funnel 2: Avoided colours
  const nonAvoidedByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (availByCat[cat.key] || []).filter((p) => !avoidSet.has(p.color));
    if (list.length === 0) {
      return baseEmpty(
        `All remaining "${cat.label}" items in ${isAreaFiltered ? request.area : 'this city'} fall under your avoided colour(s): ${Array.from(avoidSet).join(', ')}.`,
      );
    }
    nonAvoidedByCat[cat.key] = list;
  }

  // Funnel 3: Occasion match
  const occasionByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (nonAvoidedByCat[cat.key] || []).filter((p) =>
      p.occasions.includes(request.occasion),
    );
    if (list.length === 0) {
      return baseEmpty(
        `No remaining "${cat.label}" items match "${request.occasion}"${isAreaFiltered ? ` in ${request.area}` : ''}. Try switching Area or clearing excluded items.`,
      );
    }
    occasionByCat[cat.key] = list;
  }

  // Funnel 4: Style match
  const activeWantedStyles = request.styleWords.filter(
    (w) => !signals.avoidStyleTags.has(w.toLowerCase()),
  );
  const styleByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (occasionByCat[cat.key] || []).filter((p) =>
      matchesStyleWords(p, activeWantedStyles, signals.avoidStyleTags),
    );
    if (list.length === 0) {
      return baseEmpty(
        `No remaining "${cat.label}" items for "${request.occasion}"${isAreaFiltered ? ` in ${request.area}` : ''} match the selected style words.`,
      );
    }
    styleByCat[cat.key] = list;
  }

  // Funnel 5: Preferred colour match
  const colorByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  const activeUseColors = request.useColors.filter((c) => !avoidSet.has(c));
  for (const cat of neededCategories) {
    const pool = styleByCat[cat.key] || [];
    if (request.useColors.length > 0) {
      if (cat.key === 'outfit') {
        const list =
          activeUseColors.length > 0
            ? pool.filter((p) => activeUseColors.includes(p.color))
            : pool;
        if (list.length === 0) {
          return baseEmpty(
            `No remaining Outfit matches "${request.occasion}", your style words, and preferred colour(s) [${activeUseColors.join(', ')}]${isAreaFiltered ? ` in ${request.area}` : ''}.`,
          );
        }
        colorByCat[cat.key] = list;
      } else {
        const list = pool.filter((p) =>
          accessoryCoordinatesWith(p, null, activeUseColors, avoidSet),
        );
        if (list.length === 0) {
          return baseEmpty(
            `No remaining "${cat.label}" coordinates with your colour preferences for "${request.occasion}"${isAreaFiltered ? ` in ${request.area}` : ''}.`,
          );
        }
        colorByCat[cat.key] = list;
      }
    } else {
      colorByCat[cat.key] = pool;
    }
  }

  // Funnel 6: Minimum total check against budget ceiling (using internal budget band for affiliate items)
  const cheapestItems = neededCategories.map((cat) => {
    const sorted = [...(colorByCat[cat.key] || [])].sort(
      (a, b) => getItemBudgetEstimate(a) - getItemBudgetEstimate(b),
    );
    return { label: cat.label, item: sorted[0] };
  });
  const minPossibleTotal = cheapestItems.reduce(
    (sum, x) => sum + getItemBudgetEstimate(x.item),
    0,
  );

  if (minPossibleTotal > effectiveBudget) {
    const breakdown = cheapestItems
      .map((x) =>
        x.item.isAffiliateListing
          ? `${x.label}: ${x.item.name} (affiliate item — budget band)`
          : `${x.label}: ${x.item.name} (${formatINR(x.item.price)})`,
      )
      .join(' + ');
    return baseEmpty(
      `No complete look fits within your ${formatINR(effectiveBudget)} budget ceiling based on shop prices and affiliate budget bands (${breakdown}).`,
    );
  }

  // Funnel 7: Enumerate valid coordinated combinations <= effectiveBudget
  const sortedPools: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    sortedPools[cat.key] = [...(colorByCat[cat.key] || [])].sort(
      (a, b) => getItemBudgetEstimate(a) - getItemBudgetEstimate(b),
    );
  }

  const validCombos: Combo[] = [];
  const MAX_COMBOS = 6000;
  const MAX_PER_LEAD = 60;

  // Explore every eligible leading item (e.g., outfit) so higher-scoring options
  // aren't starved out when an earlier cheap item produces many accessory pairs.
  const leadCatKey = neededCategories[0].key;
  const leadCandidates = sortedPools[leadCatKey] || [];
  for (const leadCandidate of leadCandidates) {
    const leadEstimate = getItemBudgetEstimate(leadCandidate);
    if (leadEstimate > effectiveBudget) break;
    let leadCombos: Combo[] = [];
    const chosenMap: Partial<Record<CategoryKey, ProductRecord>> = {
      [leadCatKey]: leadCandidate,
    };

    const searchFrom = (catIdx: number, runningSum: number) => {
      if (leadCombos.length >= MAX_PER_LEAD * 4) return;
      if (catIdx === neededCategories.length) {
        const score = scoreCombination(
          chosenMap,
          effectiveBudget,
          activeUseColors,
          request,
          signals,
        );
        const signature = neededCategories
          .map((c) => `${c.key}:${chosenMap[c.key]?.id || ''}`)
          .join('|');
        leadCombos.push({
          items: { ...chosenMap },
          totalPrice: runningSum,
          score,
          signature,
        });
        return;
      }

      const catKey = neededCategories[catIdx].key;
      const outfitColor = chosenMap.outfit ? chosenMap.outfit.color : null;
      for (const candidate of sortedPools[catKey] || []) {
        const candEstimate = getItemBudgetEstimate(candidate);
        if (runningSum + candEstimate > effectiveBudget) break;
        if (
          catKey !== 'outfit' &&
          !accessoryCoordinatesWith(candidate, outfitColor, activeUseColors, avoidSet)
        ) {
          continue;
        }
        chosenMap[catKey] = candidate;
        searchFrom(catIdx + 1, runningSum + candEstimate);
        delete chosenMap[catKey];
      }
    };

    searchFrom(1, leadEstimate);
    if (leadCombos.length > MAX_PER_LEAD) {
      leadCombos.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.totalPrice !== a.totalPrice) return b.totalPrice - a.totalPrice;
        return a.signature.localeCompare(b.signature);
      });
      leadCombos = leadCombos.slice(0, MAX_PER_LEAD);
    }
    for (const c of leadCombos) {
      if (validCombos.length >= MAX_COMBOS) break;
      validCombos.push(c);
    }
  }

  if (validCombos.length === 0) {
    return baseEmpty(
      `Matching items exist individually, but no colour-coordinated combination fits within ${formatINR(effectiveBudget)}.`,
    );
  }

  validCombos.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalPrice !== a.totalPrice) return b.totalPrice - a.totalPrice;
    return a.signature.localeCompare(b.signature);
  });

  const selectedCombos = pickDistinctLooks(validCombos, neededCategories);
  const lookTitles = [
    { title: 'Signature Edit', subtitle: 'Closest match to your rules under budget' },
    { title: 'Alternative Pairing', subtitle: 'Distinct silhouette and seller mix' },
    { title: 'Balanced Option', subtitle: 'Different pairing and price balance' },
  ];

  const looks: CuratedLook[] = selectedCombos.map((combo, idx) => {
    const comboItems = Object.values(combo.items).filter(
      (it): it is ProductRecord => Boolean(it),
    );
    const sellerKeys = new Set(
      comboItems.map(
        (it) => it.shopId || `${it.sourceType}:${it.sellerName || it.shopName}`,
      ),
    );
    const hasAffiliateItems = comboItems.some((it) => Boolean(it.isAffiliateListing));
    const pricedItems = comboItems.filter((it) => !it.isAffiliateListing);
    const confirmedSubtotal = pricedItems.reduce((s, it) => s + it.price, 0);
    return {
      id: `LOOK-${idx + 1}-${combo.signature}`,
      lookNumber: idx + 1,
      title: lookTitles[idx].title,
      subtitle: lookTitles[idx].subtitle,
      neededCategories: neededCategories.map((c) => c.key),
      ownedCategories: ownedCategories.map((c) => c.label),
      skippedCategories: skippedCategories.map((c) => c.label),
      items: combo.items,
      totalPrice: confirmedSubtotal,
      hasAffiliateItems,
      pricedItemCount: pricedItems.length,
      sellerCount: sellerKeys.size,
      saved: savedLooks.some((l) => l.signature === combo.signature),
      signature: combo.signature,
    };
  });

  const partialReason =
    looks.length < 3
      ? `Only ${looks.length} distinct complete look(s) remain under your active filters and ${formatINR(effectiveBudget)} ceiling.`
      : '';

  return {
    looks,
    ownedCategories,
    skippedCategories,
    neededCategories,
    totalValidFound: validCombos.length,
    failureReason: '',
    partialReason,
    scopeCount: scopedCatalog.length,
  };
}
