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
  fetchMyShopOrders,
  fetchMyShopPayments,
  fetchMyShopProducts,
  fetchMyShops,
  getTimeMs,
  saveShopkeeperProduct,
  signInWithGoogle,
  signOutUser,
  submitShopApplication,
} from '../lib/firebase';
import {
  cancelTestSubscription,
  createTestSubscription,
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
  const [internalTab, setInternalTab] = useState<ShopkeeperTab>('shop');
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
  const [consentChecked, setConsentChecked] = useState(false);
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
  }, [onShopsLoaded, selectedShopId, user]);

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
          <div className="option-group" style={{ marginBottom: 22 }}>
            <button
              type="button"
              className={`opt-btn ${tab === 'shop' ? 'selected' : ''}`}
              onClick={() => setTab('shop')}
            >
              My Shop
            </button>
            <button
              type="button"
              className={`opt-btn ${tab === 'products' ? 'selected' : ''}`}
              onClick={() => setTab('products')}
            >
              My Products ({products.length})
            </button>
            <button
              type="button"
              className={`opt-btn ${tab === 'orders' ? 'selected' : ''}`}
              onClick={() => setTab('orders')}
            >
              Orders ({orders.length})
            </button>
            <button
              type="button"
              className={`opt-btn ${tab === 'billing' ? 'selected' : ''}`}
              onClick={() => setTab('billing')}
            >
              Billing ({payments.length})
            </button>
          </div>

          {tab === 'shop' && activeShop && (
            <div className="panel" style={{ display: 'grid', gap: 16 }}>
              <div className="field-head" style={{ marginBottom: 0 }}>
                <h3 className="field-title">My Shop</h3>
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
            <div className="planner-grid">
              <form className="panel" onSubmit={handleSaveProduct}>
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
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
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

              <div className="panel">
                <div className="field-head">
                  <h3 className="field-title">My products</h3>
                  <span className="field-hint">{products.length} item(s)</span>
                </div>
                {products.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>No products added yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {products.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 12,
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
                          · {p.available ? 'Available' : 'Hidden'}
                        </div>
                        <div>
                          <button
                            type="button"
                            className="btn btn-outline"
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
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="panel">
              <div className="field-head">
                <h3 className="field-title">Orders &amp; requests for {activeShop?.name}</h3>
                <span className="field-hint">Only your shop&apos;s orders are shown</span>
              </div>
              {orders.length === 0 ? (
                <p style={{ color: 'var(--ink-muted)' }}>No orders for your shop yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {orders.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 12,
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

          {tab === 'billing' && activeShop && (
            <div style={{ display: 'grid', gap: 18 }}>
              <div className="panel">
                <div className="field-head" style={{ alignItems: 'center' }}>
                  <div>
                    <div className="hero-kicker" style={{ marginBottom: 2 }}>
                      Razorpay Subscriptions · TEST Mode
                    </div>
                    <h3 className="field-title" style={{ margin: 0 }}>
                      AutoPay billing for {activeShop.name}
                    </h3>
                  </div>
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
                      color: '#5c4313',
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
                      <code>RAZORPAY_KEY_SECRET</code>, and <code>RAZORPAY_WEBHOOK_SECRET</code> in
                      server secrets before authorising AutoPay.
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
                          color: '#5c4313',
                          fontSize: 13.5,
                        }}
                      >
                        <span>
                          <strong>Products are currently hidden from shoppers.</strong> After your
                          shop is approved, AutoPay must be authorised and confirmed by a verified
                          Razorpay webhook before your 7-day trial starts or products go live.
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
                          background: '#fcfaf7',
                          border: '1px solid var(--border)',
                          borderRadius: 10,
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
                          background: '#fcfaf7',
                          border: '1px solid var(--border)',
                          borderRadius: 10,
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
                          background: '#fcfaf7',
                          border: '1px solid var(--border)',
                          borderRadius: 10,
                          padding: 12,
                        }}
                      >
                        <div className="field-hint">Total after trial</div>
                        <strong className="tabular-nums" style={{ fontSize: 20 }}>
                          {formatINR(billing.totalMonthly)} / mo
                        </strong>
                      </div>
                      <div
                        style={{
                          background: '#fcfaf7',
                          border: '1px solid var(--border)',
                          borderRadius: 10,
                          padding: 12,
                        }}
                      >
                        <div className="field-hint">
                          {billing.trialUsed ? 'Trial status' : 'First charge date'}
                        </div>
                        <strong style={{ fontSize: 16 }}>
                          {billing.trialUsed
                            ? billing.trialEndsAt
                              ? `Ends ${formatBillingDate(billing.trialEndsAt)}`
                              : 'Already used'
                            : formatBillingDate(billing.firstChargeDateIso)}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        padding: 14,
                        background: '#fcfaf7',
                        marginBottom: 16,
                        fontSize: 13.5,
                        lineHeight: 1.55,
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div>
                        <strong>Plan:</strong>{' '}
                        {billing.trialEligible
                          ? `${billing.trialDays}-day free trial, then ${formatINR(billing.totalMonthly)}/month (${formatINR(billing.monthlyAmount)}${billing.gstAmount > 0 ? ` + ${formatINR(billing.gstAmount)} GST` : ', no tax configured'}) by UPI or card AutoPay.`
                          : `One free trial per shop has already been used. Re-subscribing bills ${formatINR(billing.totalMonthly)}/month starting immediately.`}
                      </div>
                      <div>
                        <strong>Authorisation amount:</strong> Razorpay may request a small
                        temporary authorisation amount via UPI or card inside Razorpay Checkout to
                        verify the AutoPay mandate. We never collect or store bank or card details.
                      </div>
                      <div>
                        <strong>First charge date:</strong>{' '}
                        {billing.trialEligible
                          ? `${formatBillingDate(billing.firstChargeDateIso)} (end of your 7-day free trial)`
                          : formatBillingDate(billing.firstChargeDateIso)}
                      </div>
                      <div>
                        <strong>How to cancel:</strong> {billing.cancellationPolicy}
                      </div>
                      {billing.razorpaySubscriptionId && (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Subscription ID: <code>{billing.razorpaySubscriptionId}</code>
                          {billing.accessUntil
                            ? ` · Access until ${formatBillingDate(billing.accessUntil)}`
                            : ''}
                          {billing.noChargeAfterTrial ? ' · No Rs 999 charge scheduled' : ''}
                        </div>
                      )}
                      {billing.lastFailureReason && (
                        <div style={{ color: 'var(--danger)', fontWeight: 600 }}>
                          Last failure: {billing.lastFailureReason}
                        </div>
                      )}
                    </div>

                    {billing.status !== 'trial_active' && billing.status !== 'active' && (
                      <div style={{ display: 'grid', gap: 12 }}>
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            fontSize: 13.5,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(e) => setConsentChecked(e.target.checked)}
                            style={{ marginTop: 3 }}
                          />
                          <span>
                            I understand and agree to the{' '}
                            {billing.trialEligible
                              ? `7-day free trial followed by ${formatINR(billing.totalMonthly)}/month AutoPay starting ${formatBillingDate(billing.firstChargeDateIso)}`
                              : `${formatINR(billing.totalMonthly)}/month AutoPay subscription`}{' '}
                            in Razorpay TEST mode, the small mandate authorisation required by
                            Razorpay, and how to cancel from Billing.
                          </span>
                        </label>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={billingBusy || !consentChecked || !billing.configured}
                            onClick={() => {
                              void (async () => {
                                setBillingBusy(true);
                                setBillingError('');
                                setWaitingWebhookMsg('');
                                try {
                                  const sub = await createTestSubscription(
                                    user,
                                    activeShop.id,
                                    consentChecked,
                                    !billing.trialEligible,
                                  );
                                  await openRazorpaySubscriptionCheckout({
                                    keyId: sub.keyId,
                                    subscriptionId: sub.subscriptionId,
                                    shopName: sub.shopName,
                                    email: user.email || '',
                                    isTrial: sub.isTrial,
                                    onSubmitted: () => {
                                      setWaitingWebhookMsg(
                                        'AutoPay authorisation submitted in Razorpay. Status updates ONLY once Razorpay sends a signature-verified webhook to the server.',
                                      );
                                      onNotify('Authorisation submitted — awaiting webhook');
                                      void loadShopkeeperData();
                                    },
                                    onDismiss: () => {
                                      setWaitingWebhookMsg(
                                        'Razorpay Checkout was closed before completion. Products stay hidden until AutoPay is authorised and confirmed by webhook.',
                                      );
                                    },
                                    onFailed: (msg) => {
                                      setBillingError(msg);
                                    },
                                  });
                                } catch (err) {
                                  setBillingError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to start Razorpay Checkout.',
                                  );
                                } finally {
                                  setBillingBusy(false);
                                }
                              })();
                            }}
                          >
                            {billingBusy
                              ? 'Opening Razorpay…'
                              : billing.trialEligible
                                ? 'Authorise AutoPay & Start 7-day Trial'
                                : 'Re-subscribe with AutoPay'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={loading || billingBusy}
                            onClick={() => void loadShopkeeperData()}
                          >
                            Refresh Status
                          </button>
                        </div>
                      </div>
                    )}

                    {(billing.status === 'trial_active' ||
                      billing.status === 'active' ||
                      (billing.status === 'awaiting_autopay' &&
                        Boolean(billing.razorpaySubscriptionId))) && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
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
                          {billing.cancelPending ? 'Cancellation pending…' : 'Cancel subscription'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={loading || billingBusy}
                          onClick={() => void loadShopkeeperData()}
                        >
                          Refresh Status
                        </button>
                      </div>
                    )}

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
                          borderRadius: 12,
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
          )}
        </>
      )}
    </section>
  );
}
