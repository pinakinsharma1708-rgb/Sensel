import { CATEGORIES, COLOR_PALETTE, NEUTRAL_METALLICS } from '../data/constants';
import type {
  CategoryKey,
  CsvProductRow,
  CuratedLook,
  CurationResult,
  ProductRecord,
  RequestState,
  SessionSignals,
} from '../types';

export function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatINR(amount: number | null | undefined): string {
  return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

export function getColorHex(colorName: string): string {
  return COLOR_PALETTE.find((c) => c.name === colorName)?.hex || '#C8A96A';
}

export function formatCheckedDate(dateStr?: string): string {
  if (!dateStr) return 'Not checked yet';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getEffectiveBudget(
  requestState: RequestState,
  signals: SessionSignals,
): number {
  let effective = Math.min(
    requestState.budget,
    Math.floor(requestState.budget * signals.budgetMultiplier),
  );
  if (signals.maxPriceCeiling !== null) {
    effective = Math.min(effective, signals.maxPriceCeiling);
  }
  return effective;
}

export function getItemVisualSrc(item: Pick<ProductRecord, 'photoDataUrl' | 'color' | 'category' | 'subtype'>): string {
  if (item.photoDataUrl) return item.photoDataUrl;
  const hex = getColorHex(item.color);
  const isLight = [
    'Ivory & Gold',
    'Blush Pastel',
    'Marigold Yellow',
    'Champagne Gold',
    'Sage Mint',
  ].includes(item.color);
  const stroke = isLight ? '#7a5b24' : '#f5dca0';
  const bg = isLight ? '#f4ece0' : '#faf4ec';

  let shape = '';
  if (item.category === 'outfit') {
    shape = (item.subtype || '').toLowerCase().includes('saree')
      ? `<path d="M40 22 L80 22 L75 44 L88 102 L32 102 L45 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M40 22 L78 56 L72 62 L38 30 Z" fill="${stroke}" opacity="0.55"/>`
      : `<path d="M46 20 L74 20 L69 44 L51 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M50 45 L70 45 L94 102 L26 102 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.6"/><path d="M32 95 Q60 89 88 95" fill="none" stroke="${stroke}" stroke-width="2.2"/>`;
  } else if (item.category === 'jewellery') {
    shape = `<path d="M28 32 Q60 82 92 32" fill="none" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/><circle cx="60" cy="68" r="8" fill="${hex}" stroke="${stroke}" stroke-width="2"/>`;
  } else if (item.category === 'footwear') {
    shape = `<path d="M22 76 Q32 54 50 62 Q72 68 96 52 Q100 66 86 78 Q52 86 22 76 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.8"/>`;
  } else {
    shape = `<path d="M48 26 Q60 16 72 26" fill="none" stroke="${stroke}" stroke-width="2.5"/><path d="M50 44 C30 58 32 94 60 94 C88 94 90 58 70 44 Z" fill="${hex}" stroke="${stroke}" stroke-width="1.8"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="60" r="46" fill="#fff" opacity="0.55"/>${shape}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function isProductAvailable(p: ProductRecord): boolean {
  return (
    Boolean(p) &&
    p.available === true &&
    typeof p.price === 'number' &&
    Number.isFinite(p.price) &&
    p.price > 0
  );
}

function matchesStyleWords(
  item: ProductRecord,
  wantedStyles: string[],
  avoidStylesSet: Set<string>,
): boolean {
  const itemStyles = (item.styles || []).map((s) => s.toLowerCase());
  if (avoidStylesSet.size > 0) {
    const allInAvoid = itemStyles.length > 0 && itemStyles.every((is) => avoidStylesSet.has(is));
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
  requestState: RequestState,
  signals: SessionSignals,
): number {
  let score = 0;
  const items = Object.values(itemsMap).filter((x): x is ProductRecord => Boolean(x));
  const outfitColor = itemsMap.outfit ? itemsMap.outfit.color : null;

  for (const it of items) {
    if (activeUseColors.includes(it.color)) score += 30;
    else if (outfitColor && it.color === outfitColor) score += 22;
    else if (NEUTRAL_METALLICS.includes(it.color)) score += 12;

    if (requestState.styleWords.length > 0) {
      const itemStyles = (it.styles || []).map((s) => s.toLowerCase());
      for (const w of requestState.styleWords) {
        if (itemStyles.some((is) => is.includes(w.toLowerCase()))) score += 15;
      }
    }
    if (signals.boostedIds.has(it.id)) score += 28;
  }
  const sum = items.reduce((s, it) => s + it.price, 0);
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
  requestState: RequestState,
  signals: SessionSignals,
  lovedLooks: CuratedLook[],
): CurationResult {
  const skippedCategories = CATEGORIES.filter((c) => requestState.owned[c.key]);
  const neededCategories = CATEGORIES.filter((c) => !requestState.owned[c.key]);

  if (neededCategories.length === 0) {
    return {
      looks: [],
      skippedCategories,
      totalValidFound: 0,
      partialReason: '',
      failureReason:
        'All 4 categories are marked as already owned. Uncheck at least one category so SENSEL can build a look.',
    };
  }

  const effectiveBudget = getEffectiveBudget(requestState, signals);
  const avoidSet = new Set([...requestState.avoidColors, ...signals.avoidMoreColors]);
  const excludedIds = new Set([...signals.excludedShownIds, ...signals.excludedFeedbackIds]);

  // Funnel 1: Available products excluding shown/rejected items
  const availByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const allAvail = catalog.filter((p) => p.category === cat.key && isProductAvailable(p));
    if (allAvail.length === 0) {
      return {
        looks: [],
        skippedCategories,
        totalValidFound: 0,
        partialReason: '',
        failureReason: `No products are marked Available in "${cat.label}". Mark at least one ${cat.label} as Available in Catalog Management.`,
      };
    }
    const remaining = allAvail.filter((p) => !excludedIds.has(p.id));
    if (remaining.length === 0) {
      return {
        looks: [],
        skippedCategories,
        totalValidFound: 0,
        partialReason: '',
        failureReason: `All available "${cat.label}" items have already been shown or rejected in this session. Tap "Reset Excluded / Shown Items" or start a new brief.`,
      };
    }
    availByCat[cat.key] = remaining;
  }

  // Funnel 2: Exclude avoided colours
  const nonAvoidedByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (availByCat[cat.key] || []).filter((p) => !avoidSet.has(p.color));
    if (list.length === 0) {
      return {
        looks: [],
        skippedCategories,
        totalValidFound: 0,
        partialReason: '',
        failureReason: `All remaining "${cat.label}" items are in avoided colour(s): ${Array.from(avoidSet).join(', ')}.`,
      };
    }
    nonAvoidedByCat[cat.key] = list;
  }

  // Funnel 3: Occasion match
  const occasionByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (nonAvoidedByCat[cat.key] || []).filter(
      (p) => Array.isArray(p.occasions) && p.occasions.includes(requestState.occasion),
    );
    if (list.length === 0) {
      return {
        looks: [],
        skippedCategories,
        totalValidFound: 0,
        partialReason: '',
        failureReason: `No remaining available "${cat.label}" items match the occasion "${requestState.occasion}".`,
      };
    }
    occasionByCat[cat.key] = list;
  }

  // Funnel 4: Style words match
  const activeWantedStyles = requestState.styleWords.filter(
    (w) => !signals.avoidStyleTags.has(w.toLowerCase()),
  );
  const styleByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    const list = (occasionByCat[cat.key] || []).filter((p) =>
      matchesStyleWords(p, activeWantedStyles, signals.avoidStyleTags),
    );
    if (list.length === 0) {
      return {
        looks: [],
        skippedCategories,
        totalValidFound: 0,
        partialReason: '',
        failureReason: `No remaining available "${cat.label}" items for "${requestState.occasion}" match the requested style rules.`,
      };
    }
    styleByCat[cat.key] = list;
  }

  // Funnel 5: Preferred colours match
  const colorByCat: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  const activeUseColors = requestState.useColors.filter((c) => !avoidSet.has(c));
  for (const cat of neededCategories) {
    const pool = styleByCat[cat.key] || [];
    if (requestState.useColors.length > 0) {
      if (cat.key === 'outfit') {
        const list =
          activeUseColors.length > 0
            ? pool.filter((p) => activeUseColors.includes(p.color))
            : pool;
        if (list.length === 0) {
          return {
            looks: [],
            skippedCategories,
            totalValidFound: 0,
            partialReason: '',
            failureReason: `No remaining available Outfit matches "${requestState.occasion}", style rules, AND preferred colour(s) [${activeUseColors.join(', ')}].`,
          };
        }
        colorByCat[cat.key] = list;
      } else {
        const list = pool.filter((p) =>
          accessoryCoordinatesWith(p, null, activeUseColors, avoidSet),
        );
        if (list.length === 0) {
          return {
            looks: [],
            skippedCategories,
            totalValidFound: 0,
            partialReason: '',
            failureReason: `No remaining available "${cat.label}" coordinates with your colour constraints for "${requestState.occasion}".`,
          };
        }
        colorByCat[cat.key] = list;
      }
    } else {
      colorByCat[cat.key] = pool;
    }
  }

  // Funnel 6: Minimum possible total vs budget ceiling
  const cheapestItems = neededCategories.map((cat) => {
    const sorted = [...(colorByCat[cat.key] || [])].sort((a, b) => a.price - b.price);
    return { label: cat.label, item: sorted[0] };
  });
  const minPossibleTotal = cheapestItems.reduce((sum, x) => sum + x.item.price, 0);

  if (minPossibleTotal > effectiveBudget) {
    const breakdown = cheapestItems
      .map((x) => `${x.label}: ${x.item.name} (${formatINR(x.item.price)})`)
      .join(' + ');
    return {
      looks: [],
      skippedCategories,
      totalValidFound: 0,
      partialReason: '',
      failureReason: `No complete look fits within your ${formatINR(effectiveBudget)} budget ceiling. The cheapest remaining matching items total ${formatINR(minPossibleTotal)} (${breakdown}), exceeding budget by ${formatINR(minPossibleTotal - effectiveBudget)}.`,
    };
  }

  // Funnel 7: Enumerate valid combinations <= effectiveBudget
  const sortedPools: Partial<Record<CategoryKey, ProductRecord[]>> = {};
  for (const cat of neededCategories) {
    sortedPools[cat.key] = [...(colorByCat[cat.key] || [])].sort((a, b) => a.price - b.price);
  }

  const validCombos: Combo[] = [];
  const MAX_COMBOS = 350;

  function searchCombinations(
    catIdx: number,
    chosenMap: Partial<Record<CategoryKey, ProductRecord>>,
    runningSum: number,
  ) {
    if (validCombos.length >= MAX_COMBOS) return;
    if (catIdx === neededCategories.length) {
      const score = scoreCombination(
        chosenMap,
        effectiveBudget,
        activeUseColors,
        requestState,
        signals,
      );
      const signature = neededCategories
        .map((c) => `${c.key}:${chosenMap[c.key]?.id || ''}`)
        .join('|');
      validCombos.push({ items: { ...chosenMap }, totalPrice: runningSum, score, signature });
      return;
    }

    const catKey = neededCategories[catIdx].key;
    const outfitColor = chosenMap.outfit ? chosenMap.outfit.color : null;
    for (const candidate of sortedPools[catKey] || []) {
      if (runningSum + candidate.price > effectiveBudget) break;
      if (
        catKey !== 'outfit' &&
        !accessoryCoordinatesWith(candidate, outfitColor, activeUseColors, avoidSet)
      ) {
        continue;
      }
      chosenMap[catKey] = candidate;
      searchCombinations(catIdx + 1, chosenMap, runningSum + candidate.price);
      delete chosenMap[catKey];
    }
  }

  searchCombinations(0, {}, 0);

  if (validCombos.length === 0) {
    return {
      looks: [],
      skippedCategories,
      totalValidFound: 0,
      partialReason: '',
      failureReason: `Matching items exist individually, but no colour-coordinated combination fits within ${formatINR(effectiveBudget)}.`,
    };
  }

  validCombos.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalPrice !== a.totalPrice) return b.totalPrice - a.totalPrice;
    return a.signature.localeCompare(b.signature);
  });

  const selectedCombos = pickDistinctLooks(validCombos, neededCategories);
  const lookTitles = [
    { title: 'Signature Match', subtitle: 'Highest rule match within budget' },
    { title: 'Distinct Edit', subtitle: 'Alternative silhouette & pairing' },
    { title: 'Smart Balance', subtitle: 'Different look & price balance' },
  ];

  const looks: CuratedLook[] = selectedCombos.map((combo, idx) => ({
    id: `LOOK-${idx + 1}-${combo.signature}`,
    lookNumber: idx + 1,
    title: lookTitles[idx].title,
    subtitle: lookTitles[idx].subtitle,
    neededCategories: neededCategories.map((c) => c.key),
    skippedCategories: skippedCategories.map((c) => c.label),
    items: combo.items,
    totalPrice: combo.totalPrice,
    loved: lovedLooks.some((l) => l.signature === combo.signature),
    signature: combo.signature,
  }));

  const partialReason =
    looks.length < 3
      ? `Only ${looks.length} distinct complete look(s) remain under all active rules and ${formatINR(effectiveBudget)}.`
      : '';

  return {
    looks,
    skippedCategories,
    totalValidFound: validCombos.length,
    failureReason: '',
    partialReason,
  };
}

export function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell !== ''));
}

export function parseCsvProducts(rawText: string): {
  valid: CsvProductRow[];
  errors: string[];
} {
  const raw = rawText.trim();
  if (!raw) return { valid: [], errors: [] };

  const matrix = parseCsvMatrix(raw);
  if (matrix.length < 2) {
    return {
      valid: [],
      errors: ['CSV must contain a header row and at least one product row.'],
    };
  }

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/\s+/g, ''));
  const idxOf = (names: string[]) => names.map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;

  const cSku = idxOf(['sku']);
  const cName = idxOf(['name', 'itemname']);
  const cCat = idxOf(['category']);
  const cSub = idxOf(['subtype']);
  const cPrice = idxOf(['price', 'priceinr']);
  const cColor = idxOf(['color', 'colour']);
  const cRack = idxOf(['rack', 'location']);
  const cOcc = idxOf(['occasions', 'occasion']);
  const cSty = idxOf(['styles', 'style']);
  const cAvail = idxOf(['available', 'instock']);
  const cChecked = idxOf(['stockcheckedat', 'stock_checked_at', 'lastchecked']);

  const valid: CsvProductRow[] = [];
  const errors: string[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    const get = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() : '');
    const name = get(cName).slice(0, 160);
    const category = get(cCat).toLowerCase() as CategoryKey;
    const price = Number(get(cPrice).replace(/[^0-9.]/g, ''));
    const sku = (
      get(cSku) || `${(category[0] || 'P').toUpperCase()}-${Math.floor(500 + Math.random() * 499)}`
    ).slice(0, 64);

    if (!name) {
      errors.push(`Row ${r + 1}: Missing item name`);
      continue;
    }
    if (!['outfit', 'jewellery', 'footwear', 'bag'].includes(category)) {
      errors.push(
        `Row ${r + 1} (${name}): Invalid category "${category}" (must be outfit, jewellery, footwear, or bag)`,
      );
      continue;
    }
    if (!Number.isFinite(price) || price <= 0) {
      errors.push(`Row ${r + 1} (${name}): Invalid price`);
      continue;
    }

    const splitList = (val: string) =>
      val
        ? val
            .split(/[;|,]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 20)
        : [];
    const availRaw = get(cAvail).toLowerCase();
    const available = availRaw === '' ? true : ['true', 'yes', '1', 'available'].includes(availRaw);
    const stockCheckedAt = (get(cChecked) || todayISODate()).slice(0, 32);

    valid.push({
      sku,
      name,
      category,
      subtype: (get(cSub) || category).slice(0, 80),
      price,
      color: (get(cColor) || 'Ivory & Gold').slice(0, 64),
      rack: (get(cRack) || 'Floor Display').slice(0, 120),
      occasions: splitList(get(cOcc)),
      styles: splitList(get(cSty)),
      available,
      stockCheckedAt,
    });
  }

  return { valid, errors };
}

export function resizeImageToDataUrl(file: File, maxDim = 560): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
