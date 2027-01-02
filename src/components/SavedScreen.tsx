import React from 'react';
import { CATEGORIES } from '../data/marketplaceData';
import { formatINR } from '../lib/rulesEngine';
import type { CuratedLook } from '../types';

interface SavedScreenProps {
  savedLooks: CuratedLook[];
  onRemove: (signature: string) => void;
  onClearAll: () => void;
  onOpenLookDetails: (look: CuratedLook) => void;
  onCopyShareLink: (look: CuratedLook) => void;
  onFindLook: () => void;
}

export const SavedScreen: React.FC<SavedScreenProps> = ({
  savedLooks,
  onRemove,
  onClearAll,
  onOpenLookDetails,
  onCopyShareLink,
  onFindLook,
}) => {
  return (
    <section>
      <div className="section-head">
        <div>
          <h1 className="section-title">Saved</h1>
          <p className="section-sub">
            Looks saved in this browser so you can compare them or revisit shop details later.
          </p>
        </div>
        {savedLooks.length > 0 && (
          <button type="button" className="btn btn-soft" onClick={onClearAll}>
            Clear all
          </button>
        )}
      </div>

      {savedLooks.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No saved looks yet</h2>
          <p className="empty-state-desc">
            Use Find my look to generate matched outfits and accessories, then save the ones you
            want to revisit.
          </p>
          <button type="button" className="btn btn-primary" onClick={onFindLook}>
            Find my look
          </button>
        </div>
      ) : (
        <div className="record-list">
          {savedLooks.map((look) => {
            const metaParts = [
              look.occasion || null,
              look.area || null,
              `${look.sellerCount} ${look.sellerCount === 1 ? 'seller' : 'sellers'}`,
            ].filter(Boolean);

            return (
              <div key={look.signature} className="record-card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 12,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-serif)',
                        fontSize: 23,
                        fontWeight: 400,
                      }}
                    >
                      {look.title}
                    </h2>
                    {metaParts.length > 0 && (
                      <div style={{ color: 'var(--ink-muted)', fontSize: 13.5, marginTop: 4 }}>
                        {metaParts.join(' · ')}
                      </div>
                    )}
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: look.hasAffiliateItems ? 18 : 24,
                      fontWeight: 400,
                      color: 'var(--brand)',
                    }}
                  >
                    {look.hasAffiliateItems
                      ? look.totalPrice > 0
                        ? `${formatINR(look.totalPrice)} (total not confirmed)`
                        : 'Total not confirmed'
                      : formatINR(look.totalPrice)}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 10,
                    borderTop: '1px solid var(--border)',
                    paddingTop: 12,
                  }}
                >
                  {CATEGORIES.map((cat) => {
                    const item = look.items[cat.key];
                    if (!item) return null;
                    return (
                      <div key={cat.key} style={{ fontSize: 13.5 }}>
                        <div style={{ color: 'var(--ink-muted)', fontSize: 12 }}>{cat.label}</div>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div
                          className="tabular-nums"
                          style={{ color: 'var(--ink-muted)', fontSize: 13 }}
                        >
                          {item.isAffiliateListing
                            ? "Check price on seller's site · Affiliate link"
                            : formatINR(item.price)}{' '}
                          · {item.shopName || item.sellerName}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: 38, padding: '7px 14px', fontSize: 13.5 }}
                    onClick={() => onOpenLookDetails(look)}
                  >
                    Look details
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ minHeight: 38, padding: '7px 14px', fontSize: 13.5 }}
                    onClick={() => onCopyShareLink(look)}
                  >
                    Share link
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft"
                    style={{ minHeight: 38, padding: '7px 14px', fontSize: 13.5 }}
                    onClick={() => onRemove(look.signature)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
