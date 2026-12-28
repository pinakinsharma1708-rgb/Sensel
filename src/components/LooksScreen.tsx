import React from 'react';
import { CATEGORIES } from '../data/constants';
import { formatINR, getEffectiveBudget, getItemVisualSrc } from '../lib/rulesEngine';
import type { CurationResult, RequestState, SessionSignals } from '../types';

interface LooksScreenProps {
  requestState: RequestState;
  signals: SessionSignals;
  curationResult: CurationResult;
  contextMsg: string;
  onEditBrief: () => void;
  onOpenCatalog: () => void;
  onOpenOutcome: () => void;
  onLoveIt: (lookId: string) => void;
  onShowMore: () => void;
  onResetExclusions: () => void;
  onOpenFeedback: (lookId: string | null) => void;
}

export function LooksScreen({
  requestState,
  signals,
  curationResult,
  contextMsg,
  onEditBrief,
  onOpenCatalog,
  onOpenOutcome,
  onLoveIt,
  onShowMore,
  onResetExclusions,
  onOpenFeedback,
}: LooksScreenProps) {
  const effectiveBudget = getEffectiveBudget(requestState, signals);
  const skippedNames = curationResult.skippedCategories.map((c) => c.label);
  const allAvoidColors = Array.from(
    new Set([...requestState.avoidColors, ...signals.avoidMoreColors]),
  );
  const hasExclusions =
    signals.excludedShownIds.size > 0 || signals.excludedFeedbackIds.size > 0;

  return (
    <section className="screen">
      <div className="section-head">
        <div>
          <h2 className="section-title">Curated Complete Looks</h2>
          <p className="section-sub">
            Session saved automatically. Record final outcome (bought or not, bill amount &amp; reason) when done.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-gold" onClick={onOpenOutcome}>
            Record Bought / Not Bought
          </button>
          <button type="button" className="btn btn-outline" onClick={onEditBrief}>
            ← Edit Brief
          </button>
        </div>
      </div>

      <div className="brief-bar">
        <div className="brief-pills">
          <span className="brief-pill">🎉 {requestState.occasion}</span>
          <span className="brief-pill">💰 Max Budget: {formatINR(effectiveBudget)}</span>
          {requestState.styleWords.length > 0 && (
            <span className="brief-pill">✨ {requestState.styleWords.join(', ')}</span>
          )}
          {requestState.useColors.length > 0 && (
            <span className="brief-pill">🎨 Use: {requestState.useColors.join(', ')}</span>
          )}
          {allAvoidColors.length > 0 && (
            <span className="brief-pill" style={{ color: 'var(--danger)' }}>
              🚫 Avoid: {allAvoidColors.join(', ')}
            </span>
          )}
          {skippedNames.length > 0 && (
            <span className="brief-pill" style={{ background: 'var(--gold-soft)' }}>
              ⏭ Skipped (Owned): {skippedNames.join(', ')}
            </span>
          )}
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 600 }}>
          {curationResult.looks.length} of 3 complete look(s)
        </div>
      </div>

      {curationResult.looks.length > 0 && (contextMsg || curationResult.partialReason) && (
        <div className="context-banner">
          <span>✓ {curationResult.partialReason || contextMsg}</span>
          <span style={{ fontSize: 12 }}>
            Max ceiling: {formatINR(effectiveBudget)} • Excluded shown items:{' '}
            {signals.excludedShownIds.size}
          </span>
        </div>
      )}

      {curationResult.looks.length === 0 ? (
        <div className="diagnostic-card">
          <h3>No Complete Look Possible</h3>
          <p>{curationResult.failureReason}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {hasExclusions && (
              <button type="button" className="btn btn-primary" onClick={onResetExclusions}>
                Reset Excluded / Shown Items
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={onEditBrief}>
              Adjust Client Brief
            </button>
            <button type="button" className="btn btn-outline" onClick={onOpenCatalog}>
              Check Available Catalog
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="looks-grid">
            {curationResult.looks.map((look) => {
              const diff = effectiveBudget - look.totalPrice;
              return (
                <article
                  key={look.id}
                  className={`look-card ${look.loved ? 'loved' : ''}`}
                >
                  <div className="look-header">
                    <div>
                      <div className="look-kicker">Look {look.lookNumber}</div>
                      <h3 className="look-title">{look.title}</h3>
                      <div className="look-subtitle">{look.subtitle}</div>
                    </div>
                    {look.loved && (
                      <span
                        className="badge"
                        style={{
                          background: 'var(--emerald-soft)',
                          color: 'var(--emerald)',
                        }}
                      >
                        ♥ Saved
                      </span>
                    )}
                  </div>

                  {look.skippedCategories.length > 0 && (
                    <div className="skipped-banner">
                      Skipped (Already Owned): {look.skippedCategories.join(', ')}
                      {requestState.ownedNote ? ` — ${requestState.ownedNote}` : ''}
                    </div>
                  )}

                  <div className="look-items">
                    {look.neededCategories.map((catKey) => {
                      const item = look.items[catKey];
                      if (!item) return null;
                      const catLabel =
                        CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
                      return (
                        <div key={catKey} className="look-item-row">
                          <div className="item-thumb">
                            <img src={getItemVisualSrc(item)} alt={item.name} />
                          </div>
                          <div className="item-meta">
                            <div className="item-cat">
                              <span>{catLabel}</span>
                              <span>{item.color}</span>
                            </div>
                            <div className="item-name" title={item.name}>
                              {item.name}
                            </div>
                            <div className="item-bottom">
                              <span className="item-rack">
                                {item.sku || item.id.slice(0, 6)} • {item.rack}
                              </span>
                              <span className="item-price">{formatINR(item.price)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="look-footer">
                    <div className="look-total-row">
                      <div>
                        <div className="look-total-label">Store Spend Total</div>
                        <span className="budget-tag">{formatINR(diff)} under budget</span>
                      </div>
                      <div className="look-total-amount">{formatINR(look.totalPrice)}</div>
                    </div>

                    <div className="reaction-bar">
                      <button
                        type="button"
                        className={`btn btn-reaction btn-love ${
                          look.loved ? 'btn-emerald-soft' : 'btn-primary'
                        }`}
                        onClick={() => onLoveIt(look.id)}
                      >
                        {look.loved ? '✓ Loved & Saved' : '♥ Love it'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-reaction btn-outline"
                        onClick={onShowMore}
                      >
                        ↻ Show more
                      </button>
                      <button
                        type="button"
                        className="btn btn-reaction btn-danger-soft"
                        onClick={() => onOpenFeedback(look.id)}
                      >
                        ✕ Not what I meant
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="session-reactions">
            <div>
              <strong>Session Actions</strong>
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                &ldquo;Show more&rdquo; strictly excludes items already shown in this session.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={onShowMore}>
                ↻ Show more (exclude shown)
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => onOpenFeedback(null)}
              >
                ✕ Not what I meant
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
