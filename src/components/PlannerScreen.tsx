import React, { useState } from 'react';
import {
  AREAS,
  BUDGET_PRESETS,
  CATEGORIES,
  CITY_NAME,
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

const HERO_IMAGE = '/src/assets/images/sensel_bridal_marketplace_hero_1798478123121.jpg';

interface PlannerScreenProps {
  request: ShopperRequest;
  availableAreas: string[];
  customStyleOptions: string[];
  matchingCount: number;
  isLiveData: boolean;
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
  onOpenSell: () => void;
}

export function PlannerScreen({
  request,
  availableAreas,
  customStyleOptions,
  matchingCount,
  isLiveData,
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
  onOpenSell,
}: PlannerScreenProps) {
  const [customStyleInput, setCustomStyleInput] = useState('');
  const areaChoices = availableAreas.length > 0 ? availableAreas : AREAS;

  const handleAddStyle = () => {
    const val = customStyleInput.trim();
    if (!val) return;
    onAddCustomStyle(val);
    setCustomStyleInput('');
  };

  const scrollToPlanner = () => {
    document.getElementById('brief-builder')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      <section className="hero-split">
        <div className="hero-copy">
          <div className="hero-kicker">
            {CITY_NAME} Wedding &amp; Festive Guide ·{' '}
            {isLiveData ? 'Live Catalog' : 'Sample Preview'}
          </div>
          <h1 className="hero-title">
            Complete wedding and festive looks built to your budget
          </h1>
          <p className="hero-desc">
            Browse without signing in. Combine nearby local shops and curated online sellers by
            occasion, neighbourhood, budget, colours, and pieces you already own—matched with
            fixed code rules.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={scrollToPlanner}>
              Build My 3 Looks
            </button>
            <button type="button" className="btn btn-outline" onClick={onBuildLooks}>
              View Current Matches ({matchingCount})
            </button>
          </div>
        </div>

        <div className="hero-media">
          <img
            src={HERO_IMAGE}
            alt="Editorial flat-lay of burgundy embroidered silk, ivory tissue dupatta, kundan choker, and silk potli on travertine stone"
            referrerPolicy="no-referrer"
          />
          <div className="hero-media-caption">
            {isLiveData
              ? 'Editorial styling visual · Live availability managed by SENSEL admin'
              : 'Editorial styling visual · Currently previewing clearly labelled sample data'}
          </div>
        </div>
      </section>

      <section className="enrol-banner" aria-label="Sell on SENSEL">
        <div>
          <div className="hero-kicker" style={{ marginBottom: 2 }}>
            For Local Shops &amp; Online Sellers
          </div>
          <h2 className="enrol-banner-title">Sell on SENSEL: enrol your shop</h2>
          <p className="enrol-banner-desc">
            List your wedding and festive collection so shoppers find your pieces in complete,
            budget-matched looks. Sign in with Google, submit your shop details, and start adding
            products after approval and AutoPay setup.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenSell}>
          Sell on SENSEL: enrol your shop
        </button>
      </section>

      <section id="brief-builder">
        <div className="section-head">
          <div>
            <h2 className="section-title">Choose your preferences</h2>
            <p className="section-sub">
              Every rule is checked in fixed code. Totals never exceed your chosen budget ceiling.
            </p>
          </div>
          <button type="button" className="btn btn-soft" onClick={onReset}>
            Clear Preferences
          </button>
        </div>

        <div className="planner-grid">
          <div className="panel">
            <div className="field-head">
              <h3 className="field-title">1. Occasion</h3>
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

            <hr className="panel-divider" />

            <div className="field-head">
              <h3 className="field-title">2. Shop Source &amp; City Area</h3>
              <span className="field-hint">Local shops by area or online sellers</span>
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

            <hr className="panel-divider" />

            <div className="field-head">
              <h3 className="field-title">3. Total Budget (INR)</h3>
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

            <hr className="panel-divider" />

            <div className="field-head">
              <h3 className="field-title">4. Style</h3>
              <span className="field-hint">Optional · items match selected styles</span>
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
          </div>

          <div className="panel">
            <div className="field-head">
              <h3 className="field-title">5. Colours to Use</h3>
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

            <div className="field-head" style={{ marginTop: 22 }}>
              <h3 className="field-title">6. Colours to Avoid</h3>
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

            <hr className="panel-divider" />

            <div className="field-head">
              <h3 className="field-title">7. Items Needed &amp; Already Owned</h3>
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

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 52, fontSize: 16, marginTop: 22 }}
              onClick={onBuildLooks}
            >
              See 3 Complete Looks
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
