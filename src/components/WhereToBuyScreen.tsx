import React, { useMemo } from 'react';
import { CATEGORIES } from '../data/marketplaceData';
import { formatINR, getItemVisualSrc } from '../lib/rulesEngine';
import { buildShareLookUrl, copyTextToClipboard } from '../lib/shareLook';
import { getSafeProductUrl } from '../lib/validation';
import type { CategoryKey, CuratedLook, ProductRecord, ProductSourceType } from '../types';

interface SellerGroup {
  key: string;
  sourceType: ProductSourceType;
  displayName: string;
  area: string;
  delivers: boolean;
  items: { category: CategoryKey; item: ProductRecord }[];
  subtotal: number;
  hasAffiliate: boolean;
  hasUnpricedAffiliate: boolean;
}

interface WhereToBuyScreenProps {
  look: CuratedLook | null;
  occasion: string;
  area: string;
  missingSharedIds: string[];
  onBackToLooks: () => void;
  onOpenCatalog: () => void;
  onSaveLook: (look: CuratedLook) => void;
  onRequestLocalItem: (product: ProductRecord) => void;
  onLinkClick: (product: ProductRecord) => void;
  isSaved: boolean;
  onNotify: (msg: string) => void;
}

export function WhereToBuyScreen({
  look,
  occasion,
  area,
  missingSharedIds,
  onBackToLooks,
  onOpenCatalog,
  onSaveLook,
  onRequestLocalItem,
  onLinkClick,
  isSaved,
  onNotify,
}: WhereToBuyScreenProps) {
  const groups = useMemo<SellerGroup[]>(() => {
    if (!look) return [];
    const map = new Map<string, SellerGroup>();

    for (const catKey of look.neededCategories) {
      const item = look.items[catKey];
      if (!item) continue;
      const displayName =
        item.sourceType === 'online'
          ? item.sellerName || item.shopName
          : item.shopName;
      const key = `${item.sourceType}:${item.shopId || displayName.toLowerCase()}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          sourceType: item.sourceType,
          displayName,
          area: item.area,
          delivers: item.delivers,
          items: [],
          subtotal: 0,
          hasAffiliate: false,
          hasUnpricedAffiliate: false,
        };
        map.set(key, group);
      }
      group.items.push({ category: catKey, item });
      if (!item.isAffiliateListing) {
        group.subtotal += item.price;
      } else {
        group.hasUnpricedAffiliate = true;
      }
      if (item.sourceType === 'online' && (item.isAffiliate || item.isAffiliateListing)) {
        group.hasAffiliate = true;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.sourceType !== b.sourceType) {
        return a.sourceType === 'local_shop' ? -1 : 1;
      }
      return b.subtotal - a.subtotal;
    });
  }, [look]);

  const shareUrl = useMemo(() => {
    if (!look) return '';
    return buildShareLookUrl(look, look.occasion || occasion, look.area || area);
  }, [area, look, occasion]);

  const hasOnlineItems = groups.some((g) => g.sourceType === 'online');
  const hasAnyAffiliate = groups.some((g) => g.hasAffiliate);
  const hasUnpricedAffiliate = groups.some((g) => g.hasUnpricedAffiliate);

  const handleCopyShare = async () => {
    if (!shareUrl) return;
    const ok = await copyTextToClipboard(shareUrl);
    onNotify(ok ? 'Shareable look link copied' : 'Select and copy the link shown below');
  };

  if (!look) {
    return (
      <section>
        <div className="diagnostic-box">
          <h3>Shared look unavailable</h3>
          <p>
            None of the products from this shared link are currently available in the catalog.
            {missingSharedIds.length > 0 && ` (${missingSharedIds.length} item(s) not found.)`}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onBackToLooks}>
              Build a Fresh Look
            </button>
            <button type="button" className="btn btn-outline" onClick={onOpenCatalog}>
              Browse Catalog
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="section-head">
        <div>
          <div className="hero-kicker" style={{ marginBottom: 4 }}>
            Look details · {look.title}
          </div>
          <h1 className="section-title">Shop this look by seller</h1>
          <p className="section-sub">
            {look.occasion || occasion}
            {(look.area || area) && (
              <>
                {' '}
                · {look.area || area}
              </>
            )}{' '}
            · {groups.length} {groups.length === 1 ? 'seller' : 'sellers'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={onBackToLooks}>
            Back to Results
          </button>
          <button
            type="button"
            className={`btn ${isSaved ? 'btn-emerald-soft' : 'btn-outline'}`}
            onClick={() => onSaveLook(look)}
          >
            {isSaved ? 'Saved' : 'Save Look'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleCopyShare()}>
            Copy Share Link
          </button>
        </div>
      </div>

      <div className="notice-line" style={{ marginBottom: 18 }}>
        <div>
          <strong>Important notice:</strong> Prices can change and availability may vary with each
          seller.{' '}
          {hasOnlineItems
            ? 'Online items are paid for directly on the seller’s website — SENSEL does not process payments or handle orders.'
            : 'Contact or visit each local shop to confirm final pricing and availability.'}
          {hasAnyAffiliate && (
            <>
              {' '}
              Links marked <strong>Affiliate link</strong> may earn a commission at no extra cost to
              you. As an Amazon Associate I earn from qualifying purchases.
            </>
          )}
        </div>
      </div>

      {missingSharedIds.length > 0 && (
        <div
          className="diagnostic-box"
          style={{ padding: 14, marginBottom: 18, fontSize: 13.5 }}
        >
          <p style={{ margin: 0 }}>
            Note: {missingSharedIds.length} item(s) from the original shared link are no longer
            available and were omitted from this total.
          </p>
        </div>
      )}

      <div
        className="panel"
        style={{
          marginBottom: 24,
          padding: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginBottom: 4 }}>
            Shareable link for this look
          </div>
          <input
            type="text"
            readOnly
            aria-label="Shareable link for this look"
            className="text-input"
            style={{ fontSize: 13, minHeight: 38, padding: '6px 10px' }}
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            {hasUnpricedAffiliate
              ? 'Total is not confirmed (includes affiliate items)'
              : 'Estimated Look Total (prices can change)'}
          </div>
          <div
            className="tabular-nums"
            style={{
              fontSize: hasUnpricedAffiliate ? 20 : 28,
              fontWeight: 700,
              color: 'var(--brand)',
              lineHeight: 1.15,
            }}
          >
            {hasUnpricedAffiliate
              ? look.totalPrice > 0
                ? `${formatINR(look.totalPrice)} + affiliate items`
                : "Check prices on seller's site"
              : formatINR(look.totalPrice)}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {groups.map((group) => (
          <article key={group.key} className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            <div
              style={{
                padding: '18px 22px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div className="meta-line" style={{ fontSize: 12.5, marginBottom: 3 }}>
                  <span style={{ color: 'var(--gold)', fontWeight: 600 }}>
                    {group.sourceType === 'local_shop' ? 'Local shop' : 'Online seller'}
                  </span>
                  {group.sourceType === 'local_shop' ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{group.area}</span>
                      <span aria-hidden="true">·</span>
                      <span>Delivers: {group.delivers ? 'Yes' : 'No'}</span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Paid on seller&apos;s site</span>
                    </>
                  )}
                  {group.hasAffiliate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: 'var(--brand)', fontWeight: 600 }}>
                        Contains affiliate link
                      </span>
                    </>
                  )}
                </div>
                <h3 style={{ margin: 0, fontSize: 25, fontWeight: 600 }}>
                  {group.displayName}
                </h3>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  {group.items.length} {group.items.length === 1 ? 'item' : 'items'} · Seller
                  subtotal
                </div>
                <div className="tabular-nums" style={{ fontSize: group.hasUnpricedAffiliate ? 15 : 20, fontWeight: 700 }}>
                  {group.hasUnpricedAffiliate
                    ? group.subtotal > 0
                      ? `${formatINR(group.subtotal)} + unpriced`
                      : "Check price on seller's site"
                    : formatINR(group.subtotal)}
                </div>
              </div>
            </div>

            <div style={{ padding: '4px 22px' }}>
              {group.items.map(({ category, item }) => {
                const catLabel =
                  CATEGORIES.find((c) => c.key === category)?.label || category;
                const safeUrl =
                  item.sourceType === 'online'
                    ? getSafeProductUrl(item.productUrl)
                    : null;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 16,
                      alignItems: 'center',
                      padding: '16px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div className="item-thumb" style={{ width: 68, height: 68 }}>
                      <img
                        src={getItemVisualSrc(item)}
                        alt={`${item.name} illustration`}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div className="meta-line" style={{ fontSize: 12 }}>
                        <span>{catLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.color}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sku}</span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 15.5, margin: '3px 0' }}>
                        {item.name}
                      </div>
                      {item.sourceType === 'online' ? (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Paid directly on seller&apos;s website
                          {item.isAffiliate && (
                            <>
                              {' · '}
                              <strong style={{ color: 'var(--brand)' }}>
                                Affiliate link
                              </strong>
                            </>
                          )}
                          {!safeUrl && ' · No external link provided'}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Local shop in {item.area} · Delivers: {item.delivers ? 'Yes' : 'No'}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      {item.isAffiliateListing ? (
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-muted)' }}>
                          Check price on seller&apos;s site
                        </span>
                      ) : (
                        <strong className="tabular-nums" style={{ fontSize: 17, color: 'var(--brand)' }}>
                          {formatINR(item.price)}
                        </strong>
                      )}
                      {item.sourceType === 'local_shop' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                          onClick={() => onRequestLocalItem(item)}
                        >
                          Request this item
                        </button>
                      )}
                      {item.sourceType === 'online' && safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel={
                            item.isAffiliate || item.isAffiliateListing
                              ? 'noopener noreferrer sponsored'
                              : 'noopener noreferrer'
                          }
                          onClick={() => onLinkClick(item)}
                          className="btn btn-primary"
                          style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                        >
                          {item.isAffiliate || item.isAffiliateListing
                            ? 'Affiliate link'
                            : 'Open Seller Link'}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>

      {(look.ownedCategories.length > 0 || look.skippedCategories.length > 0) && (
        <div className="panel" style={{ marginTop: 20, padding: 16, fontSize: 13.5, color: 'var(--ink-muted)' }}>
          {look.ownedCategories.length > 0 && (
            <div>Already owned (not included above): {look.ownedCategories.join(', ')}</div>
          )}
          {look.skippedCategories.length > 0 && (
            <div>Skipped (not needed): {look.skippedCategories.join(', ')}</div>
          )}
        </div>
      )}
    </section>
  );
}
