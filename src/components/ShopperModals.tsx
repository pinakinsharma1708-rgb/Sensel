import React, { useEffect, useState } from 'react';
import { CATEGORIES, FEEDBACK_OPTIONS } from '../data/marketplaceData';
import { formatINR } from '../lib/rulesEngine';
import type { CuratedLook, FeedbackKey } from '../types';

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
          <button
            type="button"
            className="btn btn-soft"
            aria-label="Close modal"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RefineModal({
  open,
  onClose,
  onApply,
  onWarn,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (reasons: FeedbackKey[]) => void;
  onWarn: (msg: string) => void;
}) {
  const [selected, setSelected] = useState<FeedbackKey[]>([]);

  useEffect(() => {
    if (open) setSelected([]);
  }, [open]);

  const toggle = (key: FeedbackKey) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <ModalShell open={open} title="Adjust your look results" onClose={onClose}>
      <p style={{ marginTop: 0, color: 'var(--ink-muted)', fontSize: 14.5 }}>
        Pick what to change. Fixed rules will exclude the rejected look&apos;s items and apply
        your selection immediately.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {FEEDBACK_OPTIONS.map((opt) => {
          const active = selected.includes(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              className={`opt-btn ${active ? 'selected-soft' : ''}`}
              style={{
                justifyContent: 'space-between',
                width: '100%',
                whiteSpace: 'normal',
                textAlign: 'left',
                padding: '12px 16px',
              }}
              onClick={() => toggle(opt.key)}
            >
              <span>
                <strong style={{ display: 'block', fontSize: 14.5 }}>{opt.label}</strong>
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)', fontWeight: 400 }}>
                  {opt.hint}
                </span>
              </span>
              <span style={{ fontWeight: 700 }}>{active ? 'Selected' : 'Select'}</span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="btn btn-soft" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (selected.length === 0) {
              onWarn('Select at least one change: Lower price, Different colours, or Different style');
              return;
            }
            onApply(selected);
          }}
        >
          Apply &amp; Rematch
        </button>
      </div>
    </ModalShell>
  );
}

export function SavedLooksModal({
  open,
  savedLooks,
  onClose,
  onRemove,
  onClearAll,
  onOpenWhereToBuy,
  onCopyShareLink,
}: {
  open: boolean;
  savedLooks: CuratedLook[];
  onClose: () => void;
  onRemove: (signature: string) => void;
  onClearAll: () => void;
  onOpenWhereToBuy: (look: CuratedLook) => void;
  onCopyShareLink: (look: CuratedLook) => void;
}) {
  return (
    <ModalShell
      open={open}
      title="Saved looks"
      maxWidth={700}
      onClose={onClose}
    >
      {savedLooks.length === 0 ? (
        <p style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
          No looks saved yet. Save any look to keep it in this browser—no account needed.
        </p>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
              fontSize: 13.5,
              color: 'var(--ink-muted)',
            }}
          >
            <span>Stored locally in your browser · Sample data listings</span>
            <button
              type="button"
              className="btn btn-soft"
              style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
              onClick={onClearAll}
            >
              Clear All
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {savedLooks.map((look) => (
              <div
                key={look.signature}
                className="panel"
                style={{ padding: 16 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 12,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>
                      {look.title}
                    </strong>
                    <div className="meta-line" style={{ fontSize: 12.5 }}>
                      {look.occasion && <span>{look.occasion}</span>}
                      {look.area && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{look.area}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <strong
                    className="tabular-nums"
                    style={{ fontSize: 20, color: 'var(--brand)' }}
                  >
                    {formatINR(look.totalPrice)}
                  </strong>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
                  {look.neededCategories.map((catKey) => {
                    const it = look.items[catKey];
                    if (!it) return null;
                    const label = CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
                    return (
                      <div
                        key={catKey}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <span>
                          <strong style={{ color: 'var(--ink)' }}>{label}:</strong> {it.name} ·{' '}
                          {it.sourceType === 'local_shop'
                            ? `Local shop: ${it.shopName} (${it.area}, Delivers: ${it.delivers ? 'Yes' : 'No'})`
                            : `Online: ${it.sellerName || it.shopName}`}
                        </span>
                        <span className="tabular-nums" style={{ color: 'var(--ink)' }}>
                          {formatINR(it.price)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                      onClick={() => onOpenWhereToBuy(look)}
                    >
                      Where to buy
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                      onClick={() => onCopyShareLink(look)}
                    >
                      Share Link
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-soft"
                    style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                    onClick={() => onRemove(look.signature)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </ModalShell>
  );
}
