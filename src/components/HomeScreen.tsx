import React from 'react';
import heroBannerImg from '../assets/images/sensel_bridal_marketplace_hero_1798478123121.jpg';
import { CITY_NAME } from '../data/marketplaceData';

interface HomeScreenProps {
  productCount: number;
  shopCount: number;
  catalogLoaded: boolean;
  onFindLook: () => void;
  onOpenCatalog: () => void;
  onOpenShops: () => void;
  onOpenSell: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  productCount,
  shopCount,
  catalogLoaded,
  onFindLook,
  onOpenCatalog,
  onOpenShops,
  onOpenSell,
}) => {
  const hasRealInventory = catalogLoaded && (productCount > 0 || shopCount > 0);
  const countParts = [
    productCount > 0
      ? `${productCount} available ${productCount === 1 ? 'product' : 'products'}`
      : null,
    shopCount > 0 ? `${shopCount} approved ${shopCount === 1 ? 'shop' : 'shops'}` : null,
  ].filter(Boolean);

  return (
    <div>
      <section className="hero-split">
        <div className="hero-copy">
          <div className="hero-kicker">{CITY_NAME} Wedding &amp; Festive Marketplace</div>
          <h1 className="hero-title">Build a coordinated look within your budget.</h1>
          <p className="hero-desc">
            Choose your occasion, colours, and spending limit to pair outfits, jewellery,
            footwear, and bags from curated affiliate links and approved shops.
          </p>
          {hasRealInventory && countParts.length > 0 && (
            <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
              {countParts.join(' · ')}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={onFindLook}>
              Find my look
            </button>
            <button type="button" className="btn btn-outline" onClick={onOpenCatalog}>
              Browse catalog
            </button>
          </div>
        </div>

        <div className="hero-media">
          <img
            src={heroBannerImg}
            alt="Editorial flat-lay of burgundy embroidered silk, ivory tissue dupatta, kundan choker, and silk potli on travertine stone"
            referrerPolicy="no-referrer"
          />
          <div className="hero-media-caption">Editorial styling photograph</div>
        </div>
      </section>

      <section className="home-paths" aria-label="Explore SENSEL">
        <div className="home-path-card">
          <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 600 }}>
            Find my look
          </h2>
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14.5, flex: 1 }}>
            Answer a short 3-step form covering occasion, style, colours, and budget to see matched
            looks.
          </p>
          <button type="button" className="btn btn-primary" onClick={onFindLook}>
            Start planner
          </button>
        </div>

        <div className="home-path-card">
          <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 600 }}>
            Catalog
          </h2>
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14.5, flex: 1 }}>
            Browse individual outfits, jewellery, footwear, and bags curated for Indian wedding and
            festive occasions.
          </p>
          <button type="button" className="btn btn-outline" onClick={onOpenCatalog}>
            Open catalog
          </button>
        </div>

        {shopCount > 0 && (
          <div className="home-path-card">
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 600 }}>
              Shops
            </h2>
            <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14.5, flex: 1 }}>
              Explore local {CITY_NAME} boutiques and online sellers listed on SENSEL.
            </p>
            <button type="button" className="btn btn-outline" onClick={onOpenShops}>
              View shops
            </button>
          </div>
        )}
      </section>

      <section className="enrol-banner" aria-label="Sell on SENSEL">
        <div>
          <div className="hero-kicker" style={{ marginBottom: 2 }}>
            For Local Shops &amp; Online Sellers
          </div>
          <h2 className="enrol-banner-title">Sell on SENSEL: enrol your shop</h2>
          <p className="enrol-banner-desc">
            Sign in with Google, submit your shop details for approval, choose a plan, and publish
            your products.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenSell}>
          Sell on SENSEL: enrol your shop
        </button>
      </section>
    </div>
  );
};
