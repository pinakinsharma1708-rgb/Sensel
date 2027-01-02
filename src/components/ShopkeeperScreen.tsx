import type { User } from 'firebase/auth';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ALL_AREAS_LABEL,
  AREAS,
  CATEGORIES,
  COLOR_PALETTE,
  OCCASIONS,
  STYLE_WORDS,
} from '../data/marketplaceData';
import {
  PRODUCT_CONFIRM_DAYS,
  confirmAllProductsAvailableShopkeeper,
  confirmProductAvailableShopkeeper,
  fetchMyShopOrders,
  fetchMyShopPayments,
  fetchMyShopProducts,
  fetchMyShops,
  getProductConfirmationInfo,
  getTimeMs,
  markProductSoldOutShopkeeper,
  saveShopkeeperProduct,
  signInWithGoogle,
  signOutUser,
  submitShopApplication,
} from '../lib/firebase';
import {
  cancelTestSubscription,
  createTestSubscription,
  endTrialAndPayNow,
  fetchShopBillingStatus,
  formatBillingDate,
  getBillingStatusMeta,
  openRazorpaySubscriptionCheckout,
  type ShopBillingStatus,
} from '../lib/billing';
import { formatINR } from '../lib/rulesEngine';
import {
  validateProductDraft,
  validateShopDraft,
  type ProductDraftInput,
  type ShopDraftInput,
} from '../lib/validation';
import type {
  CategoryKey,
  ItemRequestRecord,
  PaymentRecord,
  ProductRecord,
  SellerRecord,
  ShopkeeperTab,
} from '../types';
import { getStatusColor, getStatusLabel } from './RequestItemModal';
import { ShopkeeperBulkUpload } from './ShopkeeperBulkUpload';

interface ShopkeeperScreenProps {
  user: User | null;
  authReady: boolean;
  activeTab?: ShopkeeperTab;
  onTabChange?: (tab: ShopkeeperTab) => void;
  onShopsLoaded?: (info: { hasAny: boolean; hasApproved: boolean }) => void;
  onNotify: (msg: string) => void;
}

const NEIGHBOURHOOD_AREAS = AREAS.filter((a) => a !== ALL_AREAS_LABEL);

function emptyProductDraft(shop: SellerRecord): ProductDraftInput {
  return {
    sku: '',
    sourceType: shop.sourceType,
    shopId: shop.id,
    ownerUid: shop.ownerUid || '',
    shopName: shop.name,
    area: shop.sourceType === 'local_shop' ? shop.area : 'Online',
    delivers: shop.sourceType === 'local_shop' ? shop.delivers : true,
    sellerName: shop.sourceType === 'online' ? shop.name : '',
    productUrl: '',
    isAffiliate: false,
    category: 'outfit',
    subtype: '',
    name: '',
    price: 0,
    color: COLOR_PALETTE[0].name,
    occasions: ['Wedding / Pheras'],
    styles: ['Regal Heritage'],
    available: true,
    approved: false,
    isSample: false,
  };
}

function emptyShopAppDraft(): ShopDraftInput {
  return {
    sourceType: 'local_shop',
    name: '',
    area: NEIGHBOURHOOD_AREAS[0] || 'Bandra West',
    city: 'Mumbai',
    delivers: true,
    websiteUrl: '',
    specialty: '',
    categories: ['outfit'],
    approved: false,
    active: false,
    isSample: false,
  };
}

function formatDate(ts: unknown): string {
  const ms = getTimeMs(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ShopkeeperScreen({
  user,
  authReady,
  activeTab,
  onTabChange,
  onShopsLoaded,
  onNotify,
}: ShopkeeperScreenProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shops, setShops] = useState<SellerRecord[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [internalTab, setInternalTab] = useState<ShopkeeperTab>('overview');
  const [productSubTab, setProductSubTab] = useState<'list' | 'form' | 'bulk'>('list');
  const [busyProductId, setBusyProductId] = useState<string>('');
  const [confirmingAll, setConfirmingAll] = useState(false);
  const tab = activeTab ?? internalTab;
  const setTab = (next: ShopkeeperTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<ItemRequestRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [billing, setBilling] = useState<ShopBillingStatus | null>(null);
  const [billingError, setBillingError] = useState('');
  const [billingBusy, setBillingBusy] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [trialConsent, setTrialConsent] = useState(false);
  const [immediateConsent, setImmediateConsent] = useState(false);
  const [endTrialConsent, setEndTrialConsent] = useState(false);
  const [autoRoutedToBilling, setAutoRoutedToBilling] = useState(false);
  const [waitingWebhookMsg, setWaitingWebhookMsg] = useState('');

  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [productDraft, setProductDraft] = useState<ProductDraftInput | null>(null);
  const [shopAppDraft, setShopAppDraft] = useState<ShopDraftInput>(emptyShopAppDraft);

  const activeShop = shops.find((s) => s.id === selectedShopId) || shops[0] || null;
  const isApproved = Boolean(activeShop && activeShop.approved);

  const loadShopkeeperData = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const myShops = await fetchMyShops();
      setShops(myShops);
      onShopsLoaded?.({
        hasAny: myShops.length > 0,
        hasApproved: myShops.some((s) => Boolean(s.approved)),
      });
      const target =
        myShops.find((s) => s.id === selectedShopId) || myShops[0] || null;
      if (target) {
        setSelectedShopId(target.id);
        if (target.approved) {
          const [myProds, myOrders, myPayments, billingRes] = await Promise.all([
            fetchMyShopProducts(),
            fetchMyShopOrders(target.id),
            fetchMyShopPayments(target.id),
            fetchShopBillingStatus(user, target.id).then(
              (data) => ({ ok: true as const, data }),
              (err: unknown) => ({
                ok: false as const,
                error: err instanceof Error ? err.message : 'Unable to load billing status.',
              }),
            ),
          ]);
          setProducts(myProds);
          setOrders(myOrders);
          setPayments(myPayments);
          if (billingRes.ok) {
            setBilling(billingRes.data);
            setBillingError('');
            if (!billingRes.data.live && !autoRoutedToBilling) {
              setAutoRoutedToBilling(true);
              if (!activeTab) {
                setInternalTab('billing');
              }
            }
          } else {
            setBilling(null);
            setBillingError(billingRes.error);
          }
          setProductDraft((prev) => prev || emptyProductDraft(target));
        } else {
          setProducts([]);
          setOrders([]);
          setPayments([]);
          setBilling(null);
          setBillingError('');
        }
      }
    } catch (err) {
      let readable = err instanceof Error ? err.message : 'Could not load shopkeeper data.';
      try {
        const parsed = JSON.parse(readable) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error && parsed.path) {
          readable = `Denied ${parsed.operationType || 'read'} on "${parsed.path}": ${parsed.error}`;
        }
      } catch {
        // leave plain message
      }
      setErrorMsg(readable);
    } finally {
      setLoading(false);
    }
  }, [activeTab, autoRoutedToBilling, onShopsLoaded, selectedShopId, user]);

  useEffect(() => {
    if (authReady && user) {
      void loadShopkeeperData();
    }
  }, [authReady, loadShopkeeperData, user]);

  if (!authReady) {
    return (
      <section className="panel" style={{ maxWidth: 540, margin: '32px auto' }}>
        <p style={{ color: 'var(--ink-muted)', margin: 0 }}>Checking sign-in…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="panel" style={{ maxWidth: 540, margin: '32px auto' }}>
        <div className="hero-kicker" style={{ marginBottom: 6 }}>
          Shopkeeper Portal
        </div>
        <h2 className="section-title" style={{ marginBottom: 8 }}>
          Manage your shop &amp; orders
        </h2>
        <p style={{ color: 'var(--ink-muted)', marginTop: 0, marginBottom: 18 }}>
          Sign in with your verified Google account. Approved shopkeepers can add and edit only
          their own products and view only their own orders and payments. New shops stay pending
          until approved by the admin.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            void signInWithGoogle().catch((err) =>
              setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.'),
            );
          }}
        >
          Sign in with Google
        </button>
        {errorMsg && (
          <p style={{ color: 'var(--danger)', fontSize: 13.5, marginTop: 12 }}>{errorMsg}</p>
        )}
      </section>
    );
  }

  const handleApplyShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const check = validateShopDraft({
      ...shopAppDraft,
      approved: false,
      active: false,
      isSample: false,
    });
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setSaving(true);
    try {
      await submitShopApplication(check.data);
      onNotify('Shop application submitted — waiting for admin approval');
      setShopAppDraft(emptyShopAppDraft());
      await loadShopkeeperData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit shop application.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop || !productDraft) return;
    setErrorMsg('');
    const check = validateProductDraft({
      ...productDraft,
      shopId: activeShop.id,
      ownerUid: user.uid,
      shopName: activeShop.name,
      approved: editingProduct ? Boolean(editingProduct.approved) : false,
      isSample: false,
    });
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setSaving(true);
    try {
      await saveShopkeeperProduct(editingProduct, activeShop, check.data);
      onNotify(
        editingProduct
          ? 'Product updated'
          : 'Product added — pending admin approval before shoppers see it',
      );
      setEditingProduct(null);
      setProductDraft(emptyProductDraft(activeShop));
      await loadShopkeeperData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const toggleProductList = (field: 'occasions' | 'styles', value: string) => {
    setProductDraft((prev) => {
      if (!prev) return prev;
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((x) => x !== value)
          : [...prev[field], value],
      };
    });
  };

  if (!loading && !activeShop) {
    return (
      <section style={{ maxWidth: 620, margin: '24px auto' }}>
        <div className="section-head" style={{ marginBottom: 16 }}>
          <div>
            <div className="hero-kicker" style={{ marginBottom: 4 }}>
              Shopkeeper Portal
            </div>
            <h2 className="section-title">Apply as a shopkeeper</h2>
            <p className="section-sub">
              Signed in as <strong>{user.email}</strong> (UID:{' '}
              <code style={{ fontSize: 12 }}>{user.uid}</code>)
            </p>
          </div>
          <button type="button" className="btn btn-soft" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>

        <form className="panel" onSubmit={handleApplyShop} style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-muted)' }}>
            New shop submissions start as <strong>pending approval</strong>. You cannot add
            products or see orders until the admin approves your shop.
          </p>

          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${shopAppDraft.sourceType === 'local_shop' ? 'active-need' : ''}`}
              onClick={() =>
                setShopAppDraft((s) => ({ ...s, sourceType: 'local_shop', websiteUrl: '' }))
              }
            >
              Local Shop
            </button>
            <button
              type="button"
              className={`seg-btn ${shopAppDraft.sourceType === 'online' ? 'active-need' : ''}`}
              onClick={() =>
                setShopAppDraft((s) => ({ ...s, sourceType: 'online', area: 'Online', delivers: true }))
              }
            >
              Online Seller
            </button>
          </div>

          <div>
            <label className="field-hint">Shop / Seller name *</label>
            <input
              className="text-input"
              required
              value={shopAppDraft.name}
              onChange={(e) => setShopAppDraft((s) => ({ ...s, name: e.target.value }))}
              placeholder="Your shop name"
            />
          </div>

          {shopAppDraft.sourceType === 'local_shop' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-hint">Area *</label>
                <input
                  className="text-input"
                  required
                  list="sk-area-list"
                  value={shopAppDraft.area}
                  onChange={(e) => setShopAppDraft((s) => ({ ...s, area: e.target.value }))}
                />
                <datalist id="sk-area-list">
                  {NEIGHBOURHOOD_AREAS.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="field-hint">City</label>
                <input
                  className="text-input"
                  value={shopAppDraft.city}
                  onChange={(e) => setShopAppDraft((s) => ({ ...s, city: e.target.value }))}
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="field-hint">Website URL (https://)</label>
              <input
                className="text-input"
                type="url"
                value={shopAppDraft.websiteUrl}
                onChange={(e) => setShopAppDraft((s) => ({ ...s, websiteUrl: e.target.value }))}
                placeholder="https://example.com"
              />
            </div>
          )}

          {shopAppDraft.sourceType === 'local_shop' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={shopAppDraft.delivers}
                onChange={(e) => setShopAppDraft((s) => ({ ...s, delivers: e.target.checked }))}
              />
              Shop delivers (Yes)
            </label>
          )}

          <div>
            <label className="field-hint">Specialty</label>
            <input
              className="text-input"
              value={shopAppDraft.specialty}
              onChange={(e) => setShopAppDraft((s) => ({ ...s, specialty: e.target.value }))}
              placeholder="Bridal lehengas, jewellery, footwear…"
            />
          </div>

          {errorMsg && <p style={{ color: 'var(--danger)', fontSize: 13.5, margin: 0 }}>{errorMsg}</p>}

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit Shop for Approval'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section>
      <div className="section-head">
        <div>
          <div className="hero-kicker" style={{ marginBottom: 4 }}>
            Shopkeeper Portal
          </div>
          <h2 className="section-title">
            {activeShop ? activeShop.name : 'Your shop'}
          </h2>
          <p className="section-sub">
            Signed in as <strong>{user.email}</strong>
            {activeShop && (
              <>
                {' · '}Status:{' '}
                <strong style={{ color: isApproved ? 'var(--emerald)' : 'var(--gold)' }}>
                  {isApproved ? 'Approved' : 'Pending admin approval'}
                </strong>
              </>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={loading}
            onClick={() => void loadShopkeeperData()}
          >
            Refresh
          </button>
          <button type="button" className="btn btn-soft" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="diagnostic-box" style={{ padding: 14, marginBottom: 16 }}>
          <p style={{ margin: 0 }}>{errorMsg}</p>
        </div>
      )}

      {!isApproved ? (
        <div className="panel" style={{ maxWidth: 620 }}>
          <h3 style={{ marginTop: 0, fontSize: 22 }}>Waiting for admin approval</h3>
          <p style={{ color: 'var(--ink-muted)', marginBottom: 8 }}>
            Your shop <strong>{activeShop?.name}</strong> has been submitted and is currently
            hidden from shoppers. Only the admin can approve shops. Once approved, you can add and
            edit your own products and view your own orders and payments here.
          </p>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            Account UID for admin reference: <code>{user.uid}</code>
          </div>
        </div>
      ) : (
        <>
          <div className="subtabs" role="tablist" aria-label="Shopkeeper sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'overview'}
              className={`subtab-btn ${tab === 'overview' ? 'active' : ''}`}
              onClick={() => setTab('overview')}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'products'}
              className={`subtab-btn ${tab === 'products' ? 'active' : ''}`}
              onClick={() => setTab('products')}
            >
              {products.length > 0 ? `My Products (${products.length})` : 'My Products'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'orders'}
              className={`subtab-btn ${tab === 'orders' ? 'active' : ''}`}
              onClick={() => setTab('orders')}
            >
              {orders.length > 0 ? `Orders (${orders.length})` : 'Orders'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'billing'}
              className={`subtab-btn ${tab === 'billing' ? 'active' : ''}`}
              onClick={() => setTab('billing')}
            >
              Billing
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'shop'}
              className={`subtab-btn ${tab === 'shop' ? 'active' : ''}`}
              onClick={() => setTab('shop')}
            >
              Shop details
            </button>
          </div>

          {billing && !billing.live && tab !== 'billing' && (
            <div
              className="notice-line"
              style={{
                marginBottom: 18,
                background: 'var(--gold-soft)',
                color: 'var(--gold)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <span>
                <strong>Choose a plan to go live.</strong> Your shop is approved — start your
                7-day free trial or subscribe now before products appear to shoppers.
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setShowPlanPicker(true);
                  setTab('billing');
                }}
              >
                View plan options
              </button>
            </div>
          )}

          {tab === 'overview' && activeShop && (
            <div>
              <div className="stat-grid">
                <div className="stat-card">
                  <div className="stat-label">My products</div>
                  <div className="stat-value">{products.length}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Orders</div>
                  <div className="stat-value">{orders.length}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Payments</div>
                  <div className="stat-value">{payments.length}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Subscription</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: billing?.live ? 'var(--emerald)' : 'var(--gold)',
                      marginTop: 6,
                    }}
                  >
                    {billing ? getBillingStatusMeta(billing.status).label : 'Checking…'}
                  </div>
                </div>
              </div>

              <div className="panel" style={{ display: 'grid', gap: 14 }}>
                <div className="field-head" style={{ marginBottom: 0 }}>
                  <h3 className="field-title">{activeShop.name}</h3>
                  <strong style={{ color: 'var(--emerald)', fontSize: 13.5 }}>Approved</strong>
                </div>
                <div style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                  {[
                    activeShop.sourceType === 'local_shop' ? 'Local shop' : 'Online seller',
                    activeShop.sourceType === 'local_shop' ? activeShop.area : null,
                    activeShop.delivers ? 'Offers delivery' : 'In-store pickup only',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setProductSubTab('form');
                      setTab('products');
                    }}
                  >
                    Add product
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setTab('orders')}
                  >
                    View orders
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setTab('billing')}
                  >
                    Manage billing
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setTab('shop')}
                  >
                    Shop details
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'shop' && activeShop && (
            <div className="panel" style={{ display: 'grid', gap: 16 }}>
              <div className="field-head" style={{ marginBottom: 0 }}>
                <h3 className="field-title">Shop details</h3>
                <strong style={{ color: 'var(--emerald)', fontSize: 13.5 }}>Approved</strong>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 14,
                }}
              >
                <div>
                  <div className="field-hint">Shop name</div>
                  <strong>{activeShop.name}</strong>
                </div>
                <div>
                  <div className="field-hint">Seller type</div>
                  <strong>
                    {activeShop.sourceType === 'local_shop' ? 'Local shop' : 'Online seller'}
                  </strong>
                </div>
                <div>
                  <div className="field-hint">Area / City</div>
                  <strong>
                    {activeShop.sourceType === 'local_shop'
                      ? `${activeShop.area}${activeShop.city ? `, ${activeShop.city}` : ''}`
                      : 'Online'}
                  </strong>
                </div>
                <div>
                  <div className="field-hint">Delivery</div>
                  <strong>{activeShop.delivers ? 'Available' : 'In-store pickup only'}</strong>
                </div>
                <div>
                  <div className="field-hint">Visibility</div>
                  <strong>{activeShop.active ? 'Live to shoppers' : 'Paused'}</strong>
                </div>
                <div>
                  <div className="field-hint">Categories</div>
                  <strong>
                    {activeShop.categories.length > 0
                      ? activeShop.categories.join(', ')
                      : 'All categories'}
                  </strong>
                </div>
              </div>

              {activeShop.specialty && (
                <div>
                  <div className="field-hint">Specialty</div>
                  <p style={{ margin: '4px 0 0' }}>{activeShop.specialty}</p>
                </div>
              )}

              {activeShop.websiteUrl && (
                <div>
                  <div className="field-hint">Website</div>
                  <a
                    href={activeShop.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--brand)', wordBreak: 'break-all' }}
                  >
                    {activeShop.websiteUrl}
                  </a>
                </div>
              )}

              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                Shop ID: <code>{activeShop.id}</code>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setTab('products')}
                >
                  Manage My Products
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTab('orders')}
                >
                  View Orders
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTab('billing')}
                >
                  View Billing
                </button>
              </div>
            </div>
          )}

          {tab === 'products' && activeShop && productDraft && (
            <div>
              <div className="subtabs" role="tablist" aria-label="Product views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={productSubTab === 'list'}
                  className={`subtab-btn ${productSubTab === 'list' ? 'active' : ''}`}
                  onClick={() => setProductSubTab('list')}
                >
                  {products.length > 0 ? `All products (${products.length})` : 'All products'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={productSubTab === 'form'}
                  className={`subtab-btn ${productSubTab === 'form' ? 'active' : ''}`}
                  onClick={() => setProductSubTab('form')}
                >
                  {editingProduct ? 'Edit product' : 'Add product'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={productSubTab === 'bulk'}
                  className={`subtab-btn ${productSubTab === 'bulk' ? 'active' : ''}`}
                  onClick={() => setProductSubTab('bulk')}
                >
                  Bulk photo upload
                </button>
              </div>

              {productSubTab === 'bulk' && (
                <ShopkeeperBulkUpload
                  user={user}
                  shop={activeShop}
                  existingProductCount={products.length}
                  onSavedAny={loadShopkeeperData}
                  onNotify={onNotify}
                />
              )}

              {productSubTab === 'form' && (
              <form className="panel" style={{ maxWidth: 760 }} onSubmit={handleSaveProduct}>
                <div className="field-head">
                  <h3 className="field-title">
                    {editingProduct ? 'Edit my product' : 'Add new product'}
                  </h3>
                  {editingProduct && (
                    <button
                      type="button"
                      className="btn btn-soft"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                      onClick={() => {
                        setEditingProduct(null);
                        setProductDraft(emptyProductDraft(activeShop));
                        setProductSubTab('list');
                      }}
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="notice-line" style={{ marginBottom: 14, fontSize: 13 }}>
                  <span>
                    New products start <strong>pending approval</strong> and become visible to
                    shoppers once the admin approves them. You can edit only your own products.
                  </span>
                </div>

                <div style={{ display: 'grid', gap: 12 }}>
                  <div className="form-grid-2">
                    <div>
                      <label className="field-hint">SKU</label>
                      <input
                        className="text-input"
                        required
                        value={productDraft.sku}
                        onChange={(e) =>
                          setProductDraft((p) => (p ? { ...p, sku: e.target.value } : p))
                        }
                        placeholder="SKU-001"
                      />
                    </div>
                    <div>
                      <label className="field-hint">Price (INR)</label>
                      <input
                        className="text-input tabular-nums"
                        type="number"
                        min={1}
                        required
                        value={productDraft.price || ''}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p ? { ...p, price: Number(e.target.value) } : p,
                          )
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className="field-hint">Product name</label>
                    <input
                      className="text-input"
                      required
                      value={productDraft.name}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, name: e.target.value } : p))
                      }
                    />
                  </div>

                  {activeShop.sourceType === 'online' && (
                    <>
                      <div>
                        <label className="field-hint">Product link (https://)</label>
                        <input
                          className="text-input"
                          type="url"
                          required
                          value={productDraft.productUrl}
                          onChange={(e) =>
                            setProductDraft((p) =>
                              p ? { ...p, productUrl: e.target.value } : p,
                            )
                          }
                        />
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(productDraft.isAffiliate)}
                          onChange={(e) =>
                            setProductDraft((p) =>
                              p ? { ...p, isAffiliate: e.target.checked } : p,
                            )
                          }
                        />
                        Affiliate link
                      </label>
                    </>
                  )}

                  <div className="form-grid-3">
                    <div>
                      <label className="field-hint">Category</label>
                      <select
                        className="select-input"
                        value={productDraft.category}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p ? { ...p, category: e.target.value as CategoryKey } : p,
                          )
                        }
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="field-hint">Subtype</label>
                      <input
                        className="text-input"
                        value={productDraft.subtype}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p ? { ...p, subtype: e.target.value } : p,
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="field-hint">Colour</label>
                      <select
                        className="select-input"
                        value={productDraft.color}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p ? { ...p, color: e.target.value } : p,
                          )
                        }
                      >
                        {COLOR_PALETTE.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="field-hint" style={{ marginBottom: 6 }}>Occasions</div>
                    <div className="option-group">
                      {OCCASIONS.map((occ) => (
                        <button
                          key={occ}
                          type="button"
                          className={`opt-btn ${productDraft.occasions.includes(occ) ? 'selected-soft' : ''}`}
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          onClick={() => toggleProductList('occasions', occ)}
                        >
                          {occ}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="field-hint" style={{ marginBottom: 6 }}>Styles</div>
                    <div className="option-group">
                      {STYLE_WORDS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`opt-btn ${productDraft.styles.includes(st) ? 'selected-soft' : ''}`}
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          onClick={() => toggleProductList('styles', st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={productDraft.available}
                      onChange={(e) =>
                        setProductDraft((p) =>
                          p ? { ...p, available: e.target.checked } : p,
                        )
                      }
                    />
                    In stock / available
                  </label>

                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving
                      ? 'Saving…'
                      : editingProduct
                        ? 'Save Product Changes'
                        : 'Submit Product'}
                  </button>
                </div>
              </form>
              )}

              {productSubTab === 'list' && (() => {
                const nowMs = Date.now();
                const staleAvailableIds = products
                  .filter((p) => p.available && getProductConfirmationInfo(p, nowMs).isStale)
                  .map((p) => p.id);
                const expiringIds = products
                  .filter((p) => p.available && getProductConfirmationInfo(p, nowMs).isExpiringSoon)
                  .map((p) => p.id);
                const handleToggleSoldOut = async (prod: ProductRecord) => {
                  setBusyProductId(prod.id);
                  setErrorMsg('');
                  try {
                    if (prod.available) {
                      await markProductSoldOutShopkeeper(prod.id);
                      onNotify(`Marked "${prod.name}" as sold out`);
                    } else {
                      await confirmProductAvailableShopkeeper(prod.id);
                      onNotify(`"${prod.name}" marked in stock and confirmed for ${PRODUCT_CONFIRM_DAYS} days`);
                    }
                    await loadShopkeeperData();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Could not update product status.');
                  } finally {
                    setBusyProductId('');
                  }
                };
                const handleConfirmOne = async (prod: ProductRecord) => {
                  setBusyProductId(prod.id);
                  setErrorMsg('');
                  try {
                    await confirmProductAvailableShopkeeper(prod.id);
                    onNotify(`Confirmed "${prod.name}" for another ${PRODUCT_CONFIRM_DAYS} days`);
                    await loadShopkeeperData();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Could not confirm product.');
                  } finally {
                    setBusyProductId('');
                  }
                };
                const handleConfirmAll = async () => {
                  const targetIds = Array.from(new Set([...staleAvailableIds, ...expiringIds]));
                  if (targetIds.length === 0) return;
                  setConfirmingAll(true);
                  setErrorMsg('');
                  try {
                    const count = await confirmAllProductsAvailableShopkeeper(targetIds);
                    onNotify(`Confirmed ${count} product(s) for another ${PRODUCT_CONFIRM_DAYS} days`);
                    await loadShopkeeperData();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Could not confirm products.');
                  } finally {
                    setConfirmingAll(false);
                  }
                };

                return (
              <div className="panel">
                <div className="field-head" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <h3 className="field-title">My products</h3>
                    <div className="field-hint">
                      Products not confirmed in {PRODUCT_CONFIRM_DAYS} days are hidden from shoppers until confirmed.
                    </div>
                  </div>
                  <span className="field-hint">{products.length} item(s)</span>
                </div>

                {(staleAvailableIds.length > 0 || expiringIds.length > 0) && (
                  <div
                    className="notice-line"
                    style={{
                      marginBottom: 14,
                      background: 'var(--gold-soft)',
                      color: 'var(--gold)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                      fontSize: 13.5,
                    }}
                  >
                    <span>
                      {staleAvailableIds.length > 0 && (
                        <>
                          <strong>{staleAvailableIds.length} product(s) hidden</strong> because they
                          have not been confirmed in {PRODUCT_CONFIRM_DAYS} days.{' '}
                        </>
                      )}
                      {expiringIds.length > 0 && (
                        <>{expiringIds.length} product(s) need confirmation within 3 days.</>
                      )}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={confirmingAll}
                      style={{ minHeight: 34, padding: '4px 12px', fontSize: 12.5 }}
                      onClick={() => void handleConfirmAll()}
                    >
                      {confirmingAll ? 'Confirming…' : 'Confirm all available'}
                    </button>
                  </div>
                )}

                {products.length === 0 ? (
                  <div className="empty-state" style={{ border: 'none', padding: '24px 12px' }}>
                    <h4 className="empty-state-title" style={{ fontSize: 20 }}>No products added yet</h4>
                    <p className="empty-state-desc">
                      Add your first product manually or upload up to 30 photos at once.
                    </p>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setProductSubTab('bulk')}
                      >
                        Bulk photo upload
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setProductSubTab('form')}
                      >
                        Add single product
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {products.map((p) => {
                      const info = getProductConfirmationInfo(p, nowMs);
                      const isBusy = busyProductId === p.id || confirmingAll;
                      return (
                      <div
                        key={p.id}
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 4,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong>{p.name}</strong>
                          <strong className="tabular-nums" style={{ color: 'var(--brand)' }}>
                            {formatINR(p.price)}
                          </strong>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          {p.sku} · {p.category} ·{' '}
                          <strong style={{ color: p.approved ? 'var(--emerald)' : 'var(--gold)' }}>
                            {p.approved ? 'Approved' : 'Pending approval'}
                          </strong>{' '}
                          ·{' '}
                          <strong style={{ color: p.available ? 'var(--ink)' : 'var(--danger)' }}>
                            {p.available ? 'In stock' : 'Sold out'}
                          </strong>
                          {p.available && info.isStale && (
                            <>
                              {' · '}
                              <strong style={{ color: 'var(--danger)' }}>
                                Hidden (not confirmed in {PRODUCT_CONFIRM_DAYS} days)
                              </strong>
                            </>
                          )}
                          {p.available && !info.isStale && (
                            <>
                              {' · '}
                              <span style={{ color: info.isExpiringSoon ? 'var(--gold)' : 'var(--ink-muted)' }}>
                                {info.ageDays === 0
                                  ? 'Confirmed today'
                                  : `Confirmed ${info.ageDays}d ago`}
                                {info.isExpiringSoon ? ` (${info.daysLeft}d left)` : ''}
                              </span>
                            </>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                          <button
                            type="button"
                            className={p.available ? 'btn btn-soft' : 'btn btn-primary'}
                            disabled={isBusy}
                            style={{ minHeight: 34, padding: '4px 12px', fontSize: 12.5 }}
                            onClick={() => void handleToggleSoldOut(p)}
                          >
                            {isBusy
                              ? 'Updating…'
                              : p.available
                                ? 'Sold out'
                                : 'Mark in stock'}
                          </button>
                          {p.available && (info.isStale || info.isExpiringSoon || info.ageDays > 0) && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              disabled={isBusy}
                              style={{ minHeight: 34, padding: '4px 12px', fontSize: 12.5 }}
                              onClick={() => void handleConfirmOne(p)}
                            >
                              Confirm available
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={isBusy}
                            style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                            onClick={() => {
                              setEditingProduct(p);
                              setProductDraft({
                                sku: p.sku,
                                sourceType: p.sourceType,
                                shopId: p.shopId,
                                ownerUid: p.ownerUid || user.uid,
                                shopName: p.shopName,
                                area: p.area,
                                delivers: p.delivers,
                                sellerName: p.sellerName || '',
                                productUrl: p.productUrl || '',
                                isAffiliate: Boolean(p.isAffiliate),
                                category: p.category,
                                subtype: p.subtype,
                                name: p.name,
                                price: p.price,
                                color: p.color,
                                occasions: p.occasions,
                                styles: p.styles,
                                available: p.available,
                                approved: Boolean(p.approved),
                                isSample: false,
                              });
                              setProductSubTab('form');
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
                );
              })()}
            </div>
          )}

          {tab === 'orders' && (
            <div className="panel">
              <div className="field-head">
                <h3 className="field-title">Orders &amp; requests for {activeShop?.name}</h3>
                <span className="field-hint">Only your shop&apos;s orders are shown</span>
              </div>
              {orders.length === 0 ? (
                <div className="empty-state" style={{ border: 'none', padding: '24px 12px' }}>
                  <h4 className="empty-state-title" style={{ fontSize: 20 }}>No orders yet</h4>
                  <p className="empty-state-desc">
                    Shopper requests for your local shop items will appear here.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {orders.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <strong>{r.productName}</strong>
                        <strong
                          style={{
                            color: getStatusColor(r.status),
                            textTransform: 'uppercase',
                            fontSize: 12.5,
                          }}
                        >
                          {getStatusLabel(r.status)}
                        </strong>
                      </div>
                      <div className="meta-line" style={{ fontSize: 12.5 }}>
                        <span className="tabular-nums">{formatINR(r.productPrice)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(r.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                        Customer: <strong style={{ color: 'var(--ink)' }}>{r.customerName}</strong> ·{' '}
                        {r.phone} · {r.address}
                      </div>
                      {r.notes && (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Note: {r.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'billing' && activeShop && (() => {
            const todayIso = new Date().toISOString();
            const isPlanPickerVisible = Boolean(
              billing && (showPlanPicker || billing.status === 'awaiting_autopay'),
            );
            const hasLiveSubscription = Boolean(
              billing && (billing.status === 'trial_active' || billing.status === 'active'),
            );
            const handleStartPlan = async (choice: 'trial' | 'immediate') => {
              const accepted = choice === 'trial' ? trialConsent : immediateConsent;
              if (!accepted || !billing) return;
              setBillingBusy(true);
              setBillingError('');
              setWaitingWebhookMsg('');
              try {
                const sub = await createTestSubscription(user, activeShop.id, accepted, choice);
                await openRazorpaySubscriptionCheckout({
                  keyId: sub.keyId,
                  subscriptionId: sub.subscriptionId,
                  shopName: sub.shopName,
                  email: user.email || '',
                  isTrial: sub.isTrial,
                  onSubmitted: () => {
                    setWaitingWebhookMsg(
                      choice === 'trial'
                        ? 'AutoPay authorisation submitted in Razorpay. Your 7-day trial starts ONLY once Razorpay sends a signature-verified webhook to the server.'
                        : 'Payment submitted in Razorpay. Your subscription becomes active ONLY once Razorpay sends a signature-verified webhook to the server.',
                    );
                    onNotify(
                      sub.reused
                        ? 'Resumed existing pending subscription — awaiting webhook'
                        : 'Submitted to Razorpay — awaiting webhook',
                    );
                    void loadShopkeeperData();
                  },
                  onDismiss: () => {
                    setWaitingWebhookMsg(
                      'Razorpay Checkout was closed before completion. Status changes only after a verified webhook arrives.',
                    );
                  },
                  onFailed: (msg) => {
                    setBillingError(msg);
                  },
                });
              } catch (err) {
                setBillingError(
                  err instanceof Error ? err.message : 'Unable to start Razorpay Checkout.',
                );
              } finally {
                setBillingBusy(false);
              }
            };

            const handleEndTrialPayNow = async () => {
              if (!endTrialConsent || !billing) return;
              setBillingBusy(true);
              setBillingError('');
              setWaitingWebhookMsg('');
              try {
                const sub = await endTrialAndPayNow(user, activeShop.id, endTrialConsent);
                await openRazorpaySubscriptionCheckout({
                  keyId: sub.keyId,
                  subscriptionId: sub.subscriptionId,
                  shopName: sub.shopName,
                  email: user.email || '',
                  isTrial: false,
                  onSubmitted: () => {
                    setWaitingWebhookMsg(
                      'Trial AutoPay cancelled first to prevent double charges. Your immediate payment was submitted and status will switch to Active ONLY once a verified Razorpay webhook confirms it.',
                    );
                    onNotify('Immediate payment submitted — awaiting webhook');
                    void loadShopkeeperData();
                  },
                  onDismiss: () => {
                    setWaitingWebhookMsg(
                      'Your scheduled trial AutoPay was cancelled to prevent a double charge, and Razorpay Checkout was closed before completing immediate payment. Click "Complete immediate payment" to finish.',
                    );
                    void loadShopkeeperData();
                  },
                  onFailed: (msg) => {
                    setBillingError(msg);
                    void loadShopkeeperData();
                  },
                });
              } catch (err) {
                setBillingError(
                  err instanceof Error
                    ? err.message
                    : 'Unable to switch from trial to immediate payment.',
                );
              } finally {
                setBillingBusy(false);
              }
            };

            return (
              <div style={{ display: 'grid', gap: 18 }}>
                <div className="panel">
                  <div className="field-head" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div className="hero-kicker" style={{ marginBottom: 2 }}>
                        Razorpay Subscriptions · TEST Mode
                      </div>
                      <h3 className="field-title" style={{ margin: 0 }}>
                        Plans &amp; billing for {activeShop.name}
                      </h3>
                    </div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      {billing && billing.status !== 'awaiting_autopay' && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => setShowPlanPicker((v) => !v)}
                        >
                          {showPlanPicker ? 'Hide plan options' : 'View plan options'}
                        </button>
                      )}
                      {billing && (
                        <span
                          style={{
                            padding: '5px 12px',
                            borderRadius: 999,
                            fontSize: 12.5,
                            fontWeight: 700,
                            color: getBillingStatusMeta(billing.status).color,
                            background: getBillingStatusMeta(billing.status).bg,
                          }}
                        >
                          {getBillingStatusMeta(billing.status).label}
                        </span>
                      )}
                    </div>
                  </div>

                  {billingError && (
                    <div className="diagnostic-box" style={{ padding: 12, marginBottom: 14 }}>
                      <p style={{ margin: 0 }}>{billingError}</p>
                    </div>
                  )}

                  {waitingWebhookMsg && (
                    <div
                      className="notice-line"
                      style={{
                        marginBottom: 14,
                        background: 'var(--gold-soft)',
                        color: 'var(--gold)',
                        fontSize: 13.5,
                      }}
                    >
                      <span>{waitingWebhookMsg}</span>
                    </div>
                  )}

                  {billing && !billing.configured && (
                    <div
                      className="notice-line"
                      style={{
                        marginBottom: 14,
                        background: 'var(--danger-soft)',
                        color: 'var(--danger)',
                        fontSize: 13.5,
                      }}
                    >
                      <span>
                        <strong>TEST mode keys not configured yet.</strong> Add{' '}
                        <code>RAZORPAY_KEY_ID</code> (<code>rzp_test_...</code>),{' '}
                        <code>RAZORPAY_KEY_SECRET</code>, and <code>RAZORPAY_WEBHOOK_SECRET</code>{' '}
                        in server secrets before starting a trial or paying.
                      </span>
                    </div>
                  )}

                  {billing && (
                    <>
                      {!billing.live && (
                        <div
                          className="notice-line"
                          style={{
                            marginBottom: 14,
                            background: 'var(--gold-soft)',
                            color: 'var(--gold)',
                            fontSize: 13.5,
                          }}
                        >
                          <span>
                            <strong>Products are currently hidden from shoppers.</strong> Choose a
                            plan below — products go live only once Razorpay sends a
                            signature-verified webhook confirming your trial AutoPay or payment.
                          </span>
                        </div>
                      )}

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                          gap: 12,
                          marginBottom: 16,
                        }}
                      >
                        <div
                          style={{
                            background: 'var(--bg)',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            padding: 12,
                          }}
                        >
                          <div className="field-hint">Monthly plan</div>
                          <strong className="tabular-nums" style={{ fontSize: 20 }}>
                            {formatINR(billing.monthlyAmount)} / mo
                          </strong>
                        </div>
                        <div
                          style={{
                            background: 'var(--bg)',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            padding: 12,
                          }}
                        >
                          <div className="field-hint">
                            Tax ({billing.gstPercent > 0 ? `GST ${billing.gstPercent}%` : 'GST 0%'})
                          </div>
                          <strong className="tabular-nums" style={{ fontSize: 20 }}>
                            {formatINR(billing.gstAmount)}
                          </strong>
                        </div>
                        <div
                          style={{
                            background: 'var(--bg)',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            padding: 12,
                          }}
                        >
                          <div className="field-hint">Total monthly</div>
                          <strong className="tabular-nums" style={{ fontSize: 20 }}>
                            {formatINR(billing.totalMonthly)} / mo
                          </strong>
                        </div>
                        <div
                          style={{
                            background: 'var(--bg)',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            padding: 12,
                          }}
                        >
                          <div className="field-hint">
                            {billing.status === 'trial_active'
                              ? 'Trial ends'
                              : billing.status === 'active'
                                ? 'Current period ends'
                                : billing.trialUsed
                                  ? 'Trial status'
                                  : 'Trial first charge'}
                          </div>
                          <strong style={{ fontSize: 16 }}>
                            {billing.status === 'trial_active' && billing.trialEndsAt
                              ? formatBillingDate(billing.trialEndsAt)
                              : billing.status === 'active' && billing.currentPeriodEnd
                                ? formatBillingDate(billing.currentPeriodEnd)
                                : billing.trialUsed
                                  ? 'Already used'
                                  : formatBillingDate(billing.firstChargeDateIso)}
                          </strong>
                        </div>
                      </div>

                      {(billing.razorpaySubscriptionId ||
                        billing.pendingReplacementSubscriptionId ||
                        billing.lastFailureReason) && (
                        <div
                          style={{
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            padding: 12,
                            background: 'var(--bg)',
                            marginBottom: 16,
                            fontSize: 13,
                            display: 'grid',
                            gap: 4,
                          }}
                        >
                          {billing.razorpaySubscriptionId && (
                            <div style={{ color: 'var(--ink-muted)' }}>
                              Subscription ID: <code>{billing.razorpaySubscriptionId}</code>
                              {billing.accessUntil
                                ? ` · Access until ${formatBillingDate(billing.accessUntil)}`
                                : ''}
                              {billing.noChargeAfterTrial ? ' · No Rs 999 charge scheduled' : ''}
                            </div>
                          )}
                          {billing.pendingReplacementSubscriptionId && (
                            <div style={{ color: 'var(--gold)' }}>
                              Pending immediate payment subscription:{' '}
                              <code>{billing.pendingReplacementSubscriptionId}</code> — awaiting
                              verified Razorpay webhook confirmation.
                            </div>
                          )}
                          {billing.lastFailureReason && (
                            <div style={{ color: 'var(--danger)', fontWeight: 600 }}>
                              Last failure: {billing.lastFailureReason}
                            </div>
                          )}
                        </div>
                      )}

                      {isPlanPickerVisible && (
                        <div style={{ marginBottom: 20 }}>
                          <div style={{ marginBottom: 12 }}>
                            <h4 style={{ margin: '0 0 4px', fontSize: 18, fontFamily: 'var(--font-serif)', fontWeight: 400 }}>
                              Choose your plan
                            </h4>
                            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)' }}>
                              One 7-day free trial per shop. Status updates only from
                              signature-verified Razorpay webhooks. We never collect or store bank
                              or card details.
                            </p>
                          </div>

                          {hasLiveSubscription && (
                            <div
                              className="notice-line"
                              style={{
                                marginBottom: 12,
                                background: 'var(--bg)',
                                color: 'var(--ink-muted)',
                                fontSize: 13,
                              }}
                            >
                              <span>
                                {billing.status === 'trial_active'
                                  ? 'You are currently in a 7-day free trial. To switch to immediate payment without creating a second subscription or being charged twice, use "End trial and pay now" below.'
                                  : 'You already have an active AutoPay subscription. Use "Cancel subscription" below if you wish to stop renewal.'}
                              </span>
                            </div>
                          )}

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                              gap: 14,
                            }}
                          >
                            {/* Option 1: Start 7-day free trial */}
                            <div
                              style={{
                                border: billing.trialEligible
                                  ? '1.5px solid var(--brand)'
                                  : '1px solid var(--border)',
                                borderRadius: 4,
                                padding: 18,
                                background: 'var(--surface)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12,
                                opacity: billing.trialEligible && !hasLiveSubscription ? 1 : 0.78,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                }}
                              >
                                <strong style={{ fontSize: 17 }}>Start 7-day free trial</strong>
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    padding: '3px 8px',
                                    borderRadius: 999,
                                    background: billing.trialEligible
                                      ? 'var(--gold-soft)'
                                      : 'var(--surface-alt)',
                                    color: billing.trialEligible ? 'var(--gold)' : 'var(--ink-muted)',
                                  }}
                                >
                                  {billing.trialEligible ? '1 trial per shop' : 'Trial already used'}
                                </span>
                              </div>

                              <div>
                                <div className="tabular-nums" style={{ fontSize: 26, fontWeight: 700 }}>
                                  Rs 0{' '}
                                  <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink-muted)' }}>
                                    for 7 days
                                  </span>
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginTop: 2 }}>
                                  Then{' '}
                                  <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>
                                    {formatINR(billing.totalMonthly)}/month
                                  </strong>{' '}
                                  ({formatINR(billing.monthlyAmount)}
                                  {billing.gstAmount > 0
                                    ? ` + ${formatINR(billing.gstAmount)} GST`
                                    : ', no tax configured'}
                                  ) by UPI or card AutoPay.
                                </div>
                              </div>

                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: 'var(--ink-muted)',
                                  lineHeight: 1.5,
                                  background: 'var(--bg)',
                                  borderRadius: 4,
                                  padding: 10,
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <div>
                                  <strong>First Rs 999 charge:</strong>{' '}
                                  {formatBillingDate(billing.firstChargeDateIso)} (after 7 days)
                                </div>
                                <div>
                                  <strong>Mandate check:</strong> Razorpay may hold a small
                                  temporary authorisation amount to set up AutoPay now.
                                </div>
                                <div>
                                  <strong>How to cancel:</strong> Cancel from Billing during the
                                  trial for no Rs 999 charge and access until the trial ends.
                                </div>
                              </div>

                              <label
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: 8,
                                  fontSize: 12.5,
                                  cursor:
                                    billing.trialEligible && !hasLiveSubscription
                                      ? 'pointer'
                                      : 'not-allowed',
                                  marginTop: 'auto',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={trialConsent}
                                  disabled={!billing.trialEligible || hasLiveSubscription}
                                  onChange={(e) => setTrialConsent(e.target.checked)}
                                  style={{ marginTop: 2 }}
                                />
                                <span>
                                  I agree to authorise AutoPay now in TEST mode, with my first{' '}
                                  {formatINR(billing.totalMonthly)} charge on{' '}
                                  {formatBillingDate(billing.firstChargeDateIso)} unless I cancel
                                  first.
                                </span>
                              </label>

                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={
                                  billingBusy ||
                                  !billing.configured ||
                                  !billing.trialEligible ||
                                  hasLiveSubscription ||
                                  !trialConsent
                                }
                                onClick={() => void handleStartPlan('trial')}
                              >
                                {billingBusy
                                  ? 'Opening Razorpay…'
                                  : billing.trialEligible
                                    ? 'Start 7-day free trial'
                                    : 'Trial already used'}
                              </button>
                            </div>

                            {/* Option 2: Subscribe now */}
                            <div
                              style={{
                                border: '1.5px solid var(--border)',
                                borderRadius: 4,
                                padding: 18,
                                background: 'var(--surface)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12,
                                opacity: !hasLiveSubscription ? 1 : 0.78,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                }}
                              >
                                <strong style={{ fontSize: 17 }}>Subscribe now</strong>
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    padding: '3px 8px',
                                    borderRadius: 999,
                                    background: 'var(--emerald-soft)',
                                    color: 'var(--emerald)',
                                  }}
                                >
                                  Pay today
                                </span>
                              </div>

                              <div>
                                <div className="tabular-nums" style={{ fontSize: 26, fontWeight: 700 }}>
                                  {formatINR(billing.totalMonthly)}{' '}
                                  <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink-muted)' }}>
                                    today
                                  </span>
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginTop: 2 }}>
                                  ({formatINR(billing.monthlyAmount)}
                                  {billing.gstAmount > 0
                                    ? ` + ${formatINR(billing.gstAmount)} GST`
                                    : ', no tax configured'}
                                  ) immediately, then monthly by AutoPay.
                                </div>
                              </div>

                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: 'var(--ink-muted)',
                                  lineHeight: 1.5,
                                  background: 'var(--bg)',
                                  borderRadius: 4,
                                  padding: 10,
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <div>
                                  <strong>First charge date:</strong> {formatBillingDate(todayIso)}{' '}
                                  (today)
                                </div>
                                <div>
                                  <strong>Renewal:</strong> Monthly AutoPay via UPI or card inside
                                  Razorpay Checkout.
                                </div>
                                <div>
                                  <strong>How to cancel:</strong> {billing.cancellationPolicy}
                                </div>
                              </div>

                              <label
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: 8,
                                  fontSize: 12.5,
                                  cursor: !hasLiveSubscription ? 'pointer' : 'not-allowed',
                                  marginTop: 'auto',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={immediateConsent}
                                  disabled={hasLiveSubscription}
                                  onChange={(e) => setImmediateConsent(e.target.checked)}
                                  style={{ marginTop: 2 }}
                                />
                                <span>
                                  I agree to pay {formatINR(billing.totalMonthly)} today (
                                  {formatBillingDate(todayIso)}) in TEST mode, then monthly by
                                  AutoPay until I cancel from Billing.
                                </span>
                              </label>

                              <button
                                type="button"
                                className="btn btn-outline"
                                disabled={
                                  billingBusy ||
                                  !billing.configured ||
                                  hasLiveSubscription ||
                                  !immediateConsent
                                }
                                onClick={() => void handleStartPlan('immediate')}
                              >
                                {billingBusy ? 'Opening Razorpay…' : 'Subscribe now'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {billing.status === 'trial_active' && (
                        <div
                          style={{
                            border: '1.5px solid var(--brand)',
                            borderRadius: 4,
                            padding: 16,
                            background: 'var(--bg)',
                            marginBottom: 16,
                            display: 'grid',
                            gap: 10,
                          }}
                        >
                          <div>
                            <h4 style={{ margin: '0 0 4px', fontSize: 16 }}>
                              End trial and pay now
                            </h4>
                            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                              Want to skip the rest of your free trial? Clicking below cancels your
                              scheduled trial AutoPay <strong>first</strong> and confirms it with
                              Razorpay before opening checkout for{' '}
                              <strong>{formatINR(billing.totalMonthly)}</strong> today (
                              {formatBillingDate(todayIso)}), then monthly by AutoPay. You will never
                              have two active subscriptions or be charged twice.
                            </p>
                          </div>

                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 8,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={endTrialConsent}
                              onChange={(e) => setEndTrialConsent(e.target.checked)}
                              style={{ marginTop: 2 }}
                            />
                            <span>
                              I agree to cancel my scheduled trial AutoPay and pay{' '}
                              {formatINR(billing.totalMonthly)} today ({formatBillingDate(todayIso)}
                              ) in Razorpay TEST mode, then monthly by AutoPay.
                            </span>
                          </label>

                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={billingBusy || !billing.configured || !endTrialConsent}
                              onClick={() => void handleEndTrialPayNow()}
                            >
                              {billingBusy
                                ? 'Switching safely…'
                                : billing.pendingReplacementSubscriptionId
                                  ? 'Complete immediate payment'
                                  : 'End trial and pay now'}
                            </button>
                          </div>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                        {(billing.status === 'trial_active' ||
                          billing.status === 'active' ||
                          (billing.status === 'awaiting_autopay' &&
                            Boolean(billing.razorpaySubscriptionId))) && (
                          <button
                            type="button"
                            className="btn btn-danger-soft"
                            disabled={billingBusy || billing.cancelPending}
                            onClick={() => {
                              void (async () => {
                                setBillingBusy(true);
                                setBillingError('');
                                try {
                                  const res = await cancelTestSubscription(user, activeShop.id);
                                  setWaitingWebhookMsg(res.message);
                                  onNotify('Cancellation requested with Razorpay');
                                  await loadShopkeeperData();
                                } catch (err) {
                                  setBillingError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to cancel subscription.',
                                  );
                                } finally {
                                  setBillingBusy(false);
                                }
                              })();
                            }}
                          >
                            {billing.cancelPending
                              ? 'Cancellation pending…'
                              : 'Cancel subscription'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={loading || billingBusy}
                          onClick={() => void loadShopkeeperData()}
                        >
                          Refresh Status
                        </button>
                      </div>

                      <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 12, marginBottom: 0 }}>
                        Subscription and payment statuses update only from signature-verified
                        Razorpay webhooks. How to cancel: {billing.cancellationPolicy}
                      </p>

                      {billing.events.length > 0 && (
                        <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>
                            Verified Razorpay webhook events
                          </h4>
                          <div style={{ display: 'grid', gap: 6 }}>
                            {billing.events.map((ev) => (
                              <div
                                key={ev.eventId}
                                style={{
                                  fontSize: 12.5,
                                  color: 'var(--ink-muted)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 6,
                                }}
                              >
                                <span>
                                  <strong style={{ color: 'var(--ink)' }}>{ev.event}</strong> —{' '}
                                  {ev.summary}
                                </span>
                                <span>{formatBillingDate(ev.receivedAt)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

              <div className="panel">
                <div className="field-head">
                  <h3 className="field-title">Recorded payment history for {activeShop.name}</h3>
                  <span className="field-hint">Read-only · Recorded by admin</span>
                </div>
                {payments.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>No manual payment records yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {payments.map((pay) => (
                      <div
                        key={pay.id}
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 4,
                          padding: 14,
                          display: 'flex',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div>
                          <strong className="tabular-nums" style={{ fontSize: 18 }}>
                            {formatINR(pay.amount)}
                          </strong>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                            {pay.method.replace('_', ' ')} · {formatDate(pay.createdAt)}
                            {pay.reference ? ` · Ref: ${pay.reference}` : ''}
                          </div>
                          {pay.notes && (
                            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                              {pay.notes}
                            </div>
                          )}
                        </div>
                        <strong
                          style={{
                            textTransform: 'uppercase',
                            fontSize: 12.5,
                            color:
                              pay.status === 'paid'
                                ? 'var(--emerald)'
                                : pay.status === 'pending'
                                  ? 'var(--gold)'
                                  : 'var(--danger)',
                          }}
                        >
                          {pay.status}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            );
          })()}
        </>
      )}
    </section>
  );
}
