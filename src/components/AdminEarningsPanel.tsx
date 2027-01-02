import React, { useMemo, useState } from 'react';
import {
  deleteAffiliateEarningAdmin,
  getTimeMs,
  saveAffiliateEarningAdmin,
} from '../lib/firebase';
import { formatINR } from '../lib/rulesEngine';
import {
  getCurrentMonthString,
  validateEarningDraft,
  type EarningDraftInput,
} from '../lib/validation';
import type {
  AffiliateClickRecord,
  AffiliateEarningRecord,
  AffiliateProductRecord,
} from '../types';

interface AdminEarningsPanelProps {
  affiliateProducts: AffiliateProductRecord[];
  clicks: AffiliateClickRecord[];
  earnings: AffiliateEarningRecord[];
  loading: boolean;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function emptyEarningDraft(): EarningDraftInput {
  return {
    month: getCurrentMonthString(),
    program: 'Amazon Associates',
    amount: 0,
    ordersReported: 0,
    notes: '',
  };
}

function formatDateFromClick(c: AffiliateClickRecord): string {
  const ms = getTimeMs(c.createdAt);
  if (ms > 0) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }
  return c.date || 'Unknown';
}

export function AdminEarningsPanel({
  affiliateProducts,
  clicks,
  earnings,
  loading,
  onChanged,
  onNotify,
}: AdminEarningsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EarningDraftInput>(emptyEarningDraft);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const productTitles = useMemo(() => {
    const map = new Map<string, string>();
    affiliateProducts.forEach((p) => map.set(p.id, p.title));
    return map;
  }, [affiliateProducts]);

  const clicksByProduct = useMemo(() => {
    const map = new Map<string, { productId: string; title: string; seller: string; count: number; lastDate: string }>();
    clicks.forEach((c) => {
      const dateStr = formatDateFromClick(c);
      const existing = map.get(c.productId);
      if (existing) {
        existing.count += 1;
        if (dateStr > existing.lastDate) existing.lastDate = dateStr;
      } else {
        map.set(c.productId, {
          productId: c.productId,
          title: productTitles.get(c.productId) || c.productId,
          seller: c.seller || '—',
          count: 1,
          lastDate: dateStr,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [clicks, productTitles]);

  const clicksByDate = useMemo(() => {
    const map = new Map<string, number>();
    clicks.forEach((c) => {
      const dateStr = formatDateFromClick(c);
      map.set(dateStr, (map.get(dateStr) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [clicks]);

  const totalCommission = useMemo(
    () => earnings.reduce((s, e) => s + Number(e.amount || 0), 0),
    [earnings],
  );
  const totalOrdersReported = useMemo(
    () => earnings.reduce((s, e) => s + Number(e.ordersReported || 0), 0),
    [earnings],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const checked = validateEarningDraft(draft);
    if (!checked.ok) {
      setErrorMsg(checked.error);
      return;
    }
    setSaving(true);
    try {
      await saveAffiliateEarningAdmin(editingId, checked.data);
      onNotify(editingId ? 'Commission entry updated' : 'Commission entry saved');
      setEditingId(null);
      setDraft(emptyEarningDraft());
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save commission entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: AffiliateEarningRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteAffiliateEarningAdmin(entry.id);
      onNotify(`Deleted commission entry for ${entry.month}`);
      if (editingId === entry.id) {
        setEditingId(null);
        setDraft(emptyEarningDraft());
      }
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {errorMsg && (
        <div className="diagnostic-box" style={{ padding: 14 }}>
          <p style={{ margin: 0 }}>{errorMsg}</p>
        </div>
      )}

      <div className="stat-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card">
          <div className="stat-label">Recorded clicks (not sales)</div>
          <div className="stat-value">{loading ? '…' : clicks.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reported commission (INR)</div>
          <div className="stat-value" style={{ color: 'var(--emerald)' }}>
            {loading ? '…' : formatINR(totalCommission)}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Orders from affiliate reports</div>
          <div className="stat-value">{loading ? '…' : totalOrdersReported}</div>
        </div>
      </div>

      <div className="panel" style={{ background: 'var(--bg)', padding: 16 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
          <strong>Clicks are never counted as sales.</strong> Enter actual monthly commissions and
          shipped order counts below directly from your official affiliate reports. Recorded clicks
          contain no personal data and are rate-limited to block bulk spam (Firestore clicks record
          verified signed-in clicks only to keep public writes closed).
        </p>
      </div>

      <div className="panel">
        <div className="field-head">
          <h3 className="field-title">Clicks by product</h3>
          <span className="field-hint">{clicksByProduct.length} product(s)</span>
        </div>
        {clicksByProduct.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 13.5 }}>
            No affiliate clicks recorded yet.
          </p>
        ) : (
          <div className="record-list">
            {clicksByProduct.map((row) => (
              <div key={row.productId} className="record-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <strong>{row.title}</strong>
                  <strong className="tabular-nums">{row.count} click(s)</strong>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  {row.seller} · Last click: {row.lastDate} · Click only (not a sale)
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="field-head">
          <h3 className="field-title">Clicks by date</h3>
          <span className="field-hint">{clicksByDate.length} day(s)</span>
        </div>
        {clicksByDate.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 13.5 }}>
            No daily click records yet.
          </p>
        ) : (
          <div className="record-list">
            {clicksByDate.map((row) => (
              <div
                key={row.date}
                className="record-card"
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span className="tabular-nums" style={{ fontWeight: 600 }}>
                  {row.date}
                </span>
                <span className="tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {row.count} click(s)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="panel" style={{ maxWidth: 760 }} onSubmit={handleSave}>
        <div className="field-head">
          <h3 className="field-title">
            {editingId ? 'Edit monthly commission' : 'Enter monthly commission'}
          </h3>
          {editingId && (
            <button
              type="button"
              className="btn btn-soft"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
              onClick={() => {
                setEditingId(null);
                setDraft(emptyEarningDraft());
              }}
            >
              Cancel edit
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gap: 12 }}>
          <div className="form-grid-2">
            <div>
              <label className="field-hint">Month (YYYY-MM)</label>
              <input
                className="text-input"
                type="month"
                required
                value={draft.month}
                onChange={(e) => setDraft((p) => ({ ...p, month: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-hint">Affiliate program / seller</label>
              <input
                className="text-input"
                required
                value={draft.program}
                onChange={(e) => setDraft((p) => ({ ...p, program: e.target.value }))}
                placeholder="Amazon Associates"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label className="field-hint">Commission earned (INR, from report)</label>
              <input
                className="text-input tabular-nums"
                type="number"
                min={0}
                step="0.01"
                required
                value={draft.amount}
                onChange={(e) => setDraft((p) => ({ ...p, amount: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="field-hint">Orders reported (optional, from report)</label>
              <input
                className="text-input tabular-nums"
                type="number"
                min={0}
                step="1"
                value={draft.ordersReported}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, ordersReported: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div>
            <label className="field-hint">Notes (optional)</label>
            <input
              className="text-input"
              maxLength={300}
              value={draft.notes}
              onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
              placeholder="e.g. Report downloaded date"
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Commission Entry'}
          </button>
        </div>
      </form>

      <div className="panel">
        <div className="field-head">
          <h3 className="field-title">Saved monthly reports</h3>
          <span className="field-hint">{earnings.length} entry/entries</span>
        </div>
        {earnings.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 13.5 }}>
            No monthly commission reports entered yet.
          </p>
        ) : (
          <div className="record-list">
            {earnings.map((entry) => (
              <div key={entry.id} className="record-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <strong>
                    {entry.month} · {entry.program}
                  </strong>
                  <strong className="tabular-nums" style={{ color: 'var(--emerald)' }}>
                    {formatINR(entry.amount)}
                  </strong>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Reported orders: {entry.ordersReported}
                  {entry.notes ? ` · ${entry.notes}` : ''}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                    onClick={() => {
                      setEditingId(entry.id);
                      setDraft({
                        month: entry.month,
                        program: entry.program,
                        amount: entry.amount,
                        ordersReported: entry.ordersReported,
                        notes: entry.notes,
                      });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-soft"
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                    disabled={saving}
                    onClick={() => void handleDelete(entry)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
