import React from 'react';
import { ALL_AREAS_LABEL, CATEGORIES } from '../data/marketplaceData';
import { formatINR, getEffectiveBudget, getItemVisualSrc } from '../lib/rulesEngine';
import { getSafeProductUrl } from '../lib/validation';
import type { CurationResult, MatchSignals, ShopperRequest } from '../types';

interface LooksScreenProps {
  request: ShopperRequest;
  signals: MatchSignals;
  curationResult: CurationResult;
  contextMsg: string;
  totalCatalogCount: number;
  onEditPreferences: () => void;
  onUseAllAreas: () => void;
  onOpenCatalog: () => void;
  onSaveLook: (lookId: string) => void;
  onOpenWhereToBuy: (look: import('../types').CuratedLook) => void;
  onCopyShareLink: (look: import('../types').CuratedLook) => void;
  onRequestLocalItem: (product: import('../types').ProductRecord) => void;
  onLinkClick: (product: import('../types').ProductRecord) => void;
  onShowMore: () => void;
  onResetExclusions: () => void;
  onOpenRefine: (lookId: string | null) => void;
}

export function LooksScreen({
  request,
  signals,
  curationResult,
  contextMsg,
  totalCatalogCount,
  onEditPreferences,
  onUseAllAreas,
  onOpenCatalog,
  onSaveLook,
  onOpenWhereToBuy,
  onCopyShareLink,
  onRequestLocalItem,
  onLinkClick,
  onShowMore,
  onResetExclusions,
  onOpenRefine,
}: LooksScreenProps) {
  const effectiveBudget = getEffectiveBudget(request, signals);
  const ownedNames = curationResult.ownedCategories.map((c) => c.label);
  const skippedNames = curationResult.skippedCategories.map((c) => c.label);
  const allAvoidColors = Array.from(
    new Set([...request.avoidColors, ...signals.avoidMoreColors]),
  );
  const hasExclusions =
    signals.excludedShownIds.size > 0 || signals.excludedFeedbackIds.size > 0;
  const sourceLabel =
    request.sourceFilter === 'local_shop'
      ? 'Local shops only'
      : request.sourceFilter === 'online'
        ? 'Online only'
        : 'Local & Online';

  return (
    <section>
      <div className="section-head">
        <div>
          <h1 className="section-title">Results</h1>
          <p className="section-sub">
            Coordinated looks matched to your preferences using fixed rules.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={onEditPreferences}>
            Edit Preferences
          </button>
        </div>
      </div>

      <div className="brief-strip">
        <div className="meta-line">
          <span>
            Occasion: <strong>{request.occasion}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Source: <strong>{sourceLabel}</strong>
          </span>
          {request.sourceFilter !== 'online' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Area: <strong>{request.area}</strong>
              </span>
            </>
          )}
          {request.deliversOnly && request.sourceFilter !== 'online' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Delivery: <strong>Required</strong>
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Budget ceiling: <strong>{formatINR(effectiveBudget)}</strong>
          </span>
          {request.styleWords.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Style: <strong>{request.styleWords.join(', ')}</strong>
              </span>
            </>
          )}
          {request.useColors.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Use: <strong>{request.useColors.join(', ')}</strong>
              </span>
            </>
          )}
          {allAvoidColors.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ color: 'var(--danger)' }}>
                Avoid: <strong>{allAvoidColors.join(', ')}</strong>
              </span>
            </>
          )}
          {ownedNames.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Already owned: <strong>{ownedNames.join(', ')}</strong>
              </span>
            </>
          )}
          {skippedNames.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Skipped: <strong>{skippedNames.join(', ')}</strong>
              </span>
            </>
          )}
        </div>
        <div style={{ fontSize: 13.5, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
          {curationResult.looks.length} of 3 look(s) shown
        </div>
      </div>

      {curationResult.looks.length > 0 && (contextMsg || curationResult.partialReason) && (
        <div className="notice-line">
          <span>{curationResult.partialReason || contextMsg}</span>
          <span className="tabular-nums" style={{ fontSize: 12.5 }}>
            {signals.excludedShownIds.size > 0
              ? `${signals.excludedShownIds.size} previously shown item(s) excluded`
              : `${curationResult.totalValidFound} valid combination(s) under budget`}
          </span>
        </div>
      )}

      {totalCatalogCount === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No products are live yet</h2>
          <p className="empty-state-desc">
            Once affiliate picks or approved shop products are published, your matched looks will
            appear here.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={onOpenCatalog}>
              Open catalog
            </button>
            <button type="button" className="btn btn-outline" onClick={onEditPreferences}>
              Edit preferences
            </button>
          </div>
        </div>
      ) : curationResult.looks.length === 0 ? (
        <div className="diagnostic-box">
          <h3>No complete look fits these rules</h3>
          <p>{curationResult.failureReason}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {hasExclusions && (
              <button type="button" className="btn btn-primary" onClick={onResetExclusions}>
                Reset Excluded Items
              </button>
            )}
            {request.area !== ALL_AREAS_LABEL && request.sourceFilter !== 'online' && (
              <button type="button" className="btn btn-outline" onClick={onUseAllAreas}>
                Search {ALL_AREAS_LABEL}
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={onEditPreferences}>
              Adjust Preferences
            </button>
            <button type="button" className="btn btn-outline" onClick={onOpenCatalog}>
              Browse Catalog
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="looks-grid">
            {curationResult.looks.map((look) => {
              const underBudget = effectiveBudget - look.totalPrice;
              return (
                <article
                  key={look.id}
                  className={`look-card ${look.saved ? 'saved' : ''}`}
                >
                  <div className="look-header">
                    <div className="look-kicker">
                      <span>Look {look.lookNumber}</span>
                      {look.saved && (
                        <span style={{ color: 'var(--emerald)' }}>Saved</span>
                      )}
                    </div>
                    <h3 className="look-title">{look.title}</h3>
                    <div className="look-subtitle">
                      {look.subtitle} · {look.sellerCount}{' '}
                      {look.sellerCount === 1 ? 'seller' : 'sellers'}
                    </div>
                  </div>

                  {(look.ownedCategories.length > 0 || look.skippedCategories.length > 0) && (
                    <div className="look-note">
                      {look.ownedCategories.length > 0 && (
                        <div>
                          Already owned (excluded): {look.ownedCategories.join(', ')}
                          {request.ownedNote ? ` — ${request.ownedNote}` : ''}
                        </div>
                      )}
                      {look.skippedCategories.length > 0 && (
                        <div>Skipped (not needed): {look.skippedCategories.join(', ')}</div>
                      )}
                    </div>
                  )}

                  <div className="look-items">
                    {look.neededCategories.map((catKey) => {
                      const item = look.items[catKey];
                      if (!item) return null;
                      const catLabel =
                        CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
                      const safeUrl =
                        item.sourceType === 'online'
                          ? getSafeProductUrl(item.productUrl)
                          : null;
                      return (
                        <div key={catKey} className="look-item-row">
                          <div className="item-thumb">
                            <img
                              src={getItemVisualSrc(item)}
                              alt={`${item.name} illustration`}
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div className="item-meta">
                            <div className="item-kicker">
                              <span>
                                {catLabel} · {item.color}
                              </span>
                              {item.isAffiliateListing ? (
                                <span
                                  style={{
                                    fontSize: 12,
                                    color: 'var(--ink-muted)',
                                    fontWeight: 500,
                                  }}
                                >
                                  Check price on seller&apos;s site
                                </span>
                              ) : (
                                <span className="item-price">{formatINR(item.price)}</span>
                              )}
                            </div>
                            <div className="item-name">{item.name}</div>
                            {item.sourceType === 'local_shop' ? (
                              <div className="item-seller">
                                Local shop · {item.shopName} · {item.area} · Delivers:{' '}
                                <strong>{item.delivers ? 'Yes' : 'No'}</strong>
                                {' · '}
                                <button
                                  type="button"
                                  onClick={() => onRequestLocalItem(item)}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    padding: 0,
                                    color: 'var(--brand)',
                                    fontWeight: 600,
                                    fontSize: 'inherit',
                                    textDecoration: 'underline',
                                    cursor: 'pointer',
                                  }}
                                >
                                  Request this item
                                </button>
                              </div>
                            ) : (
                              <div className="item-seller">
                                Online · {item.sellerName || item.shopName}
                                {safeUrl ? (
                                  <>
                                    {' · '}
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel={
                                        item.isAffiliate
                                          ? 'noopener noreferrer sponsored'
                                          : 'noopener noreferrer'
                                      }
                                      onClick={() => onLinkClick(item)}
                                      style={{
                                        color: 'var(--brand)',
                                        fontWeight: 600,
                                        textDecoration: 'underline',
                                      }}
                                    >
                                      {item.isAffiliate || item.isAffiliateListing
                                        ? 'Affiliate link'
                                        : 'Product link'}
                                    </a>
                                  </>
                                ) : null}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="look-footer">
                    <div className="look-total-row">
                      {look.hasAffiliateItems ? (
                        <>
                          <div>
                            <div className="look-total-label">Total not confirmed</div>
                            <div className="look-total-under">
                              {(look.pricedItemCount || 0) > 0
                                ? `Priced shop items: ${formatINR(look.totalPrice)} (excludes affiliate items)`
                                : 'Includes affiliate items — check prices on each seller’s site'}
                            </div>
                          </div>
                          <div className="look-total-amount" style={{ fontSize: 17 }}>
                            Not confirmed
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <div className="look-total-label">Estimated Total</div>
                            <div className="look-total-under tabular-nums">
                              {formatINR(underBudget)} under budget
                            </div>
                          </div>
                          <div className="look-total-amount">{formatINR(look.totalPrice)}</div>
                        </>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--ink-muted)',
                        marginBottom: 10,
                      }}
                    >
                      {look.hasAffiliateItems
                        ? "Total is not confirmed because this look includes affiliate items — check prices on each seller's site. As an Amazon Associate I earn from qualifying purchases."
                        : "Prices can change. Online items are paid on the seller's site."}
                    </div>

                    <div className="look-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-full"
                        onClick={() => onOpenWhereToBuy(look)}
                      >
                        Look details
                      </button>
                      <button
                        type="button"
                        className={`btn ${
                          look.saved ? 'btn-emerald-soft' : 'btn-outline'
                        }`}
                        onClick={() => onSaveLook(look.id)}
                      >
                        {look.saved ? 'Saved' : 'Save Look'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => onCopyShareLink(look)}
                      >
                        Share Link
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft"
                        onClick={onShowMore}
                      >
                        Show More
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-soft"
                        onClick={() => onOpenRefine(look.id)}
                      >
                        Not What I Want
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="session-bar">
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>Want a different set?</div>
              <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                “Show more” strictly excludes every item already displayed above.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {hasExclusions && (
                <button type="button" className="btn btn-soft" onClick={onResetExclusions}>
                  Reset Excluded Items
                </button>
              )}
              <button type="button" className="btn btn-outline" onClick={onShowMore}>
                Show More Options
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => onOpenRefine(null)}
              >
                Refine Criteria
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
