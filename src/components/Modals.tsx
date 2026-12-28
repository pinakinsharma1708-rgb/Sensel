import React, { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  COLOR_PALETTE,
  FEEDBACK_OPTIONS,
  OUTCOME_REASONS,
} from '../data/constants';
import {
  formatINR,
  parseCsvProducts,
  resizeImageToDataUrl,
  todayISODate,
} from '../lib/rulesEngine';
import type {
  CategoryKey,
  CsvProductRow,
  CuratedLook,
  FeedbackKey,
  OutcomeChoice,
  ProductRecord,
  SessionRecord,
} from '../types';

/* ==================== MODAL BACKDROP ==================== */
function ModalShell({
  open,
  title,
  maxWidth = 620,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  maxWidth?: number;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth }}>
        <div className="modal-head">
          <h3 className="modal-title">{title}</h3>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ==================== 1. NOT WHAT I MEANT MODAL ==================== */
export function FeedbackModal({
  open,
  onClose,
  onApply,
  onWarn,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (reasons: FeedbackKey[], note: string) => void;
  onWarn: (msg: string) => void;
}) {
  const [selected, setSelected] = useState<FeedbackKey[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setSelected([]);
      setNote('');
    }
  }, [open]);

  const toggle = (key: FeedbackKey) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <ModalShell
      open={open}
      title="Not What I Meant — What Was Wrong?"
      onClose={onClose}
    >
      <p style={{ marginTop: 0, color: 'var(--ink-muted)', fontSize: 14 }}>
        Select what was wrong (Price, Colour, or Style). SENSEL will change the rules and
        exclude those items so the next result is different:
      </p>
      <div className="chip-group" style={{ marginBottom: 14 }}>
        {FEEDBACK_OPTIONS.map((r) => (
          <button
            key={r.key}
            type="button"
            className={`chip ${selected.includes(r.key) ? 'selected' : ''}`}
            onClick={() => toggle(r.key)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <label className="field-label" style={{ marginTop: 10 }}>
        Optional Note (Saved to Session)
      </label>
      <input
        type="text"
        className="text-input"
        placeholder="e.g., Wants softer pastel, under ₹90,000..."
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={240}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 10,
          marginTop: 20,
        }}
      >
        <button type="button" className="btn btn-soft" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (selected.length === 0) {
              onWarn('Please select what was wrong: Price, Colour, or Style');
              return;
            }
            onApply(selected, note.trim());
          }}
        >
          Apply &amp; Change Result
        </button>
      </div>
    </ModalShell>
  );
}

/* ==================== 2. OUTCOME MODAL ==================== */
export function OutcomeModal({
  open,
  session,
  defaultBill,
  onClose,
  onSave,
  onWarn,
}: {
  open: boolean;
  session: SessionRecord | null;
  defaultBill: number;
  onClose: () => void;
  onSave: (payload: {
    sessionId: string;
    outcome: OutcomeChoice;
    billAmount: number;
    customerName: string;
    outcomeReason: string;
  }) => Promise<void>;
  onWarn: (msg: string) => void;
}) {
  const [choice, setChoice] = useState<OutcomeChoice>('bought');
  const [billAmount, setBillAmount] = useState<number>(0);
  const [customerName, setCustomerName] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && session) {
      const initialChoice: OutcomeChoice =
        session.outcome === 'not_bought' ? 'not_bought' : 'bought';
      setChoice(initialChoice);
      setBillAmount(
        initialChoice === 'not_bought' ? 0 : (session.billAmount ?? defaultBill) || 0,
      );
      setCustomerName(session.customerName || '');
      setReason(session.outcomeReason || '');
    }
  }, [open, session, defaultBill]);

  const switchChoice = (next: OutcomeChoice) => {
    setChoice(next);
    if (next === 'not_bought') {
      setBillAmount(0);
    } else if (billAmount === 0 && defaultBill > 0) {
      setBillAmount(defaultBill);
    }
  };

  return (
    <ModalShell open={open} title="Record Session Outcome" onClose={onClose}>
      <div className="field-label">Did the shopper buy?</div>
      <div className="chip-group" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`chip ${choice === 'bought' ? 'selected' : ''}`}
          onClick={() => switchChoice('bought')}
        >
          ✓ Bought
        </button>
        <button
          type="button"
          className={`chip ${choice === 'not_bought' ? 'avoid-selected' : ''}`}
          onClick={() => switchChoice('not_bought')}
        >
          ✕ Did Not Buy
        </button>
      </div>

      <div className="form-row-2">
        <div>
          <label className="field-label">Bill Amount (₹)</label>
          <input
            type="number"
            className="text-input"
            min={0}
            step={500}
            placeholder="e.g., 115000"
            value={billAmount}
            onChange={(e) => setBillAmount(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <div>
          <label className="field-label">Shopper Name (Optional)</label>
          <input
            type="text"
            className="text-input"
            placeholder="Walk-in Client"
            maxLength={120}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
        </div>
      </div>

      <div className="field-label" style={{ marginTop: 8 }}>
        Reason
      </div>
      <div className="chip-group" style={{ marginBottom: 10 }}>
        {OUTCOME_REASONS[choice].map((r) => (
          <button
            key={r}
            type="button"
            className="chip"
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <input
        type="text"
        className="text-input"
        placeholder="Enter or refine reason (required)..."
        maxLength={300}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 10,
          marginTop: 20,
        }}
      >
        <button type="button" className="btn btn-soft" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !session}
          onClick={async () => {
            if (!session) return;
            const trimmedReason = reason.trim();
            if (!trimmedReason) {
              onWarn('Please enter or pick a reason');
              return;
            }
            if (choice === 'bought' && billAmount <= 0) {
              onWarn('Enter the final bill amount in ₹ for a purchase');
              return;
            }
            setSaving(true);
            try {
              await onSave({
                sessionId: session.id,
                outcome: choice,
                billAmount: choice === 'bought' ? billAmount : 0,
                customerName: customerName.trim() || 'Walk-in Client',
                outcomeReason: trimmedReason,
              });
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? 'Saving…' : 'Save Outcome to Session'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ==================== 3. CSV IMPORT MODAL ==================== */
export function CsvModal({
  open,
  onClose,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (rows: CsvProductRow[]) => Promise<void>;
}) {
  const [rawText, setRawText] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (open) setRawText('');
  }, [open]);

  const parsed = useMemo(() => parseCsvProducts(rawText), [rawText]);

  const downloadTemplate = () => {
    const sample = [
      'sku,name,category,subtype,price,color,rack,occasions,styles,available,stockCheckedAt',
      'O-201,Meera Crimson Zardozi Lehenga,outfit,Lehenga,96000,Sindoor Red,Bridal Bay A-09,Wedding / Pheras;Reception,Regal Heritage;Heirloom Zardozi,true,2026-12-28',
      'J-220,Gauri Gold Kundan Choker,jewellery,Choker Set,18500,Ivory & Gold,Jewellery Vault J-10,Wedding / Pheras;Festive / Puja,Regal Heritage;Handloom Silk,true,2026-12-28',
      'F-320,Noor Ivory Embroidered Jutti,footwear,Jutti,4600,Ivory & Gold,Footwear Wall F-12,Wedding / Pheras;Sangeet,Regal Heritage;Dance-Friendly,true,2026-12-28',
      'B-420,Zari Crimson Velvet Potli,bag,Potli,4800,Sindoor Red,Accessories Rack K-12,Wedding / Pheras;Reception,Regal Heritage;Heirloom Zardozi,true,2026-12-28',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sensel-catalog-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setRawText(String(ev.target?.result || ''));
    reader.readAsText(file);
  };

  return (
    <ModalShell
      open={open}
      title="Import Store Catalog via CSV"
      maxWidth={720}
      onClose={onClose}
    >
      <p style={{ marginTop: 0, color: 'var(--ink-muted)', fontSize: 13.5 }}>
        Columns:{' '}
        <code>
          sku,name,category,subtype,price,color,rack,occasions,styles,available,stockCheckedAt
        </code>
        . Separate multiple occasions/styles with <code>;</code> (e.g.,{' '}
        <code>Wedding / Pheras;Reception</code>). Existing matching SKUs are updated; new
        SKUs are created.
      </p>
      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <button type="button" className="btn btn-outline" onClick={downloadTemplate}>
          ⬇ Download CSV Template
        </button>
        <input
          type="file"
          accept=".csv,text/csv"
          className="text-input"
          style={{ flex: 1, paddingTop: 8 }}
          onChange={handleFile}
        />
      </div>

      <label className="field-label">Or Paste CSV Rows</label>
      <textarea
        className="textarea-input"
        placeholder={
          'sku,name,category,subtype,price,color,rack,occasions,styles,available,stockCheckedAt\nO-201,Meera Crimson Lehenga,outfit,Lehenga,95000,Sindoor Red,Bridal A-03,Wedding / Pheras;Reception,Regal Heritage;Heirloom Zardozi,true,2026-12-28'
        }
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
      />

      {rawText.trim().length > 0 && (
        <div className="csv-preview-box">
          <div style={{ marginBottom: 6 }}>
            <strong style={{ color: 'var(--emerald)' }}>
              ✓ {parsed.valid.length} valid row(s)
            </strong>
            {parsed.errors.length > 0 && (
              <>
                {' '}
                •{' '}
                <strong style={{ color: 'var(--danger)' }}>
                  {parsed.errors.length} error(s)
                </strong>
              </>
            )}
          </div>
          {parsed.errors.map((err, i) => (
            <div key={i} style={{ color: 'var(--danger)' }}>
              • {err}
            </div>
          ))}
          {parsed.valid.slice(0, 8).map((v) => (
            <div key={v.sku + v.name}>
              • <strong>{v.sku}</strong> — {v.name} ({v.category}, {formatINR(v.price)},
              checked {v.stockCheckedAt})
            </div>
          ))}
          {parsed.valid.length > 8 && (
            <div style={{ color: 'var(--ink-muted)' }}>
              ...and {parsed.valid.length - 8} more
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 10,
          marginTop: 18,
        }}
      >
        <button type="button" className="btn btn-soft" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={parsed.valid.length === 0 || importing}
          onClick={async () => {
            setImporting(true);
            try {
              await onImport(parsed.valid);
            } finally {
              setImporting(false);
            }
          }}
        >
          {importing ? 'Importing…' : 'Import Valid Rows'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ==================== 4. ADD / EDIT CATALOG MODAL ==================== */
export function CatalogItemModal({
  open,
  editItem,
  onClose,
  onSave,
  onWarn,
}: {
  open: boolean;
  editItem: ProductRecord | null;
  onClose: () => void;
  onSave: (
    payload: {
      editId: string | null;
      name: string;
      category: CategoryKey;
      price: number;
      color: string;
      rack: string;
      subtype: string;
      sku: string;
      stockCheckedAt: string;
      occasions: string[];
      styles: string[];
      photoDataUrl?: string;
    },
  ) => Promise<void>;
  onWarn: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CategoryKey>('outfit');
  const [price, setPrice] = useState('');
  const [color, setColor] = useState(COLOR_PALETTE[0].name);
  const [rack, setRack] = useState('');
  const [subtype, setSubtype] = useState('');
  const [sku, setSku] = useState('');
  const [checkedDate, setCheckedDate] = useState(todayISODate());
  const [occasions, setOccasions] = useState('Wedding / Pheras, Sangeet');
  const [styles, setStyles] = useState('Regal Heritage');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    if (editItem) {
      setName(editItem.name);
      setCategory(editItem.category);
      setPrice(String(editItem.price));
      setColor(editItem.color);
      setRack(editItem.rack);
      setSubtype(editItem.subtype || '');
      setSku(editItem.sku || '');
      setCheckedDate(editItem.stockCheckedAt || todayISODate());
      setOccasions((editItem.occasions || []).join(', '));
      setStyles((editItem.styles || []).join(', '));
    } else {
      setName('');
      setCategory('outfit');
      setPrice('');
      setColor(COLOR_PALETTE[0].name);
      setRack('');
      setSubtype('');
      setSku('');
      setCheckedDate(todayISODate());
      setOccasions('Wedding / Pheras, Sangeet');
      setStyles('Regal Heritage');
    }
  }, [open, editItem]);

  return (
    <ModalShell
      open={open}
      title={editItem ? 'Edit Catalog Item' : 'Add Catalog Item'}
      onClose={onClose}
    >
      <div className="form-row-2">
        <div>
          <label className="field-label">Item Name</label>
          <input
            type="text"
            className="text-input"
            maxLength={160}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Category</label>
          <select
            className="select-input"
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryKey)}
          >
            <option value="outfit">Outfit</option>
            <option value="jewellery">Jewellery</option>
            <option value="footwear">Footwear</option>
            <option value="bag">Bag</option>
          </select>
        </div>
      </div>

      <div className="form-row-2">
        <div>
          <label className="field-label">Price (₹)</label>
          <input
            type="number"
            className="text-input"
            min={500}
            step={500}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Primary Colour</label>
          <select
            className="select-input"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          >
            {COLOR_PALETTE.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="form-row-2">
        <div>
          <label className="field-label">SKU / Rack</label>
          <input
            type="text"
            className="text-input"
            placeholder="e.g., Bridal Bay A-01"
            maxLength={120}
            value={rack}
            onChange={(e) => setRack(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Subtype</label>
          <input
            type="text"
            className="text-input"
            placeholder="Lehenga, Saree, Choker, Jutti..."
            maxLength={80}
            value={subtype}
            onChange={(e) => setSubtype(e.target.value)}
          />
        </div>
      </div>

      <div className="form-row-2">
        <div>
          <label className="field-label">SKU Code</label>
          <input
            type="text"
            className="text-input"
            placeholder="e.g., O-101"
            maxLength={64}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Stock Last Checked Date</label>
          <input
            type="date"
            className="text-input"
            value={checkedDate}
            onChange={(e) => setCheckedDate(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label className="field-label">Occasions (comma-separated)</label>
        <input
          type="text"
          className="text-input"
          value={occasions}
          onChange={(e) => setOccasions(e.target.value)}
        />
      </div>

      <div style={{ marginBottom: 12 }}>
        <label className="field-label">Style Words (comma-separated)</label>
        <input
          type="text"
          className="text-input"
          value={styles}
          onChange={(e) => setStyles(e.target.value)}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label className="field-label">Optional Photo Upload</label>
        <input
          type="file"
          accept="image/*"
          className="text-input"
          style={{ paddingTop: 8 }}
          onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="btn btn-soft" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving}
          onClick={async () => {
            const numericPrice = Number(price);
            if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
              onWarn('Enter item name and valid positive rupee price');
              return;
            }
            setSaving(true);
            try {
              let photoDataUrl: string | undefined;
              if (photoFile) {
                photoDataUrl = await resizeImageToDataUrl(photoFile, 560);
              }
              await onSave({
                editId: editItem?.id || null,
                name: name.trim().slice(0, 160),
                category,
                price: numericPrice,
                color: color.slice(0, 64),
                rack: (rack.trim() || 'Floor Display').slice(0, 120),
                subtype: (subtype.trim() || category).slice(0, 80),
                sku: (
                  sku.trim() ||
                  `${category[0].toUpperCase()}-${Math.floor(500 + Math.random() * 499)}`
                ).slice(0, 64),
                stockCheckedAt: (checkedDate || todayISODate()).slice(0, 32),
                occasions: occasions
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .slice(0, 20),
                styles: styles
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .slice(0, 20),
                photoDataUrl,
              });
            } catch (err) {
              onWarn(err instanceof Error ? err.message : 'Failed to process photo');
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? 'Saving…' : 'Save to Firestore'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ==================== 5. LOVED SHORTLIST MODAL ==================== */
export function ShortlistModal({
  open,
  lovedLooks,
  onClose,
  onRemove,
  onRecordBought,
}: {
  open: boolean;
  lovedLooks: CuratedLook[];
  onClose: () => void;
  onRemove: (signature: string) => void;
  onRecordBought: () => void;
}) {
  return (
    <ModalShell
      open={open}
      title="Shopper’s Loved Looks"
      maxWidth={720}
      onClose={onClose}
    >
      {lovedLooks.length === 0 ? (
        <p style={{ color: 'var(--ink-muted)' }}>
          No looks saved yet. Tap <strong>♥ Love it</strong> on any look.
        </p>
      ) : (
        lovedLooks.map((l) => (
          <div
            key={l.signature}
            className="card"
            style={{ marginBottom: 12, padding: 14 }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <div>
                <strong>{l.title}</strong> •{' '}
                <span style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
                  {l.occasion || ''}
                </span>
              </div>
              <strong style={{ color: 'var(--brand)', fontSize: 18 }}>
                {formatINR(l.totalPrice)}
              </strong>
            </div>
            <div
              style={{
                fontSize: 13,
                color: 'var(--ink-muted)',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
              }}
            >
              {l.neededCategories.map((catKey) => {
                const it = l.items[catKey];
                if (!it) return null;
                const label = CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
                return (
                  <div key={catKey}>
                    <strong>{label}:</strong> {it.name} ({formatINR(it.price)})
                  </div>
                );
              })}
            </div>
            <div
              style={{
                marginTop: 12,
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => onRemove(l.signature)}
              >
                Remove
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onRecordBought();
                }}
              >
                Record Bought &amp; Bill
              </button>
            </div>
          </div>
        ))
      )}
    </ModalShell>
  );
}
