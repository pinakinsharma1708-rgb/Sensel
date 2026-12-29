import React, { useState } from 'react';
import {
  AREAS,
  BUDGET_PRESETS,
  CATEGORIES,
  COLOR_PALETTE,
  OCCASIONS,
} from '../data/marketplaceData';
import { formatINR } from '../lib/rulesEngine';
import type {
  CategoryKey,
  ItemNeedStatus,
  ShopperRequest,
  SourceFilterKey,
} from '../types';

interface PlannerScreenProps {
  request: ShopperRequest;
  availableAreas: string[];
  customStyleOptions: string[];
  matchingCount: number;
  hasLocalShopProducts?: boolean;
  onSelectOccasion: (occ: string) => void;
  onSelectArea: (area: string) => void;
  onSelectSourceFilter: (src: SourceFilterKey) => void;
  onToggleDeliversOnly: (val: boolean) => void;
  onSetBudget: (val: number) => void;
  onToggleStyleWord: (word: string) => void;
  onAddCustomStyle: (word: string) => void;
  onToggleColor: (mode: 'use' | 'avoid', colorName: string) => void;
  onSetItemStatus: (catKey: CategoryKey, status: ItemNeedStatus) => void;
  onSetOwnedNote: (note: string) => void;
  onReset: () => void;
  onBuildLooks: () => void;
}

const PLANNER_STEPS = [
  { id: 1 as const, kicker: 'Step 1', title: 'Occasion & budget' },
  { id: 2 as const, kicker: 'Step 2', title: 'Style & colours' },
  { id: 3 as const, kicker: 'Step 3', title: 'Items needed' },
];

export function PlannerScreen({
  request,
  availableAreas,
  customStyleOptions,
  matchingCount,
  hasLocalShopProducts = true,
  onSelectOccasion,
  onSelectArea,
  onSelectSourceFilter,
  onToggleDeliversOnly,
  onSetBudget,
  onToggleStyleWord,
  onAddCustomStyle,
  onToggleColor,
  onSetItemStatus,
  onSetOwnedNote,
  onReset,
  onBuildLooks,
}: PlannerScreenProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customStyleInput, setCustomStyleInput] = useState('');
  const areaChoices = availableAreas.length > 0 ? availableAreas : AREAS;

  const handleAddStyle = () => {
    const val = customStyleInput.trim();
    if (!val) return;
    onAddCustomStyle(val);
    setCustomStyleInput('');
  };

  const neededCount = CATEGORIES.filter((c) => request.itemStatus[c.key] === 'need').length;

  return (
    <section style={{ maxWidth: 920, margin: '0 auto' }}>
      <div className="section-head">
        <div>
          <h1 className="section-title">Find my look</h1>
          <p className="section-sub">
            Answer three quick steps. Totals never exceed your chosen budget ceiling.
          </p>
        </div>
        <button type="button" className="btn btn-soft" onClick={onReset}>
          Clear preferences
        </button>
      </div>

      <div className="step-nav" role="tablist" aria-label="Look planner steps">
        {PLANNER_STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={step === s.id}
            className={`step-btn ${step === s.id ? 'active' : ''}`}
            onClick={() => setStep(s.id)}
          >
            <span className="step-btn-kicker">{s.kicker}</span>
            <span className="step-btn-title">{s.title}</span>
          </button>
        ))}
      </div>

      <div className="brief-strip" style={{ marginBottom: 18 }}>
        <div className="meta-line">
          <span>
            Occasion: <strong>{request.occasion}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Budget: <strong>{formatINR(request.budget)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Needed: <strong>{neededCount} of 4</strong>
          </span>
          {request.styleWords.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Style: <strong>{request.styleWords.join(', ')}</strong>
              </span>
            </>
          )}
        </div>
        <div style={{ fontSize: 13.5, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
          {matchingCount > 0 ? `${matchingCount} current match(es)` : 'Ready to search'}
        </div>
      </div>

      <div className="panel">
        {step === 1 && (
          <div>
            <div className="field-head">
              <h2 className="field-title">Occasion</h2>
              <span className="field-hint">Required match</span>
            </div>
            <div className="option-group">
              {OCCASIONS.map((occ) => (
                <button
                  key={occ}
                  type="button"
                  className={`opt-btn ${request.occasion === occ ? 'selected' : ''}`}
                  onClick={() => onSelectOccasion(occ)}
                >
                  {occ}
                </button>
              ))}
            </div>

            {hasLocalShopProducts && (
              <>
                <hr className="panel-divider" />

                <div className="field-head">
                  <h2 className="field-title">Shop source &amp; area</h2>
                  <span className="field-hint">Local shops or online sellers</span>
                </div>
                <div className="option-group" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className={`opt-btn ${request.sourceFilter === 'all' ? 'selected-soft' : ''}`}
                    onClick={() => onSelectSourceFilter('all')}
                  >
                    Local &amp; Online
                  </button>
                  <button
                    type="button"
                    className={`opt-btn ${request.sourceFilter === 'local_shop' ? 'selected-soft' : ''}`}
                    onClick={() => onSelectSourceFilter('local_shop')}
                  >
                    Local Shops Only
                  </button>
                  <button
                    type="button"
                    className={`opt-btn ${request.sourceFilter === 'online' ? 'selected-soft' : ''}`}
                    onClick={() => onSelectSourceFilter('online')}
                  >
                    Online Only
                  </button>
                </div>

                {request.sourceFilter !== 'online' && (
                  <>
                    <div className="option-group">
                      {areaChoices.map((area) => (
                        <button
                          key={area}
                          type="button"
                          className={`opt-btn ${request.area === area ? 'selected' : ''}`}
                          onClick={() => onSelectArea(area)}
                        >
                          {area}
                        </button>
                      ))}
                    </div>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        marginTop: 12,
                        fontSize: 13.5,
                        color: 'var(--ink-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={request.deliversOnly}
                        onChange={(e) => onToggleDeliversOnly(e.target.checked)}
                      />
                      Only local shops that offer delivery
                    </label>
                  </>
                )}
              </>
            )}

            <hr className="panel-divider" />

            <div className="field-head">
              <h2 className="field-title">Total budget (INR)</h2>
              <span className="field-hint">Strict ceiling for all needed items</span>
            </div>
            <div className="budget-row">
              <div className="rupee-wrap">
                <span className="rupee-symbol">₹</span>
                <input
                  type="number"
                  aria-label="Total budget in Indian Rupees"
                  className="rupee-input"
                  min={5000}
                  max={500000}
                  step={5000}
                  value={request.budget}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num)) onSetBudget(num);
                  }}
                />
              </div>
              <div className="option-group">
                {BUDGET_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`opt-btn tabular-nums ${request.budget === p ? 'selected-soft' : ''}`}
                    onClick={() => onSetBudget(p)}
                  >
                    {formatINR(p)}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="range"
              aria-label="Adjust total budget slider"
              min={15000}
              max={300000}
              step={5000}
              value={Math.min(300000, Math.max(15000, request.budget))}
              onChange={(e) => onSetBudget(Number(e.target.value))}
            />
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="field-head">
              <h2 className="field-title">Style</h2>
              <span className="field-hint">Optional</span>
            </div>
            <div className="option-group">
              {customStyleOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`opt-btn ${request.styleWords.includes(st) ? 'selected-soft' : ''}`}
                  onClick={() => onToggleStyleWord(st)}
                >
                  {st}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                type="text"
                className="text-input"
                placeholder="Add another style word..."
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
                Add
              </button>
            </div>

            <hr className="panel-divider" />

            <div className="field-head">
              <h2 className="field-title">Colours to use</h2>
              <span className="field-hint">Preferred shades</span>
            </div>
            <div className="option-group">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`opt-btn ${request.useColors.includes(c.name) ? 'selected-soft' : ''}`}
                  onClick={() => onToggleColor('use', c.name)}
                >
                  <span className="swatch" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>

            <hr className="panel-divider" />

            <div className="field-head">
              <h2 className="field-title">Colours to avoid</h2>
              <span className="field-hint">Strictly excluded</span>
            </div>
            <div className="option-group">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`opt-btn ${request.avoidColors.includes(c.name) ? 'avoid-selected' : ''}`}
                  onClick={() => onToggleColor('avoid', c.name)}
                >
                  <span className="swatch" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="field-head">
              <h2 className="field-title">Items needed &amp; already owned</h2>
              <span className="field-hint">Only “Need” counts in total</span>
            </div>
            <div className="need-list">
              {CATEGORIES.map((cat) => {
                const status = request.itemStatus[cat.key];
                return (
                  <div key={cat.key} className="need-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 15 }}>{cat.label}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                        {status === 'need'
                          ? 'Included from matching sellers'
                          : status === 'owned'
                            ? 'Marked already owned · excluded'
                            : 'Skipped for this look'}
                      </div>
                    </div>
                    <div className="segmented" role="group" aria-label={`${cat.label} preference`}>
                      <button
                        type="button"
                        className={`seg-btn ${status === 'need' ? 'active-need' : ''}`}
                        onClick={() => onSetItemStatus(cat.key, 'need')}
                      >
                        Need
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${status === 'owned' ? 'active-owned' : ''}`}
                        onClick={() => onSetItemStatus(cat.key, 'owned')}
                      >
                        Own
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${status === 'skip' ? 'active-skip' : ''}`}
                        onClick={() => onSetItemStatus(cat.key, 'skip')}
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 14 }}>
              <input
                type="text"
                className="text-input"
                placeholder="Optional note about piece(s) you already own"
                value={request.ownedNote}
                onChange={(e) => onSetOwnedNote(e.target.value)}
              />
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginTop: 24,
            paddingTop: 18,
            borderTop: '1px solid var(--border)',
          }}
        >
          <div>
            {step > 1 ? (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
              >
                Back
              </button>
            ) : (
              <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Step 1 of 3</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {step < 3 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
              >
                Next step
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onBuildLooks}>
                See my looks
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
