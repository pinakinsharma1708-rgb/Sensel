import React, { useMemo, useState } from 'react';
import {
  CATEGORIES,
  COLOR_PALETTE,
  OCCASIONS,
  STYLE_WORDS,
} from '../data/marketplaceData';
import {
  deleteAffiliateProductAdmin,
  importAffiliateProductsBatch,
  saveAffiliateProductAdmin,
  toggleAffiliateHiddenAdmin,
} from '../lib/firebase';
import {
  AFFILIATE_BUDGET_BANDS,
  AFFILIATE_CSV_TEMPLATE,
  getAffiliateBudgetBandLabel,
  getSafeHttpsUrl,
  getTodayDateString,
  parseAffiliateImportInput,
  validateAffiliateProductDraft,
  type AffiliateProductDraftInput,
  type ParsedAffiliateImportRow,
} from '../lib/validation';
import type {
  AffiliateBudgetBand,
  AffiliateProductRecord,
  CategoryKey,
} from '../types';

interface AdminAffiliatePanelProps {
  items: AffiliateProductRecord[];
  loading: boolean;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function emptyDraft(): AffiliateProductDraftInput {
  return {
    title: '',
    category: 'outfit',
    subtype: '',
    color: COLOR_PALETTE[0].name,
    styles: ['Regal Heritage'],
    occasions: ['Wedding / Pheras'],
    seller: '',
    affiliateUrl: '',
    budgetBand: '15k_35k',
    imageUrl: '',
    lastCheckedDate: getTodayDateString(),
    hidden: false,
  };
}

export function AdminAffiliatePanel({
  items,
  loading,
  onChanged,
  onNotify,
}: AdminAffiliatePanelProps) {
  const [subTab, setSubTab] = useState<'list' | 'form' | 'import'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AffiliateProductDraftInput>(emptyDraft);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // CSV Import state
  const [importText, setImportText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedAffiliateImportRow[]>([]);
  const [importError, setImportError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) =>
      `${it.title} ${it.seller} ${it.category} ${it.color} ${it.styles.join(' ')} ${it.occasions.join(' ')}`
        .toLowerCase()
        .includes(q),
    );
  }, [items, search]);

  const toggleListValue = (field: 'occasions' | 'styles', value: string) => {
    setDraft((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== value) : [...prev[field], value],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const checked = validateAffiliateProductDraft(draft);
    if (!checked.ok) {
      setErrorMsg(checked.error);
      return;
    }
    setSaving(true);
    try {
      await saveAffiliateProductAdmin(editingId, checked.data);
      onNotify(editingId ? 'Affiliate product updated' : 'Affiliate product added');
      setEditingId(null);
      setDraft(emptyDraft());
      setSubTab('list');
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save affiliate product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHidden = async (it: AffiliateProductRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await toggleAffiliateHiddenAdmin(it.id, !it.hidden);
      onNotify(it.hidden ? 'Affiliate product shown to shoppers' : 'Affiliate product hidden');
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update visibility.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (it: AffiliateProductRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteAffiliateProductAdmin(it.id);
      onNotify(`Deleted ${it.title}`);
      if (editingId === it.id) {
        setEditingId(null);
        setDraft(emptyDraft());
      }
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete affiliate product.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewCsv = () => {
    setImportError('');
    try {
      const rows = parseAffiliateImportInput(importText);
      if (rows.length === 0) {
        setImportError('Paste a CSV header line plus at least one product row.');
      }
      setParsedRows(rows);
    } catch {
      setImportError('Could not parse CSV. Check columns and quotes.');
      setParsedRows([]);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportText(text);
      const rows = parseAffiliateImportInput(text);
      setParsedRows(rows);
      setImportError(rows.length === 0 ? 'CSV file did not contain importable rows.' : '');
    } catch {
      setImportError('Unable to read CSV file.');
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([AFFILIATE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sensel-affiliate-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCommitCsv = async () => {
    const payloads = parsedRows
      .filter((r) => r.valid && r.payload)
      .map((r) => r.payload!);
    if (payloads.length === 0) return;
    setSaving(true);
    setImportError('');
    try {
      const count = await importAffiliateProductsBatch(payloads);
      onNotify(`Imported ${count} affiliate product(s)`);
      setImportText('');
      setParsedRows([]);
      setSubTab('list');
      await onChanged();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Affiliate CSV import failed.');
    } finally {
      setSaving(false);
    }
  };

  const validImportCount = parsedRows.filter((r) => r.valid).length;

  return (
    <div>
      {errorMsg && (
        <div className="diagnostic-box" style={{ padding: 14, marginBottom: 16 }}>
          <p style={{ margin: 0 }}>{errorMsg}</p>
        </div>
      )}

      <div className="subtabs" role="tablist" aria-label="Affiliate product actions">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'list'}
          className={`subtab-btn ${subTab === 'list' ? 'active' : ''}`}
          onClick={() => setSubTab('list')}
        >
          {items.length > 0 ? `All items (${items.length})` : 'All items'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'form'}
          className={`subtab-btn ${subTab === 'form' ? 'active' : ''}`}
          onClick={() => setSubTab('form')}
        >
          {editingId ? 'Edit item' : 'Add item'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'import'}
          className={`subtab-btn ${subTab === 'import' ? 'active' : ''}`}
          onClick={() => setSubTab('import')}
        >
          CSV import
        </button>
      </div>

      {subTab === 'list' && (
        <div className="panel">
          <div className="field-head">
            <h3 className="field-title">Affiliate products</h3>
            <span className="field-hint">{filtered.length} shown</span>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--ink-muted)' }}>
            Write titles in your own words and use only your own images (optional). Budget bands are
            internal for matching only — shoppers never see a price and always see &ldquo;Check
            price on seller&apos;s site&rdquo;.
          </p>
          <input
            className="text-input"
            placeholder="Filter by title, seller, category, colour..."
            style={{ marginBottom: 14 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {loading ? (
            <p style={{ color: 'var(--ink-muted)' }}>Loading affiliate products…</p>
          ) : filtered.length === 0 ? (
            <div className="empty-state" style={{ border: 'none', padding: '20px 12px' }}>
              <h4 className="empty-state-title" style={{ fontSize: 20 }}>
                No affiliate products yet
              </h4>
              <p className="empty-state-desc">
                Add items manually or import your own CSV. Shoppers will see them alongside any
                approved shop products.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setEditingId(null);
                  setDraft(emptyDraft());
                  setSubTab('form');
                }}
              >
                Add affiliate item
              </button>
            </div>
          ) : (
            <div className="record-list">
              {filtered.map((it) => {
                const safeUrl = getSafeHttpsUrl(it.affiliateUrl);
                return (
                  <div key={it.id} className="record-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        alignItems: 'baseline',
                      }}
                    >
                      <strong>{it.title}</strong>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: it.hidden ? 'var(--ink-muted)' : 'var(--emerald)',
                        }}
                      >
                        {it.hidden ? 'Hidden' : 'Visible'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      {it.seller} · <span style={{ textTransform: 'capitalize' }}>{it.category}</span>
                      {it.subtype ? ` (${it.subtype})` : ''} · {it.color} · Internal band:{' '}
                      <strong style={{ color: 'var(--ink)' }}>
                        {getAffiliateBudgetBandLabel(it.budgetBand)}
                      </strong>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      Occasions: {it.occasions.join(', ') || '—'} · Styles:{' '}
                      {it.styles.join(', ') || '—'} · Last checked:{' '}
                      <span className="tabular-nums">{it.lastCheckedDate}</span>
                      {safeUrl && (
                        <>
                          {' · '}
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            style={{ color: 'var(--brand)', fontWeight: 600 }}
                          >
                            Affiliate link
                          </a>
                        </>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        onClick={() => {
                          setEditingId(it.id);
                          setDraft({
                            title: it.title,
                            category: it.category,
                            subtype: it.subtype,
                            color: it.color,
                            styles: it.styles,
                            occasions: it.occasions,
                            seller: it.seller,
                            affiliateUrl: it.affiliateUrl,
                            budgetBand: it.budgetBand,
                            imageUrl: it.imageUrl,
                            lastCheckedDate: it.lastCheckedDate,
                            hidden: it.hidden,
                          });
                          setSubTab('form');
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        disabled={saving}
                        onClick={() => void handleToggleHidden(it)}
                      >
                        {it.hidden ? 'Show' : 'Hide'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-soft"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        disabled={saving}
                        onClick={() => void handleDelete(it)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'form' && (
        <form className="panel" style={{ maxWidth: 780 }} onSubmit={handleSave}>
          <div className="field-head">
            <h3 className="field-title">
              {editingId ? 'Edit affiliate item' : 'Add affiliate item'}
            </h3>
            {editingId && (
              <button
                type="button"
                className="btn btn-soft"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                onClick={() => {
                  setEditingId(null);
                  setDraft(emptyDraft());
                }}
              >
                Cancel edit
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="field-hint">Title (your own words)</label>
              <input
                className="text-input"
                required
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="Write a short original description"
              />
            </div>

            <div className="form-grid-2">
              <div>
                <label className="field-hint">Seller (e.g. Amazon.in)</label>
                <input
                  className="text-input"
                  required
                  value={draft.seller}
                  onChange={(e) => setDraft((p) => ({ ...p, seller: e.target.value }))}
                  placeholder="Seller name"
                />
              </div>
              <div>
                <label className="field-hint">Internal budget band (never shown as price)</label>
                <select
                  className="select-input"
                  value={draft.budgetBand}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      budgetBand: e.target.value as AffiliateBudgetBand,
                    }))
                  }
                >
                  {AFFILIATE_BUDGET_BANDS.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="field-hint">Affiliate link (https:// only)</label>
              <input
                className="text-input"
                type="url"
                required
                value={draft.affiliateUrl}
                onChange={(e) => setDraft((p) => ({ ...p, affiliateUrl: e.target.value }))}
                placeholder="https://..."
              />
            </div>

            <div className="form-grid-3">
              <div>
                <label className="field-hint">Category</label>
                <select
                  className="select-input"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, category: e.target.value as CategoryKey }))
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
                <label className="field-hint">Subtype (optional)</label>
                <input
                  className="text-input"
                  value={draft.subtype}
                  onChange={(e) => setDraft((p) => ({ ...p, subtype: e.target.value }))}
                  placeholder="e.g. Lehenga, Saree, Choker"
                />
              </div>
              <div>
                <label className="field-hint">Colour</label>
                <select
                  className="select-input"
                  value={draft.color}
                  onChange={(e) => setDraft((p) => ({ ...p, color: e.target.value }))}
                >
                  {COLOR_PALETTE.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div>
                <label className="field-hint">Your own image URL (optional, https:// only)</label>
                <input
                  className="text-input"
                  type="url"
                  value={draft.imageUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="Leave blank to use illustrated placeholder"
                />
              </div>
              <div>
                <label className="field-hint">Last checked date</label>
                <input
                  className="text-input"
                  type="date"
                  required
                  value={draft.lastCheckedDate}
                  onChange={(e) => setDraft((p) => ({ ...p, lastCheckedDate: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <div className="field-hint" style={{ marginBottom: 6 }}>
                Occasions
              </div>
              <div className="option-group">
                {OCCASIONS.map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    className={`opt-btn ${draft.occasions.includes(occ) ? 'selected-soft' : ''}`}
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                    onClick={() => toggleListValue('occasions', occ)}
                  >
                    {occ}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="field-hint" style={{ marginBottom: 6 }}>
                Styles
              </div>
              <div className="option-group">
                {STYLE_WORDS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`opt-btn ${draft.styles.includes(st) ? 'selected-soft' : ''}`}
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                    onClick={() => toggleListValue('styles', st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={draft.hidden}
                onChange={(e) => setDraft((p) => ({ ...p, hidden: e.target.checked }))}
              />
              Hide from shoppers (draft / paused)
            </label>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Affiliate Item'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'import' && (
        <div className="panel" style={{ maxWidth: 820 }}>
          <div className="field-head">
            <h3 className="field-title">CSV import</h3>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
              onClick={handleDownloadTemplate}
            >
              Download blank header CSV
            </button>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--ink-muted)' }}>
            Columns: <code>title, category, subtype, color, styles, occasions, seller, affiliateUrl, budgetBand, imageUrl, lastCheckedDate, hidden</code>.
            Use <code>;</code> to separate multiple styles or occasions. Allowed budget bands:{' '}
            <code>under_5k</code>, <code>5k_15k</code>, <code>15k_35k</code>, <code>35k_75k</code>,{' '}
            <code>75k_plus</code>. Links must use <code>https://</code>.
          </p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <input type="file" accept=".csv,text/csv" onChange={(e) => void handleImportFile(e)} />
          </div>

          <textarea
            className="text-input"
            style={{ minHeight: 150, fontFamily: 'monospace', fontSize: 12.5, padding: 12 }}
            placeholder={AFFILIATE_CSV_TEMPLATE}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />

          {importError && (
            <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{importError}</p>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            <button type="button" className="btn btn-outline" onClick={handlePreviewCsv}>
              Validate &amp; preview
            </button>
            {validImportCount > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void handleCommitCsv()}
              >
                {saving ? 'Importing…' : `Import ${validImportCount} valid row(s)`}
              </button>
            )}
          </div>

          {parsedRows.length > 0 && (
            <div className="record-list" style={{ marginTop: 16 }}>
              {parsedRows.map((row) => (
                <div key={row.rowNumber} className="record-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>
                      Row {row.rowNumber}: {row.rawTitle}
                    </strong>
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: row.valid ? 'var(--emerald)' : 'var(--danger)',
                      }}
                    >
                      {row.valid ? 'Valid' : 'Invalid'}
                    </span>
                  </div>
                  {!row.valid && row.error && (
                    <div style={{ fontSize: 12.5, color: 'var(--danger)' }}>{row.error}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
