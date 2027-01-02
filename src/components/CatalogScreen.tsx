import React, { useMemo, useState } from 'react';
import {
  ALL_AREAS_LABEL,
  CATEGORIES,
  OCCASIONS,
} from '../data/marketplaceData';
import { formatINR, getColorHex, getItemVisualSrc } from '../lib/rulesEngine';
import { getSafeProductUrl } from '../lib/validation';
import type { CategoryKey, ProductRecord, SourceFilterKey } from '../types';

interface CatalogScreenProps {
  products: ProductRecord[];
  availableAreas: string[];
  onStartFromProduct: (product: ProductRecord) => void;
  onRequestLocalItem: (product: ProductRecord) => void;
  onLinkClick: (product: ProductRecord) => void;
  onOpenSell: () => void;
  onFilterSearch: (info: {
    sourceType: SourceFilterKey;
    area: string;
    occasion: string;
    category: 'all' | CategoryKey;
  }) => void;
}

export function CatalogScreen({
  products,
  availableAreas,
  onStartFromProduct,
  onRequestLocalItem,
  onLinkClick,
  onOpenSell,
  onFilterSearch,
}: CatalogScreenProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | CategoryKey>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilterKey>('all');
  const [area, setArea] = useState<string>(ALL_AREAS_LABEL);
  const [occasion, setOccasion] = useState<string>('All Occasions');

  const hasLocalItems = useMemo(
    () => products.some((p) => p.sourceType === 'local_shop'),
    [products],
  );
  const hasAffiliateItems = useMemo(
    () => products.some((p) => Boolean(p.isAffiliate || p.isAffiliateListing)),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return products.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
      if (
        area !== ALL_AREAS_LABEL &&
        item.sourceType === 'local_shop' &&
        item.area !== area
      ) {
        return false;
      }
      if (area !== ALL_AREAS_LABEL && item.sourceType === 'online' && sourceFilter === 'local_shop') {
        return false;
      }
      if (occasion !== 'All Occasions' && !item.occasions.includes(occasion)) return false;
      if (!q) return true;
      return `${item.name} ${item.sku} ${item.color} ${item.shopName} ${item.sellerName} ${item.area} ${item.subtype} ${item.styles.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [area, category, occasion, products, search, sourceFilter]);

  return (
    <section>
      <div className="section-head">
        <div>
          <h1 className="section-title">Catalog</h1>
          <p className="section-sub">
            {products.length > 0
              ? `${products.length} available ${products.length === 1 ? 'listing' : 'listings'} across approved shops and online sellers.`
              : 'Browse individual items published by approved shops and online sellers.'}
          </p>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No products listed yet</h2>
          <p className="empty-state-desc">
            Approved shops and online sellers have not published any available items yet.
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenSell}>
            Sell on SENSEL: enrol your shop
          </button>
        </div>
      ) : (
        <>
          <div className="catalog-toolbar">
            <input
              type="text"
              aria-label="Search catalog"
              className="text-input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="Search by item, colour, style, shop, or seller..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {hasLocalItems && (
              <>
                <select
                  aria-label="Filter by source"
                  className="select-input"
                  style={{ width: 170 }}
                  value={sourceFilter}
                  onChange={(e) => {
                    const next = e.target.value as SourceFilterKey;
                    setSourceFilter(next);
                    onFilterSearch({ sourceType: next, area, occasion, category });
                  }}
                >
                  <option value="all">Local &amp; Online</option>
                  <option value="local_shop">Local Shops</option>
                  <option value="online">Online Sellers</option>
                </select>
                <select
                  aria-label="Filter by neighbourhood area"
                  className="select-input"
                  style={{ width: 195 }}
                  value={area}
                  onChange={(e) => {
                    const next = e.target.value;
                    setArea(next);
                    onFilterSearch({ sourceType: sourceFilter, area: next, occasion, category });
                  }}
                >
                  {availableAreas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </>
            )}
            <select
              aria-label="Filter by occasion"
              className="select-input"
              style={{ width: 185 }}
              value={occasion}
              onChange={(e) => {
                const next = e.target.value;
                setOccasion(next);
                onFilterSearch({ sourceType: sourceFilter, area, occasion: next, category });
              }}
            >
              <option value="All Occasions">All Occasions</option>
              {OCCASIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div className="option-group" style={{ marginBottom: 24 }}>
            <button
              type="button"
              className={`opt-btn ${category === 'all' ? 'selected' : ''}`}
              onClick={() => setCategory('all')}
            >
              All ({products.length})
            </button>
            {CATEGORIES.map((c) => {
              const count = products.filter((p) => p.category === c.key).length;
              return (
                <button
                  key={c.key}
                  type="button"
                  className={`opt-btn ${category === c.key ? 'selected' : ''}`}
                  onClick={() => setCategory(c.key)}
                >
                  {c.label} ({count})
                </button>
              );
            })}
          </div>

          {hasAffiliateItems && (
            <div className="notice-line" style={{ marginBottom: 18, fontSize: 13 }}>
              <span>
                Items marked <strong>Affiliate link</strong> have no price shown here — check price
                on the seller&apos;s site. As an Amazon Associate I earn from qualifying purchases.
              </span>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="empty-state">
              <h2 className="empty-state-title">No matching products</h2>
              <p className="empty-state-desc">
                Try clearing your search or choosing {ALL_AREAS_LABEL}.
              </p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearch('');
                  setCategory('all');
                  setSourceFilter('all');
                  setArea(ALL_AREAS_LABEL);
                  setOccasion('All Occasions');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
        <div className="catalog-grid">
          {filtered.map((item) => {
            const safeUrl =
              item.sourceType === 'online' ? getSafeProductUrl(item.productUrl) : null;
            return (
              <article key={item.id} className="catalog-card">
                <div className="catalog-media">
                  <img
                    src={getItemVisualSrc(item)}
                    alt={`${item.name} illustration`}
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="catalog-body">
                  <div className="meta-line" style={{ fontSize: 12 }}>
                    <span style={{ textTransform: 'capitalize' }}>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.sourceType === 'local_shop' ? 'Local shop' : 'Online'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.sku}</span>
                  </div>
                  <h3
                    style={{
                      margin: '2px 0',
                      fontSize: 17,
                      fontFamily: 'var(--font-sans)',
                      fontWeight: 700,
                    }}
                  >
                    {item.name}
                  </h3>
                  <div className="meta-line" style={{ fontSize: 13 }}>
                    <span
                      className="swatch"
                      style={{ width: 11, height: 11, background: getColorHex(item.color) }}
                    />
                    <span>{item.color}</span>
                    {item.sourceType === 'local_shop' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.area}</span>
                      </>
                    )}
                  </div>
                  {item.sourceType === 'local_shop' ? (
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {item.shopName} · Delivers:{' '}
                      <strong style={{ color: 'var(--ink)' }}>
                        {item.delivers ? 'Yes' : 'No'}
                      </strong>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      Seller: {item.sellerName || item.shopName}
                      {safeUrl ? (
                        <>
                          {' · '}
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel={
                              item.isAffiliate || item.isAffiliateListing
                                ? 'noopener noreferrer sponsored'
                                : 'noopener noreferrer'
                            }
                            onClick={() => onLinkClick(item)}
                            style={{ color: 'var(--brand)', fontWeight: 600 }}
                          >
                            {item.isAffiliate || item.isAffiliateListing
                              ? 'Affiliate link'
                              : 'View product'}
                          </a>
                        </>
                      ) : null}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Occasions: {item.occasions.join(', ')}
                  </div>
                  <div className="catalog-price-row">
                    {item.isAffiliateListing ? (
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        Check price on seller&apos;s site
                      </span>
                    ) : (
                      <strong
                        className="tabular-nums"
                        style={{ fontSize: 18, color: 'var(--brand)' }}
                      >
                        {formatINR(item.price)}
                      </strong>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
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
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                        onClick={() => onStartFromProduct(item)}
                      >
                        {item.sourceType === 'local_shop'
                          ? `Match in ${item.area}`
                          : 'Match Online'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
          )}
        </>
      )}
    </section>
  );
}
