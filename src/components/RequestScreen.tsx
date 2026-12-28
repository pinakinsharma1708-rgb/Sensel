import React, { useState } from 'react';
import { BUDGET_PRESETS, CATEGORIES, COLOR_PALETTE, OCCASIONS } from '../data/constants';
import { formatINR } from '../lib/rulesEngine';
import type { CategoryKey, RequestState } from '../types';

interface RequestScreenProps {
  requestState: RequestState;
  customStyleOptions: string[];
  submitting: boolean;
  onSelectOccasion: (occ: string) => void;
  onSetBudget: (val: number) => void;
  onToggleStyleWord: (word: string) => void;
  onAddCustomStyle: (word: string) => void;
  onToggleColor: (mode: 'use' | 'avoid', colorName: string) => void;
  onToggleOwned: (catKey: CategoryKey) => void;
  onSetOwnedNote: (note: string) => void;
  onReset: () => void;
  onSubmit: () => void;
}

export function RequestScreen({
  requestState,
  customStyleOptions,
  submitting,
  onSelectOccasion,
  onSetBudget,
  onToggleStyleWord,
  onAddCustomStyle,
  onToggleColor,
  onToggleOwned,
  onSetOwnedNote,
  onReset,
  onSubmit,
}: RequestScreenProps) {
  const [customStyleInput, setCustomStyleInput] = useState('');

  const handleAddStyle = () => {
    const val = customStyleInput.trim();
    if (!val) return;
    onAddCustomStyle(val);
    setCustomStyleInput('');
  };

  return (
    <section className="screen">
      <div className="section-head">
        <div>
          <h2 className="section-title">New Client Styling Brief</h2>
          <p className="section-sub">
            Every session is saved. Looks are built with fixed rules using only available products within budget.
          </p>
        </div>
        <button type="button" className="btn btn-soft" onClick={onReset}>
          New Client / Clear Brief
        </button>
      </div>

      <div className="form-grid">
        <div>
          <div className="card">
            <div className="field-label">
              <span>Occasion</span>
              <span className="field-hint">Required match</span>
            </div>
            <div className="chip-group">
              {OCCASIONS.map((occ) => (
                <button
                  key={occ}
                  type="button"
                  className={`chip ${requestState.occasion === occ ? 'selected' : ''}`}
                  onClick={() => onSelectOccasion(occ)}
                >
                  {occ}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="field-label">
              <span>Total Budget (INR)</span>
              <span className="field-hint">Strict ceiling (never exceeded)</span>
            </div>
            <div className="budget-display-row">
              <div className="rupee-input-wrap">
                <span className="rupee-symbol">₹</span>
                <input
                  type="number"
                  className="rupee-input"
                  min={5000}
                  max={1000000}
                  step={5000}
                  value={requestState.budget}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num)) onSetBudget(num);
                  }}
                />
              </div>
              <div className="chip-group">
                {BUDGET_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`chip ${requestState.budget === p ? 'selected' : ''}`}
                    onClick={() => onSetBudget(p)}
                  >
                    {formatINR(p)}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="range"
              min={15000}
              max={350000}
              step={5000}
              value={Math.min(350000, Math.max(15000, requestState.budget))}
              onChange={(e) => onSetBudget(Number(e.target.value))}
            />
          </div>

          <div className="card">
            <div className="field-label">
              <span>Style Words</span>
              <span className="field-hint">Must match selected styles</span>
            </div>
            <div className="chip-group">
              {customStyleOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`chip ${requestState.styleWords.includes(st) ? 'selected' : ''}`}
                  onClick={() => onToggleStyleWord(st)}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="inline-add">
              <input
                type="text"
                className="text-input"
                placeholder="Add custom style word..."
                value={customStyleInput}
                onChange={(e) => setCustomStyleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStyle();
                  }
                }}
              />
              <button type="button" className="btn btn-outline" onClick={handleAddStyle}>
                + Add
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="field-label">
              <span>Colours to Use</span>
              <span className="field-hint">Preferred shades</span>
            </div>
            <div className="chip-group">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`chip ${requestState.useColors.includes(c.name) ? 'selected' : ''}`}
                  onClick={() => onToggleColor('use', c.name)}
                >
                  <span className="swatch" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>

            <div className="field-label" style={{ marginTop: 20 }}>
              <span>Colours to Avoid</span>
              <span className="field-hint">Strictly excluded</span>
            </div>
            <div className="chip-group">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`chip ${requestState.avoidColors.includes(c.name) ? 'avoid-selected' : ''}`}
                  onClick={() => onToggleColor('avoid', c.name)}
                >
                  <span className="swatch" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="field-label">
              <span>Items Shopper Already Owns</span>
              <span className="field-hint">Categories skipped completely</span>
            </div>
            <div className="owned-grid">
              {CATEGORIES.map((cat) => {
                const active = requestState.owned[cat.key];
                return (
                  <div
                    key={cat.key}
                    className={`owned-item ${active ? 'active' : ''}`}
                    role="checkbox"
                    aria-checked={active}
                    tabIndex={0}
                    onClick={() => onToggleOwned(cat.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleOwned(cat.key);
                      }
                    }}
                  >
                    <div className="owned-check">{active ? '✓' : ''}</div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>Already owns {cat.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {active ? 'Category skipped' : 'Selected from catalog'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: 12 }}>
              <input
                type="text"
                className="text-input"
                placeholder="Optional stylist note about shopper's owned piece(s)"
                value={requestState.ownedNote}
                onChange={(e) => onSetOwnedNote(e.target.value)}
              />
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 54, fontSize: 17 }}
              onClick={onSubmit}
              disabled={submitting}
            >
              {submitting ? 'Building Looks…' : 'Build Up to 3 Complete Looks →'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
