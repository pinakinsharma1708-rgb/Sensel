import React from 'react';
import { CATEGORIES, CITY_NAME } from '../data/marketplaceData';
import { formatINR } from '../lib/rulesEngine';
import { getSafeProductUrl } from '../lib/validation';
import type { ProductRecord, SellerRecord, SourceFilterKey } from '../types';

interface SellersScreenProps {
  sellers: SellerRecord[];
  products: ProductRecord[];
  isLiveData: boolean;
  onExploreSeller: (area: string, source: SourceFilterKey) => void;
  onSellerLinkClick: (seller: SellerRecord) => void;
}

export function SellersScreen({
  sellers,
  products,
  isLiveData,
  onExploreSeller,
  onSellerLinkClick,
}: SellersScreenProps) {
  return (
    <section>
      <div className="section-head">
        <div>
          <h2 className="section-title">Shops &amp; online sellers</h2>
          <p className="section-sub">
            {isLiveData
              ? `Active local shops (${CITY_NAME}) and online sellers managed by the SENSEL admin.`
              : `Illustrative local shop and online seller profiles used until live catalog data is published.`}
          </p>
        </div>
      </div>

      <div className="sellers-grid">
        {sellers.map((seller) => {
          const sellerItems = products.filter(
            (p) =>
              p.shopId === seller.id ||
              (p.sourceType === seller.sourceType &&
                (p.shopName === seller.name || p.sellerName === seller.name)),
          );
          const minPrice = sellerItems.length
            ? Math.min(...sellerItems.map((p) => p.price))
            : 0;
          const maxPrice = sellerItems.length
            ? Math.max(...sellerItems.map((p) => p.price))
            : 0;
          const catLabels = seller.categories
            .map((k) => CATEGORIES.find((c) => c.key === k)?.label || k)
            .join(', ');
          const safeUrl =
            seller.sourceType === 'online' ? getSafeProductUrl(seller.websiteUrl) : null;

          return (
            <article key={seller.id} className="seller-card">
              <div className="meta-line" style={{ fontSize: 12.5 }}>
                <span style={{ color: 'var(--gold)', fontWeight: 600 }}>
                  {seller.sourceType === 'local_shop' ? 'Local shop' : 'Online seller'}
                </span>
                {seller.sourceType === 'local_shop' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{seller.area}</span>
                    <span aria-hidden="true">·</span>
                    <span>Delivers: {seller.delivers ? 'Yes' : 'No'}</span>
                  </>
                )}
                {seller.isSample && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sample</span>
                  </>
                )}
              </div>
              <h3 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>{seller.name}</h3>
              <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14.5 }}>
                {seller.specialty || 'Wedding and festive catalog seller'}
              </p>
              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingTop: 12,
                  marginTop: 4,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  fontSize: 13.5,
                  color: 'var(--ink-muted)',
                }}
              >
                {catLabels && (
                  <div>
                    Categories: <strong style={{ color: 'var(--ink)' }}>{catLabels}</strong>
                  </div>
                )}
                <div className="tabular-nums">
                  Available items:{' '}
                  <strong style={{ color: 'var(--ink)' }}>{sellerItems.length}</strong>
                  {sellerItems.length > 0 && (
                    <>
                      {' '}
                      <span aria-hidden="true">·</span> Range:{' '}
                      <strong style={{ color: 'var(--ink)' }}>
                        {formatINR(minPrice)} – {formatINR(maxPrice)}
                      </strong>
                    </>
                  )}
                </div>
                {safeUrl && (
                  <div>
                    Website:{' '}
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onSellerLinkClick(seller)}
                      style={{ color: 'var(--brand)', fontWeight: 600 }}
                    >
                      Visit seller link
                    </a>
                  </div>
                )}
              </div>
              <div style={{ paddingTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    onExploreSeller(
                      seller.sourceType === 'local_shop' ? seller.area : 'All Mumbai Areas',
                      seller.sourceType,
                    )
                  }
                >
                  {seller.sourceType === 'local_shop'
                    ? `Match Looks in ${seller.area}`
                    : 'Match Online Looks'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
