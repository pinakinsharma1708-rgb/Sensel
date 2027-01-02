import type { User } from 'firebase/auth';
import { CheckCircle2, ImagePlus, RefreshCw, Sparkles, Trash2, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  CATEGORIES,
  COLOR_PALETTE,
  OCCASIONS,
  STYLE_WORDS,
} from '../data/marketplaceData';
import { saveShopkeeperProduct } from '../lib/firebase';
import { validateProductDraft } from '../lib/validation';
import type { CategoryKey, SellerRecord } from '../types';

const MAX_BATCH_PHOTOS = 30;
const MAX_IMAGE_DIM = 768;
const JPEG_QUALITY = 0.72;
const AI_CONCURRENCY = 2;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

type StockChoice = '' | 'in_stock' | 'sold_out';
type RowStatus = 'queued' | 'analyzing' | 'suggested' | 'manual' | 'saved' | 'error';

interface BulkPhotoItem {
  localId: string;
  fileName: string;
  previewUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  status: RowStatus;
  statusNote: string;
  sku: string;
  name: string;
  category: CategoryKey;
  subtype: string;
  color: string;
  occasions: string[];
  styles: string[];
  // Never guessed by AI — shopkeeper MUST enter price and pick stock explicitly.
  priceInput: string;
  stockChoice: StockChoice;
  productUrl: string;
  isAffiliate: boolean;
  rowError: string;
  saving: boolean;
}

interface PhotoSuggestionResponse {
  aiAvailable?: boolean;
  remainingToday?: number;
  error?: string;
  message?: string;
  suggestion?: {
    title?: string;
    category?: CategoryKey;
    subtype?: string;
    color?: string;
    styles?: string[];
    occasions?: string[];
  };
}

interface ShopkeeperBulkUploadProps {
  user: User;
  shop: SellerRecord;
  existingProductCount: number;
  onSavedAny: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function makeSkuPrefix(shopName: string): string {
  const letters = shopName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 4);
  return letters || 'ITEM';
}

function makeSkuSuggestion(prefix: string, seq: number): string {
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

async function compressPhotoToJpeg(file: File): Promise<{
  mimeType: 'image/jpeg';
  base64Data: string;
  previewUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const commaIdx = dataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
    if (!base64Data) {
      throw new Error('Failed to encode compressed image.');
    }
    return {
      mimeType: 'image/jpeg',
      base64Data,
      previewUrl: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ShopkeeperBulkUpload({
  user,
  shop,
  existingProductCount,
  onSavedAny,
  onNotify,
}: ShopkeeperBulkUploadProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const runSeqRef = useRef(0);
  const aiStoppedRef = useRef(false);

  const [items, setItems] = useState<BulkPhotoItem[]>([]);
  const [aiPausedMessage, setAiPausedMessage] = useState('');
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [batchSummary, setBatchSummary] = useState('');

  useEffect(() => {
    return () => {
      runSeqRef.current += 1;
    };
  }, []);

  const analyzeBatch = async (targets: BulkPhotoItem[]) => {
    if (targets.length === 0) return;
    const runSeq = ++runSeqRef.current;
    aiStoppedRef.current = false;
    setAiPausedMessage('');
    setAnalyzing(true);

    let token = '';
    try {
      token = await user.getIdToken();
    } catch {
      setAnalyzing(false);
      setAiPausedMessage('AI suggestions are unavailable right now — enter details manually below.');
      setItems((prev) =>
        prev.map((row) =>
          targets.some((t) => t.localId === row.localId) && row.status !== 'saved'
            ? { ...row, status: 'manual', statusNote: 'Manual entry' }
            : row,
        ),
      );
      return;
    }

    let cursor = 0;

    const worker = async () => {
      while (cursor < targets.length) {
        if (runSeqRef.current !== runSeq || aiStoppedRef.current) return;
        const target = targets[cursor];
        cursor += 1;

        setItems((prev) =>
          prev.map((row) =>
            row.localId === target.localId && row.status !== 'saved'
              ? { ...row, status: 'analyzing', statusNote: 'Reading photo…' }
              : row,
          ),
        );

        try {
          const resp = await fetch('/api/shopkeeper/analyze-photo', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              shopId: shop.id,
              mimeType: target.mimeType,
              imageBase64: target.base64Data,
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as PhotoSuggestionResponse;

          if (runSeqRef.current !== runSeq) return;

          if (typeof data.remainingToday === 'number') {
            setRemainingToday(data.remainingToday);
          }

          if (!resp.ok || data.aiAvailable === false || !data.suggestion) {
            if (
              data.error === 'daily_limit' ||
              data.error === 'quota_reached' ||
              data.error === 'not_configured' ||
              data.error === 'upstream_error' ||
              resp.status === 429 ||
              resp.status === 503
            ) {
              aiStoppedRef.current = true;
              const reason =
                data.error === 'daily_limit'
                  ? 'Daily free-tier photo suggestion limit reached — please enter remaining details manually.'
                  : 'AI suggestions are unavailable right now — enter details manually below.';
              setAiPausedMessage(reason);
              setItems((prev) =>
                prev.map((row) => {
                  if (row.status === 'saved' || row.status === 'suggested') return row;
                  if (row.status === 'analyzing' || row.status === 'queued') {
                    return { ...row, status: 'manual', statusNote: 'Manual entry' };
                  }
                  return row;
                }),
              );
              return;
            }

            setItems((prev) =>
              prev.map((row) =>
                row.localId === target.localId && row.status !== 'saved'
                  ? {
                      ...row,
                      status: 'manual',
                      statusNote: data.error || 'AI unavailable — enter manually',
                    }
                  : row,
              ),
            );
            continue;
          }

          const s = data.suggestion;
          setItems((prev) =>
            prev.map((row) => {
              if (row.localId !== target.localId || row.status === 'saved') return row;
              return {
                ...row,
                status: 'suggested',
                statusNote: 'Suggested — review, enter price & stock',
                name: row.name || (typeof s.title === 'string' ? s.title : ''),
                category:
                  s.category && ['outfit', 'jewellery', 'footwear', 'bag'].includes(s.category)
                    ? s.category
                    : row.category,
                subtype: row.subtype || (typeof s.subtype === 'string' ? s.subtype : ''),
                color:
                  typeof s.color === 'string' && COLOR_PALETTE.some((c) => c.name === s.color)
                    ? s.color
                    : row.color,
                styles:
                  Array.isArray(s.styles) && s.styles.length > 0
                    ? s.styles.filter((st) => STYLE_WORDS.includes(st)).slice(0, 3)
                    : row.styles,
                occasions:
                  Array.isArray(s.occasions) && s.occasions.length > 0
                    ? s.occasions.filter((oc) => OCCASIONS.includes(oc)).slice(0, 3)
                    : row.occasions,
              };
            }),
          );
        } catch {
          if (runSeqRef.current !== runSeq) return;
          aiStoppedRef.current = true;
          setAiPausedMessage('AI suggestions are unavailable right now — enter details manually below.');
          setItems((prev) =>
            prev.map((row) => {
              if (row.status === 'saved' || row.status === 'suggested') return row;
              if (row.status === 'analyzing' || row.status === 'queued') {
                return { ...row, status: 'manual', statusNote: 'Manual entry' };
              }
              return row;
            }),
          );
          return;
        }
      }
    };

    const workers = Array.from({ length: Math.min(AI_CONCURRENCY, targets.length) }, () => worker());
    await Promise.all(workers);
    if (runSeqRef.current === runSeq) {
      setAnalyzing(false);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    const currentActiveCount = items.filter((it) => it.status !== 'saved').length;
    const roomLeft = Math.max(0, MAX_BATCH_PHOTOS - currentActiveCount);
    if (roomLeft === 0) {
      onNotify(`You can review up to ${MAX_BATCH_PHOTOS} photos at a time. Save or remove some first.`);
      return;
    }

    const supported = fileList.filter((f) => ALLOWED_MIME_TYPES.has(f.type));
    if (supported.length < fileList.length) {
      onNotify('Skipped unsupported files. Please select JPEG, PNG, or WebP photos.');
    }
    const chosen = supported.slice(0, roomLeft);
    if (supported.length > roomLeft) {
      onNotify(`Selected the first ${roomLeft} photo(s) (limit ${MAX_BATCH_PHOTOS} per batch).`);
    }
    if (chosen.length === 0) return;

    setPreparing(true);
    setBatchSummary('');
    const prefix = makeSkuPrefix(shop.name);
    const baseSeq = existingProductCount + items.length + 1;
    const newItems: BulkPhotoItem[] = [];

    for (let i = 0; i < chosen.length; i += 1) {
      const file = chosen[i];
      try {
        const compressed = await compressPhotoToJpeg(file);
        newItems.push({
          localId: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          previewUrl: compressed.previewUrl,
          mimeType: compressed.mimeType,
          base64Data: compressed.base64Data,
          status: 'queued',
          statusNote: 'Waiting for AI suggestion…',
          sku: makeSkuSuggestion(prefix, baseSeq + i),
          name: '',
          category: 'outfit',
          subtype: '',
          color: COLOR_PALETTE[0].name,
          occasions: ['Wedding / Pheras'],
          styles: ['Regal Heritage'],
          priceInput: '',
          stockChoice: '',
          productUrl: '',
          isAffiliate: false,
          rowError: '',
          saving: false,
        });
      } catch {
        // Skip unreadable image file
      }
    }

    setPreparing(false);
    if (newItems.length === 0) {
      onNotify('Could not read the selected image files.');
      return;
    }
    setItems((prev) => [...prev, ...newItems]);
    void analyzeBatch(newItems);
  };

  const updateItem = (localId: string, patch: Partial<BulkPhotoItem>) => {
    setItems((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch, rowError: '' } : row)),
    );
  };

  const toggleItemList = (localId: string, field: 'occasions' | 'styles', value: string) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const exists = row[field].includes(value);
        return {
          ...row,
          rowError: '',
          [field]: exists ? row[field].filter((x) => x !== value) : [...row[field], value],
        };
      }),
    );
  };

  const removeItem = (localId: string) => {
    setItems((prev) => prev.filter((row) => row.localId !== localId));
  };

  const validateRow = (row: BulkPhotoItem) => {
    const rawPrice = Number(row.priceInput.trim());
    if (!row.priceInput.trim() || !Number.isFinite(rawPrice) || rawPrice <= 0) {
      return { ok: false as const, error: 'Enter your selling price in INR before submitting.' };
    }
    if (row.stockChoice !== 'in_stock' && row.stockChoice !== 'sold_out') {
      return { ok: false as const, error: 'Choose In stock or Sold out before submitting.' };
    }
    return validateProductDraft({
      sku: row.sku,
      sourceType: shop.sourceType,
      shopId: shop.id,
      ownerUid: user.uid,
      shopName: shop.name,
      area: shop.sourceType === 'local_shop' ? shop.area : 'Online',
      delivers: shop.sourceType === 'local_shop' ? shop.delivers : true,
      sellerName: shop.sourceType === 'online' ? shop.name : '',
      productUrl: row.productUrl,
      isAffiliate: shop.sourceType === 'online' ? row.isAffiliate : false,
      category: row.category,
      subtype: row.subtype,
      name: row.name,
      price: rawPrice,
      color: row.color,
      occasions: row.occasions,
      styles: row.styles,
      available: row.stockChoice === 'in_stock',
      approved: false,
      isSample: false,
    });
  };

  const saveOneItem = async (localId: string): Promise<boolean> => {
    const row = items.find((r) => r.localId === localId);
    if (!row || row.status === 'saved') return false;
    const check = validateRow(row);
    if (!check.ok) {
      updateItem(localId, { rowError: check.error });
      return false;
    }
    setItems((prev) =>
      prev.map((r) => (r.localId === localId ? { ...r, saving: true, rowError: '' } : r)),
    );
    try {
      await saveShopkeeperProduct(null, shop, check.data);
      setItems((prev) =>
        prev.map((r) =>
          r.localId === localId
            ? { ...r, saving: false, status: 'saved', statusNote: 'Submitted for admin approval', rowError: '' }
            : r,
        ),
      );
      return true;
    } catch (err) {
      setItems((prev) =>
        prev.map((r) =>
          r.localId === localId
            ? {
                ...r,
                saving: false,
                rowError: err instanceof Error ? err.message : 'Failed to save product.',
              }
            : r,
        ),
      );
      return false;
    }
  };

  const handleSaveSingle = async (localId: string) => {
    const ok = await saveOneItem(localId);
    if (ok) {
      onNotify('Product submitted — waiting for admin approval');
      await onSavedAny();
    }
  };

  const handleSubmitReady = async () => {
    const pending = items.filter((r) => r.status !== 'saved');
    if (pending.length === 0) return;

    setSubmittingBatch(true);
    setBatchSummary('');
    let savedCount = 0;
    let skippedCount = 0;

    for (const row of pending) {
      const check = validateRow(row);
      if (!check.ok) {
        updateItem(row.localId, { rowError: check.error });
        skippedCount += 1;
        continue;
      }
      const ok = await saveOneItem(row.localId);
      if (ok) savedCount += 1;
      else skippedCount += 1;
    }

    setSubmittingBatch(false);
    if (savedCount > 0) {
      await onSavedAny();
    }
    const msg =
      savedCount > 0
        ? `Submitted ${savedCount} product(s) for admin approval${skippedCount > 0 ? `. ${skippedCount} item(s) still need review.` : '.'}`
        : `No items submitted yet — please fill in title, price, and stock status for ${skippedCount} item(s).`;
    setBatchSummary(msg);
    onNotify(savedCount > 0 ? `Submitted ${savedCount} product(s)` : 'Review highlighted items');
  };

  const handleRetryManual = () => {
    const toRetry = items.filter((r) => r.status === 'manual' && r.base64Data);
    if (toRetry.length === 0) return;
    void analyzeBatch(toRetry);
  };

  const activeItems = items.filter((r) => r.status !== 'saved');
  const savedItems = items.filter((r) => r.status === 'saved');
  const analyzedCount = items.filter((r) => r.status !== 'queued' && r.status !== 'analyzing').length;
  const readyCount = activeItems.filter((r) => validateRow(r).ok).length;
  const manualPendingCount = items.filter((r) => r.status === 'manual' && r.base64Data).length;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="panel" style={{ display: 'grid', gap: 12 }}>
        <div className="field-head" style={{ marginBottom: 0, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 className="field-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} />
              Bulk photo upload
            </h3>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              Select up to {MAX_BATCH_PHOTOS} product photos at once. AI suggests title, category,
              colour, style, and occasion — never price or stock.
            </p>
          </div>
          {remainingToday !== null && (
            <span className="field-hint">{remainingToday} AI photo suggestions left today</span>
          )}
        </div>

        <div className="notice-line" style={{ fontSize: 13 }}>
          <span>
            Review every item, enter your real price (INR), and select <strong>In stock</strong> or{' '}
            <strong>Sold out</strong> before submitting. Photos are resized in your browser and are
            not stored by SENSEL. New products stay pending until approved by the admin.
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => void handleFilesSelected(e)}
        />

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={preparing || activeItems.length >= MAX_BATCH_PHOTOS}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={16} />
            {preparing
              ? 'Preparing photos…'
              : activeItems.length > 0
                ? `Add more photos (${activeItems.length}/${MAX_BATCH_PHOTOS})`
                : `Select up to ${MAX_BATCH_PHOTOS} photos`}
          </button>

          {activeItems.length > 0 && (
            <button
              type="button"
              className="btn btn-outline"
              disabled={submittingBatch || analyzing || readyCount === 0}
              onClick={() => void handleSubmitReady()}
            >
              <Upload size={16} />
              {submittingBatch
                ? 'Submitting…'
                : `Submit ready (${readyCount}/${activeItems.length})`}
            </button>
          )}

          {savedItems.length > 0 && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setItems((prev) => prev.filter((r) => r.status !== 'saved'))}
            >
              Clear saved ({savedItems.length})
            </button>
          )}
        </div>

        {analyzing && items.length > 0 && (
          <div style={{ display: 'grid', gap: 6 }}>
            <div className="field-hint">
              Suggesting details from photos… {analyzedCount} of {items.length} done
            </div>
            <div style={{ width: '100%', height: 8, borderRadius: 999, background: 'var(--surface-alt)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  borderRadius: 999,
                  background: 'var(--brand)',
                  transition: 'width 0.25s ease',
                  width: `${Math.round((analyzedCount / Math.max(1, items.length)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {aiPausedMessage && (
          <div
            className="notice-line"
            style={{
              background: 'var(--gold-soft)',
              color: 'var(--gold)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 13.5,
            }}
          >
            <span>{aiPausedMessage}</span>
            {manualPendingCount > 0 && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={analyzing}
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                onClick={handleRetryManual}
              >
                <RefreshCw size={14} />
                Retry AI ({manualPendingCount})
              </button>
            )}
          </div>
        )}

        {batchSummary && (
          <div className="notice-line" style={{ fontSize: 13.5 }}>
            <span>{batchSummary}</span>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div style={{ display: 'grid', gap: 14 }}>
          {items.map((row, idx) => {
            const isSaved = row.status === 'saved';
            const isBusy = row.status === 'analyzing' || row.saving;
            const statusColor = isSaved
              ? 'var(--emerald)'
              : row.status === 'suggested'
                ? 'var(--brand)'
                : row.status === 'manual'
                  ? 'var(--gold)'
                  : 'var(--ink-muted)';

            return (
              <article
                key={row.localId}
                className="panel"
                style={{
                  display: 'grid',
                  gap: 12,
                  opacity: isSaved ? 0.72 : 1,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                  }}
                >
                  <img
                    src={row.previewUrl}
                    alt={row.name || row.fileName}
                    style={{
                      width: 84,
                      height: 84,
                      objectFit: 'cover',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      flexShrink: 0,
                      background: 'var(--surface-alt)',
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 200, display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong>
                        #{idx + 1} · {row.fileName}
                      </strong>
                      {!isSaved && (
                        <button
                          type="button"
                          className="btn btn-soft"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: 12 }}
                          onClick={() => removeItem(row.localId)}
                          aria-label={`Remove ${row.fileName}`}
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: statusColor, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {isSaved && <CheckCircle2 size={15} />}
                      {row.statusNote}
                    </div>
                    {isSaved && (
                      <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                        {row.name} · ₹{Number(row.priceInput).toLocaleString('en-IN')} ·{' '}
                        {row.stockChoice === 'in_stock' ? 'In stock' : 'Sold out'}
                      </div>
                    )}
                  </div>
                </div>

                {!isSaved && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-hint">Title *</label>
                        <input
                          className="text-input"
                          value={row.name}
                          disabled={isBusy}
                          placeholder="e.g. Emerald Zari Lehenga"
                          onChange={(e) => updateItem(row.localId, { name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="field-hint">SKU *</label>
                        <input
                          className="text-input"
                          value={row.sku}
                          disabled={isBusy}
                          onChange={(e) => updateItem(row.localId, { sku: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div>
                        <label className="field-hint">Price (INR) * — enter manually</label>
                        <input
                          className="text-input tabular-nums"
                          type="number"
                          min={1}
                          step="1"
                          value={row.priceInput}
                          disabled={isBusy}
                          placeholder="Required — AI never guesses price"
                          onChange={(e) => updateItem(row.localId, { priceInput: e.target.value })}
                        />
                      </div>
                      <div>
                        <div className="field-hint" style={{ marginBottom: 4 }}>
                          Stock status * — confirm manually
                        </div>
                        <div className="segmented">
                          <button
                            type="button"
                            disabled={isBusy}
                            className={`seg-btn ${row.stockChoice === 'in_stock' ? 'active-need' : ''}`}
                            onClick={() => updateItem(row.localId, { stockChoice: 'in_stock' })}
                          >
                            In stock
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            className={`seg-btn ${row.stockChoice === 'sold_out' ? 'active-skip' : ''}`}
                            onClick={() => updateItem(row.localId, { stockChoice: 'sold_out' })}
                          >
                            Sold out
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="form-grid-3">
                      <div>
                        <label className="field-hint">Category</label>
                        <select
                          className="select-input"
                          value={row.category}
                          disabled={isBusy}
                          onChange={(e) =>
                            updateItem(row.localId, { category: e.target.value as CategoryKey })
                          }
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="field-hint">Subtype</label>
                        <input
                          className="text-input"
                          value={row.subtype}
                          disabled={isBusy}
                          placeholder="Lehenga, Jhumka, Potli…"
                          onChange={(e) => updateItem(row.localId, { subtype: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="field-hint">Colour</label>
                        <select
                          className="select-input"
                          value={row.color}
                          disabled={isBusy}
                          onChange={(e) => updateItem(row.localId, { color: e.target.value })}
                        >
                          {COLOR_PALETTE.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {shop.sourceType === 'online' && (
                      <div className="form-grid-2">
                        <div>
                          <label className="field-hint">Product link (https://) *</label>
                          <input
                            className="text-input"
                            type="url"
                            value={row.productUrl}
                            disabled={isBusy}
                            placeholder="https://…"
                            onChange={(e) => updateItem(row.localId, { productUrl: e.target.value })}
                          />
                        </div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, alignSelf: 'end', paddingBottom: 8 }}>
                          <input
                            type="checkbox"
                            checked={row.isAffiliate}
                            disabled={isBusy}
                            onChange={(e) => updateItem(row.localId, { isAffiliate: e.target.checked })}
                          />
                          Affiliate link
                        </label>
                      </div>
                    )}

                    <div>
                      <div className="field-hint" style={{ marginBottom: 6 }}>Occasions</div>
                      <div className="option-group">
                        {OCCASIONS.map((occ) => (
                          <button
                            key={occ}
                            type="button"
                            disabled={isBusy}
                            className={`opt-btn ${row.occasions.includes(occ) ? 'selected-soft' : ''}`}
                            style={{ minHeight: 32, padding: '3px 9px', fontSize: 12 }}
                            onClick={() => toggleItemList(row.localId, 'occasions', occ)}
                          >
                            {occ}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="field-hint" style={{ marginBottom: 6 }}>Styles</div>
                      <div className="option-group">
                        {STYLE_WORDS.map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={isBusy}
                            className={`opt-btn ${row.styles.includes(st) ? 'selected-soft' : ''}`}
                            style={{ minHeight: 32, padding: '3px 9px', fontSize: 12 }}
                            onClick={() => toggleItemList(row.localId, 'styles', st)}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {row.rowError && (
                      <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 500 }}>
                        {row.rowError}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={isBusy}
                        style={{ minHeight: 36, padding: '6px 14px', fontSize: 13 }}
                        onClick={() => void handleSaveSingle(row.localId)}
                      >
                        {row.saving ? 'Saving…' : 'Save this item'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
