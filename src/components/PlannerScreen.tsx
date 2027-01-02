import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import React, { useMemo, useState } from 'react';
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

const OCCASION_VISUALS: Record<
  string,
  { image: string; bgClass: 'pic-bg-cream' | 'pic-bg-marigold'; alt: string }
> = {
  Mehendi: {
    image: '/assets/aistudio/image_7827e344.png',
    bgClass: 'pic-bg-marigold',
    alt: 'Woman in an emerald green embroidered lehenga',
  },
  Haldi: {
    image: '/assets/aistudio/image_97735dc6.png',
    bgClass: 'pic-bg-cream',
    alt: 'Woman in a yellow embroidered haldi lehenga',
  },
  Sangeet: {
    image: '/assets/aistudio/image_cb683859.png',
    bgClass: 'pic-bg-marigold',
    alt: 'Woman in a rani pink embroidered saree',
  },
  'Wedding / Pheras': {
    image: '/assets/aistudio/image_42538123.png',
    bgClass: 'pic-bg-cream',
    alt: 'Woman in a red embroidered bridal lehenga',
  },
  Reception: {
    image: '/assets/aistudio/image_f663e6ff.png',
    bgClass: 'pic-bg-cream',
    alt: 'Man in a navy bandhgala suit',
  },
  Cocktail: {
    image: '/assets/aistudio/image_d6616428.png',
    bgClass: 'pic-bg-cream',
    alt: 'Woman in a wine sequined evening gown',
  },
  'Festive / Puja': {
    image: '/assets/aistudio/image_08724c20.png',
    bgClass: 'pic-bg-marigold',
    alt: 'Man in an ivory and gold embroidered sherwani',
  },
};

const CATEGORY_VISUALS: Record<CategoryKey, { image: string; pos: string; alt: string }> = {
  outfit: {
    image: '/assets/aistudio/image_060a2edc.png',
    pos: 'center center',
    alt: 'Festive accessories styling composition',
  },
  jewellery: {
    image: '/assets/aistudio/image_060a2edc.png',
    pos: '38% 82%',
    alt: 'Gold chandbali earrings and bangles',
  },
  footwear: {
    image: '/assets/aistudio/image_060a2edc.png',
    pos: '78% 35%',
    alt: 'Ivory and gold embroidered juttis',
  },
  bag: {
    image: '/assets/aistudio/image_060a2edc.png',
    pos: '18% 42%',
    alt: 'Ivory and gold potli bag',
  },
};

type QuestionId = 'occasion' | 'budget' | 'style' | 'colors' | 'items' | 'source';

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
  const questionOrder = useMemo<QuestionId[]>(
    () =>
      hasLocalShopProducts
        ? ['occasion', 'budget', 'style', 'colors', 'items', 'source']
        : ['occasion', 'budget', 'style', 'colors', 'items'],
    [hasLocalShopProducts],
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [colorTab, setColorTab] = useState<'use' | 'avoid'>('use');
  const [customStyleInput, setCustomStyleInput] = useState('');

  const safeIdx = Math.min(stepIdx, questionOrder.length - 1);
  const currentQ = questionOrder[safeIdx];
  const totalQ = questionOrder.length;
  const progressPct = Math.round(((safeIdx + 1) / totalQ) * 100);
  const areaChoices = availableAreas.length > 0 ? availableAreas : AREAS;
  const neededCount = CATEGORIES.filter((c) => request.itemStatus[c.key] === 'need').length;

  const handleAddStyle = () => {
    const val = customStyleInput.trim();
    if (!val) return;
    onAddCustomStyle(val);
    setCustomStyleInput('');
  };

  const handleNext = () => {
    if (safeIdx < totalQ - 1) {
      setStepIdx(safeIdx + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onBuildLooks();
    }
  };

  const handleBack = () => {
    if (safeIdx > 0) {
      setStepIdx(safeIdx - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <section className="q-shell" aria-label="Find my look questionnaire">
      <div className="q-topbar">
        <span className="q-counter tabular-nums">
          Question {safeIdx + 1} of {totalQ}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
            {matchingCount > 0 ? `${matchingCount} current match(es)` : 'Find my look'}
          </span>
          <button
            type="button"
            className="btn btn-soft"
            style={{ minHeight: 36, padding: '5px 12px', fontSize: 13 }}
            onClick={() => {
              setStepIdx(0);
              onReset();
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div
        className="q-progress-track"
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="q-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="q-stage">
        <div key={currentQ} className="q-step-animate">
        {currentQ === 'occasion' && (
          <div>
            <h1 className="q-headline">Which celebration are you dressing for?</h1>
            <p className="q-sub">Pick one occasion to start matching your complete look.</p>
            <div className="pic-grid">
              {OCCASIONS.map((occ) => {
                const vis = OCCASION_VISUALS[occ] || {
                  image: '/assets/aistudio/image_7827e344.png',
                  bgClass: 'pic-bg-marigold' as const,
                  alt: occ,
                };
                const selected = request.occasion === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    aria-pressed={selected}
                    className={`pic-card ${selected ? 'selected' : ''}`}
                    onClick={() => onSelectOccasion(occ)}
                  >
                    <div className={`pic-card-media ${vis.bgClass}`}>
                      <img src={vis.image} alt={vis.alt} />
                    </div>
                    <div className="pic-card-body">
                      <span className="pic-card-label">{occ}</span>
                      {selected && <Check size={18} style={{ flexShrink: 0 }} />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {currentQ === 'budget' && (
          <div>
            <h1 className="q-headline">What is your total budget?</h1>
            <p className="q-sub">
              Your strict ceiling for everything you mark as needed. Shop totals never exceed this
              amount.
            </p>
            <div className="q-budget-box">
              <div className="q-budget-display">
                <span className="q-budget-rupee">₹</span>
                <input
                  type="number"
                  aria-label="Total budget in Indian Rupees"
                  className="q-budget-input"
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

              <div className="q-preset-grid">
                {BUDGET_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`q-preset-btn ${request.budget === p ? 'selected' : ''}`}
                    onClick={() => onSetBudget(p)}
                  >
                    {formatINR(p)}
                  </button>
                ))}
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
              <div
                className="tabular-nums"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  color: 'var(--ink-muted)',
                  marginTop: 4,
                }}
              >
                <span>₹15,000</span>
                <span>₹3,00,000</span>
              </div>
            </div>
          </div>
        )}

        {currentQ === 'style' && (
          <div>
            <h1 className="q-headline">What mood or style feels right?</h1>
            <p className="q-sub">
              Optional — select as many words as you like, or add your own below.
            </p>
            <div className="q-style-grid">
              {customStyleOptions.map((st) => {
                const selected = request.styleWords.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={selected}
                    className={`q-style-card ${selected ? 'selected' : ''}`}
                    onClick={() => onToggleStyleWord(st)}
                  >
                    <span>{st}</span>
                    <span className="q-style-mark">{selected ? 'Selected' : 'Tap to include'}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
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
          </div>
        )}

        {currentQ === 'colors' && (
          <div>
            <h1 className="q-headline">Which colours speak to you?</h1>
            <p className="q-sub">
              Choose shades you want to wear, or switch to exclude colours you never want shown.
            </p>

            <div className="subtabs" role="tablist" aria-label="Colour preference mode">
              <button
                type="button"
                role="tab"
                aria-selected={colorTab === 'use'}
                className={`subtab-btn ${colorTab === 'use' ? 'active' : ''}`}
                onClick={() => setColorTab('use')}
              >
                Colours to use {request.useColors.length > 0 ? `(${request.useColors.length})` : ''}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={colorTab === 'avoid'}
                className={`subtab-btn ${colorTab === 'avoid' ? 'active' : ''}`}
                style={
                  colorTab === 'avoid'
                    ? { background: 'var(--danger)', borderColor: 'var(--danger)' }
                    : undefined
                }
                onClick={() => setColorTab('avoid')}
              >
                Colours to avoid{' '}
                {request.avoidColors.length > 0 ? `(${request.avoidColors.length})` : ''}
              </button>
            </div>

            <div className="q-color-grid">
              {COLOR_PALETTE.map((c) => {
                const isUse = request.useColors.includes(c.name);
                const isAvoid = request.avoidColors.includes(c.name);
                const activeClass =
                  colorTab === 'use'
                    ? isUse
                      ? 'selected-use'
                      : ''
                    : isAvoid
                      ? 'selected-avoid'
                      : '';
                return (
                  <button
                    key={c.name}
                    type="button"
                    aria-pressed={colorTab === 'use' ? isUse : isAvoid}
                    className={`q-color-card ${activeClass}`}
                    onClick={() => onToggleColor(colorTab, c.name)}
                  >
                    <div className="q-color-block" style={{ background: c.hex }} />
                    <div className="q-color-name">{c.name}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {currentQ === 'items' && (
          <div>
            <h1 className="q-headline">Which pieces do you still need?</h1>
            <p className="q-sub">Only items marked “Need” count in your budget.</p>
            <div className="q-items-grid">
              {CATEGORIES.map((cat) => {
                const status = request.itemStatus[cat.key];
                const vis = CATEGORY_VISUALS[cat.key];
                return (
                  <div key={cat.key} className="q-item-card">
                    <div className="q-item-card-top">
                      <img
                        src={vis.image}
                        alt={vis.alt}
                        style={{ objectPosition: vis.pos }}
                      />
                    </div>
                    <div className="q-item-card-body">
                      <div>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 20,
                            lineHeight: 1.15,
                          }}
                        >
                          {cat.label}
                        </div>
                        <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                          {status === 'need'
                            ? 'Included in matched looks'
                            : status === 'owned'
                              ? 'Already owned · excluded'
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
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 18 }}>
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

        {currentQ === 'source' && hasLocalShopProducts && (
          <div>
            <h1 className="q-headline">Where should we look?</h1>
            <p className="q-sub">Search local shops, online sellers, or both together.</p>
            <div className="q-style-grid" style={{ marginBottom: 22 }}>
              {(
                [
                  ['all', 'Local & Online', 'Best mix of boutiques and curated links'],
                  ['local_shop', 'Local Shops Only', 'Approved neighbourhood boutiques'],
                  ['online', 'Online Only', 'Curated online & affiliate picks'],
                ] as [SourceFilterKey, string, string][]
              ).map(([key, label, hint]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={request.sourceFilter === key}
                  className={`q-style-card ${request.sourceFilter === key ? 'selected' : ''}`}
                  onClick={() => onSelectSourceFilter(key)}
                >
                  <span>{label}</span>
                  <span className="q-style-mark">{hint}</span>
                </button>
              ))}
            </div>

            {request.sourceFilter !== 'online' && (
              <div className="panel">
                <div className="field-head">
                  <h2 className="field-title">Mumbai area</h2>
                  <span className="field-hint">Choose one or search all areas</span>
                </div>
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
                    marginTop: 16,
                    fontSize: 14.5,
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
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <div className="q-recap">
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

      <div className="q-nav-bar">
        <div>
          {safeIdx > 0 ? (
            <button type="button" className="btn btn-outline" onClick={handleBack}>
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>
          ) : (
            <span style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Take it one choice at a time
            </span>
          )}
        </div>

        <button type="button" className="btn btn-primary" onClick={handleNext}>
          <span>{safeIdx < totalQ - 1 ? 'Next question' : 'See my looks'}</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
}
