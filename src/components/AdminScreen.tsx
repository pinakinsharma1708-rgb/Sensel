import type { User } from 'firebase/auth';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AREAS,
  ALL_AREAS_LABEL,
  CATEGORIES,
  COLOR_PALETTE,
  OCCASIONS,
  STYLE_WORDS,
} from '../data/marketplaceData';
import {
  DATABASE_INFO,
  deletePaymentAdmin,
  deleteProductDoc,
  deleteShopDoc,
  fetchAdminAffiliateProducts,
  fetchAdminCatalog,
  fetchAffiliateClicksAdmin,
  fetchAffiliateEarningsAdmin,
  fetchAllItemRequestsAdmin,
  fetchAllPaymentsAdmin,
  fetchAnalyticsSummaryAdmin,
  getProductConfirmationInfo,
  getTimeMs,
  importProductsBatch,
  savePaymentAdmin,
  saveProductDoc,
  saveShopDoc,
  signOutUser,
  updateItemRequestStatusAdmin,
} from '../lib/firebase';
import {
  fetchAdminBillingSummary,
  formatBillingDate,
  getBillingStatusMeta,
  type AdminBillingSummary,
} from '../lib/billing';
import { formatINR } from '../lib/rulesEngine';
import {
  CSV_IMPORT_TEMPLATE,
  ITEM_REQUEST_STATUSES,
  MAX_NOTE_LEN,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  getSafeProductUrl,
  parseImportInput,
  validatePaymentDraft,
  validateProductDraft,
  validateShopDraft,
  type ParsedImportRow,
  type PaymentDraftInput,
  type ProductDraftInput,
  type ShopDraftInput,
} from '../lib/validation';
import type {
  AdminTab,
  AffiliateClickRecord,
  AffiliateEarningRecord,
  AffiliateProductRecord,
  AnalyticsSummary,
  CategoryKey,
  ItemRequestRecord,
  ItemRequestStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ProductRecord,
  ProductSourceType,
  SellerRecord,
} from '../types';
import { AdminAffiliatePanel } from './AdminAffiliatePanel';
import { AdminEarningsPanel } from './AdminEarningsPanel';
import { getStatusColor, getStatusLabel } from './RequestItemModal';

interface AdminScreenProps {
  user: User | null;
  authReady: boolean;
  serverVerifiedAdmin: boolean;
  activeTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

const NEIGHBOURHOOD_AREAS = AREAS.filter((a) => a !== ALL_AREAS_LABEL);

function emptyProductDraft(sourceType: ProductSourceType = 'local_shop'): ProductDraftInput {
  return {
    sku: '',
    sourceType,
    shopId: '',
    ownerUid: '',
    shopName: '',
    area: NEIGHBOURHOOD_AREAS[0] || 'Bandra West',
    delivers: true,
    sellerName: '',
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
    approved: true,
    isSample: false,
  };
}

function emptyShopDraft(sourceType: ProductSourceType = 'local_shop'): ShopDraftInput {
  return {
    sourceType,
    name: '',
    area: NEIGHBOURHOOD_AREAS[0] || 'Bandra West',
    city: 'Mumbai',
    delivers: true,
    websiteUrl: '',
    specialty: '',
    categories: ['outfit'],
    ownerUid: '',
    ownerEmail: '',
    approved: true,
    active: true,
    isSample: false,
  };
}

function emptyPaymentDraft(): PaymentDraftInput {
  return {
    shopId: '',
    shopName: '',
    shopOwnerUid: '',
    requestId: '',
    amount: 0,
    status: 'pending',
    method: 'upi',
    reference: '',
    notes: '',
  };
}

export function AdminScreen({
  user,
  authReady,
  serverVerifiedAdmin,
  activeTab,
  onTabChange,
  onCatalogChanged,
  onNotify,
}: AdminScreenProps) {
  const isAdmin = Boolean(authReady && user && serverVerifiedAdmin);
  const [internalTab, setInternalTab] = useState<AdminTab>('overview');
  const [productSubTab, setProductSubTab] = useState<'list' | 'form' | 'import'>('list');
  const [shopSubTab, setShopSubTab] = useState<'list' | 'form'>('list');
  const [paymentSubTab, setPaymentSubTab] = useState<'list' | 'form'>('list');
  const tab = activeTab ?? internalTab;
  const setTab = (next: AdminTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [shops, setShops] = useState<SellerRecord[]>([]);
  const [requests, setRequests] = useState<ItemRequestRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [affiliateProducts, setAffiliateProducts] = useState<AffiliateProductRecord[]>([]);
  const [clicks, setClicks] = useState<AffiliateClickRecord[]>([]);
  const [earnings, setEarnings] = useState<AffiliateEarningRecord[]>([]);
  const [requestFilter, setRequestFilter] = useState<'all' | ItemRequestStatus>('all');
  const [activity, setActivity] = useState<AnalyticsSummary | null>(null);
  const [requestDrafts, setRequestDrafts] = useState<
    Record<string, { status: ItemRequestStatus; adminNote: string }>
  >({});

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productDraft, setProductDraft] = useState<ProductDraftInput>(() =>
    emptyProductDraft('local_shop'),
  );
  const [productSearch, setProductSearch] = useState('');

  // Shop editor state
  const [editingShopId, setEditingShopId] = useState<string | null>(null);
  const [shopDraft, setShopDraft] = useState<ShopDraftInput>(() =>
    emptyShopDraft('local_shop'),
  );

  // Payment editor state
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<PaymentDraftInput>(emptyPaymentDraft);

  // Import state
  const [importText, setImportText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [importError, setImportError] = useState('');
  const [adminBilling, setAdminBilling] = useState<AdminBillingSummary | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [data, reqs, summary, pays, billingSummary, affItems, clickDocs, earningDocs] =
        await Promise.all([
          fetchAdminCatalog(),
          fetchAllItemRequestsAdmin(),
          fetchAnalyticsSummaryAdmin(),
          fetchAllPaymentsAdmin(),
          user ? fetchAdminBillingSummary(user).catch(() => null) : Promise.resolve(null),
          fetchAdminAffiliateProducts().catch(() => [] as AffiliateProductRecord[]),
          fetchAffiliateClicksAdmin().catch(() => [] as AffiliateClickRecord[]),
          fetchAffiliateEarningsAdmin().catch(() => [] as AffiliateEarningRecord[]),
        ]);
      setProducts(data.products);
      setShops(data.shops);
      setRequests(reqs);
      setActivity(summary);
      setPayments(pays);
      setAdminBilling(billingSummary);
      setAffiliateProducts(affItems);
      setClicks(clickDocs);
      setEarnings(earningDocs);
      const nextDrafts: Record<string, { status: ItemRequestStatus; adminNote: string }> = {};
      reqs.forEach((r) => {
        nextDrafts[r.id] = { status: r.status, adminNote: r.adminNote };
      });
      setRequestDrafts(nextDrafts);
    } catch (err) {
      let readable =
        err instanceof Error ? err.message : 'Unable to load admin data from Firestore.';
      try {
        const parsed = JSON.parse(readable) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error && parsed.path) {
          readable = `Firestore denied ${parsed.operationType || 'read'} on "${parsed.path}": ${parsed.error}`;
        }
      } catch {
        // leave plain error string
      }
      setErrorMsg(readable);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, isAdmin, loadAdminData]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.sku} ${p.shopName} ${p.sellerName} ${p.area} ${p.sourceType}`
        .toLowerCase()
        .includes(q),
    );
  }, [productSearch, products]);

  const toggleProductList = (
    field: 'occasions' | 'styles',
    value: string,
  ) => {
    setProductDraft((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((x) => x !== value)
          : [...prev[field], value],
      };
    });
  };

  const toggleShopCategory = (cat: CategoryKey) => {
    setShopDraft((prev) => {
      const exists = prev.categories.includes(cat);
      return {
        ...prev,
        categories: exists
          ? prev.categories.filter((c) => c !== cat)
          : [...prev.categories, cat],
      };
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const result = validateProductDraft(productDraft);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setSaving(true);
    try {
      await saveProductDoc(editingProductId, result.data);
      onNotify(editingProductId ? 'Product updated' : 'Product added');
      setEditingProductId(null);
      setProductDraft(emptyProductDraft(productDraft.sourceType));
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleProductAvailable = async (p: ProductRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const check = validateProductDraft({
        ...p,
        available: !p.available,
        approved: Boolean(p.approved),
      });
      if (!check.ok) {
        setErrorMsg(check.error);
        return;
      }
      await saveProductDoc(p.id, check.data);
      onNotify(p.available ? 'Product hidden from shoppers' : 'Product marked available');
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleProductApproved = async (p: ProductRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const check = validateProductDraft({ ...p, approved: !p.approved });
      if (!check.ok) {
        setErrorMsg(check.error);
        return;
      }
      await saveProductDoc(p.id, check.data);
      onNotify(p.approved ? 'Product set to pending approval' : 'Product approved for shoppers');
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update approval.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleShopApproved = async (s: SellerRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const nextApproved = !s.approved;
      const check = validateShopDraft({
        ...s,
        approved: nextApproved,
        active: nextApproved ? true : s.active,
      });
      if (!check.ok) {
        setErrorMsg(check.error);
        return;
      }
      await saveShopDoc(s.id, check.data);
      onNotify(nextApproved ? `Approved ${s.name}` : `Set ${s.name} to pending`);
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update shop approval.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (p: ProductRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteProductDoc(p.id);
      onNotify(`Deleted ${p.name}`);
      if (editingProductId === p.id) {
        setEditingProductId(null);
        setProductDraft(emptyProductDraft());
      }
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const result = validateShopDraft(shopDraft);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setSaving(true);
    try {
      await saveShopDoc(editingShopId, result.data);
      onNotify(editingShopId ? 'Shop updated' : 'Shop added');
      setEditingShopId(null);
      setShopDraft(emptyShopDraft(shopDraft.sourceType));
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save shop.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShop = async (s: SellerRecord) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteShopDoc(s.id);
      onNotify(`Deleted ${s.name}`);
      if (editingShopId === s.id) {
        setEditingShopId(null);
        setShopDraft(emptyShopDraft());
      }
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete shop.');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectLinkedShop = (shopId: string) => {
    const found = shops.find((s) => s.id === shopId);
    if (!found) {
      setProductDraft((prev) => ({ ...prev, shopId: '' }));
      return;
    }
    setProductDraft((prev) => ({
      ...prev,
      shopId: found.id,
      ownerUid: found.ownerUid || '',
      sourceType: found.sourceType,
      shopName: found.name,
      sellerName: found.sourceType === 'online' ? found.name : '',
      area: found.sourceType === 'local_shop' ? found.area : 'Online',
      delivers: found.sourceType === 'local_shop' ? found.delivers : true,
    }));
  };

  const handlePreviewImport = () => {
    setImportError('');
    try {
      const rows = parseImportInput(importText);
      if (rows.length === 0) {
        setImportError('Paste CSV (header + rows) or a JSON array of products first.');
      }
      setParsedRows(rows);
    } catch {
      setImportError('Could not parse input. Check CSV columns or JSON syntax.');
      setParsedRows([]);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportText(text);
      const rows = parseImportInput(text);
      setParsedRows(rows);
      setImportError(rows.length === 0 ? 'File did not contain importable rows.' : '');
    } catch {
      setImportError('Unable to read or parse file.');
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([CSV_IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sensel-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCommitImport = async () => {
    const validPayloads = parsedRows
      .filter((r) => r.valid && r.payload)
      .map((r) => r.payload!);
    if (validPayloads.length === 0) return;
    setSaving(true);
    setImportError('');
    try {
      const res = await importProductsBatch(validPayloads, shops);
      onNotify(
        `Imported ${res.importedProducts} product(s) and created ${res.createdShops} shop(s)`,
      );
      setImportText('');
      setParsedRows([]);
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setSaving(false);
    }
  };

  if (!authReady || !user || !isAdmin) {
    return null;
  }

  const validImportCount = parsedRows.filter((r) => r.valid).length;
  const invalidImportCount = parsedRows.length - validImportCount;
  const pendingShops = shops.filter((s) => !s.approved);
  const sampleFlaggedShops = shops.filter((s) => Boolean(s.isSample));
  const sampleFlaggedProducts = products.filter((p) => Boolean(p.isSample));

  return (
    <section>
      <div className="section-head">
        <div>
          <h1 className="section-title">Admin</h1>
          <p className="section-sub">
            Signed in as <strong>{user.email}</strong> · Database:{' '}
            <code style={{ fontSize: 12.5 }}>{DATABASE_INFO.firestoreDatabaseId}</code>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={loading}
            onClick={() => void loadAdminData()}
          >
            Refresh
          </button>
          <button type="button" className="btn btn-soft" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="diagnostic-box" style={{ padding: 16 }}>
          <p style={{ margin: 0 }}>{errorMsg}</p>
        </div>
      )}

      <div className="subtabs" role="tablist" aria-label="Admin sections">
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
          aria-selected={tab === 'applications'}
          className={`subtab-btn ${tab === 'applications' ? 'active' : ''}`}
          onClick={() => setTab('applications')}
        >
          {pendingShops.length > 0 ? `Applications (${pendingShops.length})` : 'Applications'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'shops'}
          className={`subtab-btn ${tab === 'shops' ? 'active' : ''}`}
          onClick={() => setTab('shops')}
        >
          {shops.length > 0 ? `Shops (${shops.length})` : 'Shops'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'products'}
          className={`subtab-btn ${tab === 'products' ? 'active' : ''}`}
          onClick={() => setTab('products')}
        >
          {products.length > 0 ? `Products (${products.length})` : 'Products'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'affiliate'}
          className={`subtab-btn ${tab === 'affiliate' ? 'active' : ''}`}
          onClick={() => setTab('affiliate')}
        >
          {affiliateProducts.length > 0
            ? `Affiliate Products (${affiliateProducts.length})`
            : 'Affiliate Products'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          className={`subtab-btn ${tab === 'requests' ? 'active' : ''}`}
          onClick={() => setTab('requests')}
        >
          {requests.length > 0 ? `Requests (${requests.length})` : 'Requests'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'payments'}
          className={`subtab-btn ${tab === 'payments' ? 'active' : ''}`}
          onClick={() => setTab('payments')}
        >
          {payments.length > 0 ? `Payments (${payments.length})` : 'Payments'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'earnings'}
          className={`subtab-btn ${tab === 'earnings' ? 'active' : ''}`}
          onClick={() => setTab('earnings')}
        >
          Earnings
        </button>
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="stat-grid" style={{ marginBottom: 0 }}>
            <div className="stat-card">
              <div className="stat-label">Affiliate products</div>
              <div className="stat-value">{affiliateProducts.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Pending applications</div>
              <div className="stat-value">{pendingShops.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Shops</div>
              <div className="stat-value">{shops.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Shop products</div>
              <div className="stat-value">{products.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Requests</div>
              <div className="stat-value">{requests.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Payments</div>
              <div className="stat-value">{payments.length}</div>
            </div>
          </div>

          <div
            className="panel"
            style={{
              padding: 18,
              background: 'var(--bg)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 14,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>
                Anonymous activity counts
              </h3>
              <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                Recorded without personal details (no names, emails, phones, or typed search text)
              </span>
            </div>

            <div className="stat-grid" style={{ marginBottom: 0 }}>
              <div className="stat-card">
                <div className="stat-label">Searches</div>
                <div className="stat-value" style={{ color: 'var(--brand)' }}>
                  {activity ? activity.searches : loading ? '…' : '0'}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Link clicks</div>
                <div className="stat-value">
                  {activity ? activity.linkClicks : loading ? '…' : '0'}
                </div>
                {activity && activity.affiliateClicks > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                    {activity.affiliateClicks} affiliate link click(s)
                  </div>
                )}
              </div>
              <div className="stat-card">
                <div className="stat-label">Order requests</div>
                <div className="stat-value" style={{ color: 'var(--emerald)' }}>
                  {activity ? activity.orderRequests : loading ? '…' : '0'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                  Anonymous event total ({requests.length} saved record(s))
                </div>
              </div>
            </div>

            {activity &&
              (activity.topOccasions.length > 0 || activity.topAreas.length > 0) && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 14,
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: '1px solid var(--border)',
                    fontSize: 13,
                    color: 'var(--ink-muted)',
                  }}
                >
                  {activity.topOccasions.length > 0 && (
                    <div>
                      <strong style={{ color: 'var(--ink)' }}>Top searched occasions:</strong>{' '}
                      {activity.topOccasions
                        .map((item) => `${item.label} (${item.count})`)
                        .join(' · ')}
                    </div>
                  )}
                  {activity.topAreas.length > 0 && (
                    <div>
                      <strong style={{ color: 'var(--ink)' }}>Top searched areas:</strong>{' '}
                      {activity.topAreas
                        .map((item) => `${item.label} (${item.count})`)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              )}
          </div>

          {(sampleFlaggedShops.length > 0 || sampleFlaggedProducts.length > 0) && (
            <div className="panel" style={{ borderColor: 'var(--marigold-line)', background: 'var(--marigold-soft)' }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 600 }}>
                Flagged sample records (read-only)
              </h3>
              <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--ink-muted)' }}>
                These database records are marked <code>isSample: true</code>. Nothing is deleted
                automatically — review before removing.
              </p>
              {sampleFlaggedShops.length > 0 && (
                <div style={{ marginBottom: 10, fontSize: 13.5 }}>
                  <strong>Shops ({sampleFlaggedShops.length}):</strong>{' '}
                  {sampleFlaggedShops.map((s) => `${s.name} (${s.id})`).join(', ')}
                </div>
              )}
              {sampleFlaggedProducts.length > 0 && (
                <div style={{ fontSize: 13.5 }}>
                  <strong>Products ({sampleFlaggedProducts.length}):</strong>{' '}
                  {sampleFlaggedProducts.map((p) => `${p.name} (${p.id})`).join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'applications' && (
        <div className="panel">
          <div className="field-head">
            <h3 className="field-title">Pending shop applications</h3>
            <span className="field-hint">{pendingShops.length} waiting</span>
          </div>
          {pendingShops.length === 0 ? (
            <div className="empty-state" style={{ border: 'none', padding: '24px 12px' }}>
              <h4 className="empty-state-title" style={{ fontSize: 20 }}>No pending applications</h4>
              <p className="empty-state-desc">
                New shop enrolments waiting for approval will appear here.
              </p>
            </div>
          ) : (
            <div className="record-list">
              {pendingShops.map((s) => (
                <div key={s.id} className="record-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong>{s.name}</strong>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--gold)' }}>
                      Pending approval
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    {s.sourceType === 'local_shop'
                      ? `Local shop · ${s.area} · Delivers: ${s.delivers ? 'Yes' : 'No'}`
                      : 'Online seller'}
                    {s.ownerEmail ? ` · Owner: ${s.ownerEmail}` : ''}
                  </div>
                  {s.specialty && (
                    <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>{s.specialty}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                      disabled={saving}
                      onClick={() => void handleToggleShopApproved(s)}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                      onClick={() => {
                        setEditingShopId(s.id);
                        setShopDraft({
                          sourceType: s.sourceType,
                          name: s.name,
                          area: s.area,
                          city: s.city,
                          delivers: s.delivers,
                          websiteUrl: s.websiteUrl,
                          specialty: s.specialty,
                          categories: s.categories,
                          ownerUid: s.ownerUid || '',
                          ownerEmail: s.ownerEmail || '',
                          approved: Boolean(s.approved),
                          active: s.active,
                          isSample: s.isSample,
                        });
                        setShopSubTab('form');
                        setTab('shops');
                      }}
                    >
                      Edit details
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-soft"
                      style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                      disabled={saving}
                      onClick={() => void handleDeleteShop(s)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'products' && (
        <div>
          <div className="subtabs" role="tablist" aria-label="Product actions">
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
              {editingProductId ? 'Edit product' : 'Add product'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={productSubTab === 'import'}
              className={`subtab-btn ${productSubTab === 'import' ? 'active' : ''}`}
              onClick={() => setProductSubTab('import')}
            >
              Import CSV / JSON
            </button>
          </div>
          {productSubTab === 'form' && (
          <form className="panel" style={{ maxWidth: 760 }} onSubmit={handleSaveProduct}>
            <div className="field-head">
              <h3 className="field-title">
                {editingProductId ? 'Edit product' : 'Add new product'}
              </h3>
              {editingProductId && (
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                  onClick={() => {
                    setEditingProductId(null);
                    setProductDraft(emptyProductDraft());
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="segmented" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={`seg-btn ${productDraft.sourceType === 'local_shop' ? 'active-need' : ''}`}
                onClick={() =>
                  setProductDraft((prev) => ({
                    ...prev,
                    sourceType: 'local_shop',
                    productUrl: '',
                    sellerName: '',
                    isAffiliate: false,
                  }))
                }
              >
                Local Shop
              </button>
              <button
                type="button"
                className={`seg-btn ${productDraft.sourceType === 'online' ? 'active-need' : ''}`}
                onClick={() =>
                  setProductDraft((prev) => ({
                    ...prev,
                    sourceType: 'online',
                    area: 'Online',
                    delivers: true,
                  }))
                }
              >
                Online
              </button>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              {shops.length > 0 && (
                <div>
                  <label className="field-hint">Link existing shop / seller (optional)</label>
                  <select
                    className="select-input"
                    value={productDraft.shopId}
                    onChange={(e) => handleSelectLinkedShop(e.target.value)}
                  >
                    <option value="">— Enter manually —</option>
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.sourceType === 'local_shop' ? s.area : 'Online'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-hint">SKU</label>
                  <input
                    className="text-input"
                    required
                    value={productDraft.sku}
                    onChange={(e) => setProductDraft((p) => ({ ...p, sku: e.target.value }))}
                    placeholder="e.g. LOC-101"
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
                      setProductDraft((p) => ({ ...p, price: Number(e.target.value) }))
                    }
                    placeholder="45000"
                  />
                </div>
              </div>

              <div>
                <label className="field-hint">Product name</label>
                <input
                  className="text-input"
                  required
                  value={productDraft.name}
                  onChange={(e) => setProductDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Sindoor Raw-Silk Bridal Lehenga"
                />
              </div>

              {productDraft.sourceType === 'local_shop' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label className="field-hint">Shop name</label>
                      <input
                        className="text-input"
                        required
                        value={productDraft.shopName}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, shopName: e.target.value }))
                        }
                        placeholder="Zari Atelier"
                      />
                    </div>
                    <div>
                      <label className="field-hint">Area</label>
                      <input
                        className="text-input"
                        required
                        list="mumbai-area-list"
                        value={productDraft.area}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, area: e.target.value }))
                        }
                        placeholder="Bandra West"
                      />
                      <datalist id="mumbai-area-list">
                        {NEIGHBOURHOOD_AREAS.map((a) => (
                          <option key={a} value={a} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                  <label
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}
                  >
                    <input
                      type="checkbox"
                      checked={productDraft.delivers}
                      onChange={(e) =>
                        setProductDraft((p) => ({ ...p, delivers: e.target.checked }))
                      }
                    />
                    Shop delivers (Yes)
                  </label>
                </>
              ) : (
                <>
                  <div>
                    <label className="field-hint">Seller name</label>
                    <input
                      className="text-input"
                      required
                      value={productDraft.sellerName}
                      onChange={(e) =>
                        setProductDraft((p) => ({
                          ...p,
                          sellerName: e.target.value,
                          shopName: e.target.value,
                        }))
                      }
                      placeholder="Meera Online Studio"
                    />
                  </div>
                  <div>
                    <label className="field-hint">Product link (https://)</label>
                    <input
                      className="text-input"
                      type="url"
                      required
                      value={productDraft.productUrl}
                      onChange={(e) =>
                        setProductDraft((p) => ({ ...p, productUrl: e.target.value }))
                      }
                      placeholder="https://example.com/product"
                    />
                  </div>
                  <label
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(productDraft.isAffiliate)}
                      onChange={(e) =>
                        setProductDraft((p) => ({ ...p, isAffiliate: e.target.checked }))
                      }
                    />
                    Mark as affiliate link (shows &ldquo;Affiliate link&rdquo; notice to shoppers)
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
                      setProductDraft((p) => ({
                        ...p,
                        category: e.target.value as CategoryKey,
                      }))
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
                      setProductDraft((p) => ({ ...p, subtype: e.target.value }))
                    }
                    placeholder="Lehenga"
                  />
                </div>
                <div>
                  <label className="field-hint">Colour</label>
                  <select
                    className="select-input"
                    value={productDraft.color}
                    onChange={(e) =>
                      setProductDraft((p) => ({ ...p, color: e.target.value }))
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
                <div className="field-hint" style={{ marginBottom: 6 }}>
                  Occasions
                </div>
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
                <div className="field-hint" style={{ marginBottom: 6 }}>
                  Styles
                </div>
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
                    setProductDraft((p) => ({ ...p, available: e.target.checked }))
                  }
                />
                Available (in stock)
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={Boolean(productDraft.approved)}
                  onChange={(e) =>
                    setProductDraft((p) => ({ ...p, approved: e.target.checked }))
                  }
                />
                Approved for shoppers (must be both Approved and Available)
              </label>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? 'Saving…'
                  : editingProductId
                    ? 'Save Product Changes'
                    : 'Add Product'}
              </button>
            </div>
          </form>
          )}

          {productSubTab === 'list' && (
          <div className="panel">
            <div className="field-head">
              <h3 className="field-title">Published &amp; draft products</h3>
              <span className="field-hint">{filteredProducts.length} shown</span>
            </div>
            <input
              className="text-input"
              placeholder="Filter products..."
              style={{ marginBottom: 14 }}
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
            />
            {loading ? (
              <p style={{ color: 'var(--ink-muted)' }}>Loading catalog…</p>
            ) : filteredProducts.length === 0 ? (
              <p style={{ color: 'var(--ink-muted)' }}>
                No products saved in this database yet. Add one on the left or use Import CSV /
                JSON.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredProducts.map((p) => {
                  const safeUrl =
                    p.sourceType === 'online' ? getSafeProductUrl(p.productUrl) : null;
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
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          alignItems: 'baseline',
                        }}
                      >
                        <strong>{p.name}</strong>
                        <strong className="tabular-nums" style={{ color: 'var(--brand)' }}>
                          {formatINR(p.price)}
                        </strong>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                        {p.sourceType === 'local_shop'
                          ? `Local shop · ${p.shopName} · ${p.area} · Delivers: ${p.delivers ? 'Yes' : 'No'}`
                          : `Online · ${p.sellerName || p.shopName}${p.isAffiliate ? ' · Affiliate link' : ''}`}
                        {!p.available && (
                          <>
                            {' · '}
                            <strong style={{ color: 'var(--danger)' }}>Sold out</strong>
                          </>
                        )}
                        {p.available && p.ownerUid && getProductConfirmationInfo(p).isStale && (
                          <>
                            {' · '}
                            <strong style={{ color: 'var(--danger)' }}>Hidden (unconfirmed &gt;14d)</strong>
                          </>
                        )}
                        {safeUrl && (
                          <>
                            {' · '}
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--brand)' }}
                            >
                              link
                            </a>
                          </>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          onClick={() => {
                            setEditingProductId(p.id);
                            setProductDraft({
                              sku: p.sku,
                              sourceType: p.sourceType,
                              shopId: p.shopId,
                              ownerUid: p.ownerUid || '',
                              shopName: p.shopName,
                              area: p.area,
                              delivers: p.delivers,
                              sellerName: p.sellerName || (p.sourceType === 'online' ? p.shopName : ''),
                              productUrl: p.productUrl,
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
                              isSample: p.isSample,
                            });
                            setProductSubTab('form');
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={`btn ${p.approved ? 'btn-emerald-soft' : 'btn-soft'}`}
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          disabled={saving}
                          onClick={() => void handleToggleProductApproved(p)}
                        >
                          {p.approved ? 'Approved' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          className={`btn ${p.available ? 'btn-emerald-soft' : 'btn-soft'}`}
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          disabled={saving}
                          onClick={() => void handleToggleProductAvailable(p)}
                        >
                          {p.available ? 'Available' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-soft"
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                          disabled={saving}
                          onClick={() => void handleDeleteProduct(p)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {productSubTab === 'import' && (
            <div className="panel">
              <div className="field-head">
                <h3 className="field-title">Bulk import products &amp; shops (CSV or JSON)</h3>
                <button type="button" className="btn btn-outline" onClick={handleDownloadTemplate}>
                  Download CSV Template
                </button>
              </div>

              <p style={{ color: 'var(--ink-muted)', fontSize: 14, marginTop: 0 }}>
                Each row must set <code>sourceType</code> to either <code>local_shop</code> (requires{' '}
                <code>shopName</code>, <code>area</code>, <code>delivers</code> yes/no) or{' '}
                <code>online</code> (requires <code>sellerName</code>, <code>productUrl</code> starting
                with <code>https://</code>). Matching shops are created automatically.
              </p>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={(e) => void handleImportFile(e)}
                />
              </div>

              <textarea
                className="text-input"
                rows={8}
                style={{ fontFamily: 'monospace', fontSize: 12.5, width: '100%' }}
                placeholder={CSV_IMPORT_TEMPLATE}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />

              <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline" onClick={handlePreviewImport}>
                  Validate &amp; Preview
                </button>
                {validImportCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saving}
                    onClick={() => void handleCommitImport()}
                  >
                    {saving ? 'Importing…' : `Import ${validImportCount} Valid Product(s)`}
                  </button>
                )}
              </div>

              {importError && (
                <p style={{ color: 'var(--danger)', fontSize: 13.5, marginTop: 12 }}>{importError}</p>
              )}

              {parsedRows.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div className="meta-line" style={{ marginBottom: 10 }}>
                    <strong style={{ color: 'var(--emerald)' }}>{validImportCount} valid</strong>
                    <span aria-hidden="true">·</span>
                    <strong style={{ color: invalidImportCount > 0 ? 'var(--danger)' : 'var(--ink-muted)' }}>
                      {invalidImportCount} invalid
                    </strong>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                          <th style={{ padding: '8px 6px' }}>Row</th>
                          <th style={{ padding: '8px 6px' }}>Name</th>
                          <th style={{ padding: '8px 6px' }}>Source</th>
                          <th style={{ padding: '8px 6px' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedRows.map((row) => (
                          <tr key={row.rowNumber} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '8px 6px' }}>{row.rowNumber}</td>
                            <td style={{ padding: '8px 6px' }}>{row.rawName}</td>
                            <td style={{ padding: '8px 6px' }}>
                              {row.payload
                                ? row.payload.sourceType === 'local_shop'
                                  ? `Local shop · ${row.payload.area} · Delivers: ${row.payload.delivers ? 'Yes' : 'No'}`
                                  : `Online · ${row.payload.sellerName}`
                                : '—'}
                            </td>
                            <td
                              style={{
                                padding: '8px 6px',
                                color: row.valid ? 'var(--emerald)' : 'var(--danger)',
                                fontWeight: 600,
                              }}
                            >
                              {row.valid ? 'Ready' : row.error}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'shops' && (
        <div>
          <div className="subtabs" role="tablist" aria-label="Shop views">
            <button
              type="button"
              role="tab"
              aria-selected={shopSubTab === 'list'}
              className={`subtab-btn ${shopSubTab === 'list' ? 'active' : ''}`}
              onClick={() => setShopSubTab('list')}
            >
              {shops.length > 0 ? `All shops (${shops.length})` : 'All shops'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={shopSubTab === 'form'}
              className={`subtab-btn ${shopSubTab === 'form' ? 'active' : ''}`}
              onClick={() => setShopSubTab('form')}
            >
              {editingShopId ? 'Edit shop' : 'Add shop'}
            </button>
          </div>
          {shopSubTab === 'form' && (
          <form className="panel" style={{ maxWidth: 760 }} onSubmit={handleSaveShop}>
            <div className="field-head">
              <h3 className="field-title">
                {editingShopId ? 'Edit shop / seller' : 'Add local shop or online seller'}
              </h3>
              {editingShopId && (
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                  onClick={() => {
                    setEditingShopId(null);
                    setShopDraft(emptyShopDraft());
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="segmented" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={`seg-btn ${shopDraft.sourceType === 'local_shop' ? 'active-need' : ''}`}
                onClick={() =>
                  setShopDraft((prev) => ({
                    ...prev,
                    sourceType: 'local_shop',
                    websiteUrl: '',
                  }))
                }
              >
                Local Shop
              </button>
              <button
                type="button"
                className={`seg-btn ${shopDraft.sourceType === 'online' ? 'active-need' : ''}`}
                onClick={() =>
                  setShopDraft((prev) => ({
                    ...prev,
                    sourceType: 'online',
                    area: 'Online',
                    delivers: true,
                  }))
                }
              >
                Online Seller
              </button>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="field-hint">
                  {shopDraft.sourceType === 'local_shop' ? 'Shop name' : 'Seller name'}
                </label>
                <input
                  className="text-input"
                  required
                  value={shopDraft.name}
                  onChange={(e) => setShopDraft((s) => ({ ...s, name: e.target.value }))}
                  placeholder={
                    shopDraft.sourceType === 'local_shop'
                      ? 'Zari Atelier'
                      : 'Meera Online Studio'
                  }
                />
              </div>

              {shopDraft.sourceType === 'local_shop' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label className="field-hint">Area</label>
                      <input
                        className="text-input"
                        required
                        list="mumbai-area-list-shops"
                        value={shopDraft.area}
                        onChange={(e) => setShopDraft((s) => ({ ...s, area: e.target.value }))}
                      />
                      <datalist id="mumbai-area-list-shops">
                        {NEIGHBOURHOOD_AREAS.map((a) => (
                          <option key={a} value={a} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="field-hint">City</label>
                      <input
                        className="text-input"
                        value={shopDraft.city}
                        onChange={(e) => setShopDraft((s) => ({ ...s, city: e.target.value }))}
                      />
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={shopDraft.delivers}
                      onChange={(e) =>
                        setShopDraft((s) => ({ ...s, delivers: e.target.checked }))
                      }
                    />
                    Shop delivers (Yes)
                  </label>
                </>
              ) : (
                <div>
                  <label className="field-hint">Website URL (optional, https://)</label>
                  <input
                    className="text-input"
                    type="url"
                    value={shopDraft.websiteUrl}
                    onChange={(e) =>
                      setShopDraft((s) => ({ ...s, websiteUrl: e.target.value }))
                    }
                    placeholder="https://example.com"
                  />
                </div>
              )}

              <div>
                <label className="field-hint">Specialty</label>
                <input
                  className="text-input"
                  value={shopDraft.specialty}
                  onChange={(e) =>
                    setShopDraft((s) => ({ ...s, specialty: e.target.value }))
                  }
                  placeholder="Bridal lehengas, sarees, and festive sets"
                />
              </div>

              <div>
                <div className="field-hint" style={{ marginBottom: 6 }}>
                  Categories carried
                </div>
                <div className="option-group">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      className={`opt-btn ${shopDraft.categories.includes(c.key) ? 'selected-soft' : ''}`}
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                      onClick={() => toggleShopCategory(c.key)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-hint">Shopkeeper Email (optional)</label>
                  <input
                    className="text-input"
                    type="email"
                    value={shopDraft.ownerEmail || ''}
                    onChange={(e) =>
                      setShopDraft((s) => ({ ...s, ownerEmail: e.target.value }))
                    }
                    placeholder="owner@shop.com"
                  />
                </div>
                <div>
                  <label className="field-hint">Shopkeeper UID (optional)</label>
                  <input
                    className="text-input"
                    value={shopDraft.ownerUid || ''}
                    onChange={(e) =>
                      setShopDraft((s) => ({ ...s, ownerUid: e.target.value }))
                    }
                    placeholder="Firebase Auth UID"
                  />
                </div>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={Boolean(shopDraft.approved)}
                  onChange={(e) => setShopDraft((s) => ({ ...s, approved: e.target.checked }))}
                />
                Approved shopkeeper
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={shopDraft.active}
                  onChange={(e) => setShopDraft((s) => ({ ...s, active: e.target.checked }))}
                />
                Visible to shoppers (active)
              </label>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? 'Saving…'
                  : editingShopId
                    ? 'Save Shop Changes'
                    : 'Add Shop / Seller'}
              </button>
            </div>
          </form>
          )}

          {shopSubTab === 'list' && (
          <div className="panel">
            <div className="field-head">
              <h3 className="field-title">Saved shops &amp; sellers</h3>
              <span className="field-hint">{shops.length} total</span>
            </div>
            {shops.length === 0 ? (
              <p style={{ color: 'var(--ink-muted)' }}>No shops saved yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {shops.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 4,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <strong>{s.name}</strong>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      {s.sourceType === 'local_shop'
                        ? `Local shop · ${s.area} · Delivers: ${s.delivers ? 'Yes' : 'No'}`
                        : 'Online seller'}{' '}
                      · <strong style={{ color: s.approved ? 'var(--emerald)' : 'var(--gold)' }}>{s.approved ? 'Approved' : 'Pending'}</strong>
                      {' · '}{s.active ? 'Active' : 'Hidden'}
                    </div>
                    {(s.ownerEmail || s.ownerUid) && (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Owner: {s.ownerEmail || '—'} {s.ownerUid ? `(${s.ownerUid})` : ''}
                      </div>
                    )}
                    {s.ownerUid && (() => {
                      const sub = adminBilling?.subscriptions.find((x) => x.shopId === s.id);
                      const meta = getBillingStatusMeta(sub?.status || 'awaiting_autopay');
                      return (
                        <div style={{ fontSize: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 2 }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontWeight: 700,
                              color: meta.color,
                              background: meta.bg,
                            }}
                          >
                            Billing: {meta.label}
                          </span>
                          {sub?.trialEndsAt && (
                            <span style={{ color: 'var(--ink-muted)' }}>
                              Trial ends {formatBillingDate(sub.trialEndsAt)}
                            </span>
                          )}
                          {sub?.trialUsed && !sub.trialEndsAt && (
                            <span style={{ color: 'var(--ink-muted)' }}>Trial used</span>
                          )}
                        </div>
                      );
                    })()}
                    <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        onClick={() => {
                          setEditingShopId(s.id);
                          setShopDraft({
                            sourceType: s.sourceType,
                            name: s.name,
                            area: s.area,
                            city: s.city,
                            delivers: s.delivers,
                            websiteUrl: s.websiteUrl,
                            specialty: s.specialty,
                            categories: s.categories,
                            ownerUid: s.ownerUid || '',
                            ownerEmail: s.ownerEmail || '',
                            approved: Boolean(s.approved),
                            active: s.active,
                            isSample: s.isSample,
                          });
                          setShopSubTab('form');
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={`btn ${s.approved ? 'btn-emerald-soft' : 'btn-soft'}`}
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        disabled={saving}
                        onClick={() => void handleToggleShopApproved(s)}
                      >
                        {s.approved ? 'Approved' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-soft"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        disabled={saving}
                        onClick={() => void handleDeleteShop(s)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div className="panel">
          <div className="field-head">
            <h3 className="field-title">All local shop item requests</h3>
            <span className="field-hint">
              {requests.filter((r) => requestFilter === 'all' || r.status === requestFilter).length}{' '}
              shown · No online payments taken
            </span>
          </div>

          <div className="option-group" style={{ marginBottom: 18 }}>
            <button
              type="button"
              className={`opt-btn ${requestFilter === 'all' ? 'selected-soft' : ''}`}
              style={{ minHeight: 36, padding: '5px 12px', fontSize: 13 }}
              onClick={() => setRequestFilter('all')}
            >
              All ({requests.length})
            </button>
            {ITEM_REQUEST_STATUSES.map((st) => {
              const count = requests.filter((r) => r.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  className={`opt-btn ${requestFilter === st ? 'selected-soft' : ''}`}
                  style={{ minHeight: 36, padding: '5px 12px', fontSize: 13 }}
                  onClick={() => setRequestFilter(st)}
                >
                  {getStatusLabel(st)} ({count})
                </button>
              );
            })}
          </div>

          {loading ? (
            <p style={{ color: 'var(--ink-muted)' }}>Loading requests…</p>
          ) : requests.filter((r) => requestFilter === 'all' || r.status === requestFilter)
              .length === 0 ? (
            <p style={{ color: 'var(--ink-muted)' }}>
              No item requests match this filter yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {requests
                .filter((r) => requestFilter === 'all' || r.status === requestFilter)
                .map((r) => {
                  const draft = requestDrafts[r.id] || {
                    status: r.status,
                    adminNote: r.adminNote,
                  };
                  const createdLabel = getTimeMs(r.createdAt)
                    ? new Date(getTimeMs(r.createdAt)).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—';
                  return (
                    <div
                      key={r.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        padding: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 16 }}>{r.productName}</strong>
                          <span style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginLeft: 8 }}>
                            {r.productSku}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
                          <strong className="tabular-nums">{formatINR(r.productPrice)}</strong>
                          <strong
                            style={{
                              fontSize: 12.5,
                              textTransform: 'uppercase',
                              color: getStatusColor(r.status),
                            }}
                          >
                            {getStatusLabel(r.status)}
                          </strong>
                        </div>
                      </div>

                      <div className="meta-line" style={{ fontSize: 12.5 }}>
                        <span>
                          Shop: <strong>{r.shopName}</strong> ({r.area})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Delivers: {r.shopDelivers ? 'Yes' : 'No'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Submitted: {createdLabel}</span>
                      </div>

                      <div
                        style={{
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          padding: '10px 12px',
                          fontSize: 13.5,
                          display: 'grid',
                          gap: 4,
                        }}
                      >
                        <div>
                          <strong>Shopper:</strong> {r.customerName} ({r.userEmail})
                        </div>
                        <div>
                          <strong>Phone:</strong> {r.phone}
                        </div>
                        <div>
                          <strong>Address:</strong> {r.address}
                        </div>
                        <div>
                          <strong>Consent:</strong> {r.consentGiven ? 'Yes' : 'No'}
                        </div>
                        {r.notes && (
                          <div>
                            <strong>Shopper note:</strong> {r.notes}
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 10,
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          marginTop: 4,
                        }}
                      >
                        <select
                          aria-label={`Status for ${r.productName}`}
                          className="select-input"
                          style={{ width: 170, minHeight: 38, padding: '6px 10px' }}
                          value={draft.status}
                          onChange={(e) =>
                            setRequestDrafts((prev) => ({
                              ...prev,
                              [r.id]: {
                                ...draft,
                                status: e.target.value as ItemRequestStatus,
                              },
                            }))
                          }
                        >
                          {ITEM_REQUEST_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {getStatusLabel(st)}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          className="text-input"
                          style={{ flex: 1, minWidth: 200, minHeight: 38, padding: '6px 10px' }}
                          maxLength={MAX_NOTE_LEN}
                          placeholder="Optional phone confirmation / delivery note for shopper..."
                          value={draft.adminNote}
                          onChange={(e) =>
                            setRequestDrafts((prev) => ({
                              ...prev,
                              [r.id]: { ...draft, adminNote: e.target.value },
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 38, padding: '6px 14px', fontSize: 13 }}
                          disabled={saving}
                          onClick={() => {
                            void (async () => {
                              setSaving(true);
                              setErrorMsg('');
                              try {
                                await updateItemRequestStatusAdmin(
                                  r.id,
                                  draft.status,
                                  draft.adminNote,
                                );
                                onNotify(`Updated request status to ${getStatusLabel(draft.status)}`);
                                await loadAdminData();
                              } catch (err) {
                                setErrorMsg(
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to update request status.',
                                );
                              } finally {
                                setSaving(false);
                              }
                            })();
                          }}
                        >
                          Save Status
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="panel">
            <div className="field-head">
              <div>
                <div className="hero-kicker" style={{ marginBottom: 2 }}>
                  Razorpay Subscriptions · TEST Mode
                </div>
                <h3 className="field-title" style={{ margin: 0 }}>
                  Shop AutoPay &amp; trial statuses
                </h3>
              </div>
              <span className="field-hint">
                {adminBilling?.configured
                  ? `Rs ${adminBilling.monthlyAmount}/mo${adminBilling.gstPercent > 0 ? ` + ${adminBilling.gstPercent}% GST` : ''} · Webhook verified`
                  : 'Razorpay TEST keys not configured'}
              </span>
            </div>

            {shops.filter((s) => Boolean(s.ownerUid)).length === 0 ? (
              <p style={{ color: 'var(--ink-muted)', margin: 0 }}>
                No enrolled shopkeeper shops yet.
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '8px 6px' }}>Shop</th>
                      <th style={{ padding: '8px 6px' }}>Approval</th>
                      <th style={{ padding: '8px 6px' }}>Billing status</th>
                      <th style={{ padding: '8px 6px' }}>Trial / Access</th>
                      <th style={{ padding: '8px 6px' }}>First charge</th>
                      <th style={{ padding: '8px 6px' }}>Visible?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shops
                      .filter((s) => Boolean(s.ownerUid))
                      .map((s) => {
                        const sub = adminBilling?.subscriptions.find((x) => x.shopId === s.id);
                        const meta = getBillingStatusMeta(sub?.status || 'awaiting_autopay');
                        return (
                          <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '8px 6px' }}>
                              <strong>{s.name}</strong>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                {sub?.razorpaySubscriptionId || 'No subscription yet'}
                              </div>
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              {s.approved ? 'Approved' : 'Pending'}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  fontWeight: 700,
                                  fontSize: 12,
                                  color: meta.color,
                                  background: meta.bg,
                                }}
                              >
                                {meta.label}
                              </span>
                              {sub?.cancelPending && (
                                <div style={{ fontSize: 11.5, color: 'var(--gold)' }}>
                                  Cancel pending webhook
                                </div>
                              )}
                              {sub?.noChargeAfterTrial && (
                                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                  No Rs 999 charge
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              {sub?.accessUntil
                                ? `Until ${formatBillingDate(sub.accessUntil)}`
                                : sub?.trialEndsAt
                                  ? formatBillingDate(sub.trialEndsAt)
                                  : sub?.trialUsed
                                    ? 'Trial used'
                                    : 'Eligible (7 days)'}
                            </td>
                            <td style={{ padding: '8px 6px' }}>
                              {formatBillingDate(sub?.scheduledFirstChargeAt)}
                            </td>
                            <td
                              style={{
                                padding: '8px 6px',
                                fontWeight: 700,
                                color: s.approved && sub?.live ? 'var(--emerald)' : 'var(--danger)',
                              }}
                            >
                              {s.approved && sub?.live ? 'Live' : 'Hidden'}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            {adminBilling && adminBilling.recentEvents.length > 0 && (
              <div style={{ marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>
                  Recent signature-verified webhooks
                </h4>
                <div style={{ display: 'grid', gap: 6 }}>
                  {adminBilling.recentEvents.slice(0, 12).map((ev) => (
                    <div
                      key={ev.eventId}
                      style={{
                        fontSize: 12.5,
                        color: 'var(--ink-muted)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        <strong style={{ color: 'var(--ink)' }}>{ev.event}</strong> ({ev.shopId}) —{' '}
                        {ev.summary}
                      </span>
                      <span>{formatBillingDate(ev.receivedAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="subtabs" role="tablist" aria-label="Payment actions">
              <button
                type="button"
                role="tab"
                aria-selected={paymentSubTab === 'list'}
                className={`subtab-btn ${paymentSubTab === 'list' ? 'active' : ''}`}
                onClick={() => setPaymentSubTab('list')}
              >
                {payments.length > 0 ? `All payments (${payments.length})` : 'All payments'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={paymentSubTab === 'form'}
                className={`subtab-btn ${paymentSubTab === 'form' ? 'active' : ''}`}
                onClick={() => setPaymentSubTab('form')}
              >
                {editingPaymentId ? 'Edit payment' : 'Record payment'}
              </button>
            </div>
          {paymentSubTab === 'form' && (
          <form
            className="panel"
            style={{ maxWidth: 680, display: 'grid', gap: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                setErrorMsg('');
                const check = validatePaymentDraft(paymentDraft);
                if (!check.ok) {
                  setErrorMsg(check.error);
                  return;
                }
                setSaving(true);
                try {
                  await savePaymentAdmin(editingPaymentId, check.data);
                  onNotify(editingPaymentId ? 'Payment updated' : 'Payment recorded');
                  setEditingPaymentId(null);
                  setPaymentDraft(emptyPaymentDraft());
                  setPaymentSubTab('list');
                  await loadAdminData();
                } catch (err) {
                  setErrorMsg(
                    err instanceof Error ? err.message : 'Failed to save payment.',
                  );
                } finally {
                  setSaving(false);
                }
              })();
            }}
          >
            <div className="field-head">
              <h3 className="field-title">
                {editingPaymentId ? 'Edit payment' : 'Record shopkeeper payment'}
              </h3>
              {editingPaymentId && (
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                  onClick={() => {
                    setEditingPaymentId(null);
                    setPaymentDraft(emptyPaymentDraft());
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div>
              <label className="field-hint">Shop *</label>
              <select
                className="select-input"
                required
                value={paymentDraft.shopId}
                onChange={(e) => {
                  const found = shops.find((s) => s.id === e.target.value);
                  setPaymentDraft((prev) => ({
                    ...prev,
                    shopId: e.target.value,
                    shopName: found?.name || '',
                    shopOwnerUid: found?.ownerUid || '',
                  }));
                }}
              >
                <option value="">— Select shop —</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.ownerEmail || s.area})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-hint">Amount (INR) *</label>
                <input
                  className="text-input tabular-nums"
                  type="number"
                  min={1}
                  required
                  value={paymentDraft.amount || ''}
                  onChange={(e) =>
                    setPaymentDraft((p) => ({ ...p, amount: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <label className="field-hint">Status</label>
                <select
                  className="select-input"
                  value={paymentDraft.status}
                  onChange={(e) =>
                    setPaymentDraft((p) => ({
                      ...p,
                      status: e.target.value as PaymentStatus,
                    }))
                  }
                >
                  {PAYMENT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-hint">Method</label>
                <select
                  className="select-input"
                  value={paymentDraft.method}
                  onChange={(e) =>
                    setPaymentDraft((p) => ({
                      ...p,
                      method: e.target.value as PaymentMethod,
                    }))
                  }
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-hint">Reference / UTR (optional)</label>
                <input
                  className="text-input"
                  value={paymentDraft.reference}
                  onChange={(e) =>
                    setPaymentDraft((p) => ({ ...p, reference: e.target.value }))
                  }
                />
              </div>
            </div>

            <div>
              <label className="field-hint">Notes (optional)</label>
              <input
                className="text-input"
                maxLength={MAX_NOTE_LEN}
                value={paymentDraft.notes}
                onChange={(e) =>
                  setPaymentDraft((p) => ({ ...p, notes: e.target.value }))
                }
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingPaymentId ? 'Save Payment' : 'Record Payment'}
            </button>
          </form>
          )}

          {paymentSubTab === 'list' && (
          <div className="panel">
            <div className="field-head">
              <h3 className="field-title">All payment records</h3>
              <span className="field-hint">{payments.length} total</span>
            </div>
            {payments.length === 0 ? (
              <p style={{ color: 'var(--ink-muted)' }}>No payments recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {payments.map((pay) => (
                  <div
                    key={pay.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 4,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{pay.shopName}</strong>
                      <strong className="tabular-nums" style={{ color: 'var(--brand)' }}>
                        {formatINR(pay.amount)}
                      </strong>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      {pay.status.toUpperCase()} · {pay.method.replace('_', ' ')}
                      {pay.reference ? ` · Ref: ${pay.reference}` : ''}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        onClick={() => {
                          setEditingPaymentId(pay.id);
                          setPaymentDraft({
                            shopId: pay.shopId,
                            shopName: pay.shopName,
                            shopOwnerUid: pay.shopOwnerUid,
                            requestId: pay.requestId,
                            amount: pay.amount,
                            status: pay.status,
                            method: pay.method,
                            reference: pay.reference,
                            notes: pay.notes,
                          });
                          setPaymentSubTab('form');
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-soft"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                        disabled={saving}
                        onClick={() => {
                          void (async () => {
                            setSaving(true);
                            try {
                              await deletePaymentAdmin(pay.id);
                              onNotify('Payment deleted');
                              await loadAdminData();
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to delete payment.',
                              );
                            } finally {
                              setSaving(false);
                            }
                          })();
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>
        </div>
      )}

      {tab === 'affiliate' && (
        <AdminAffiliatePanel
          items={affiliateProducts}
          loading={loading}
          onChanged={async () => {
            await loadAdminData();
            onCatalogChanged();
          }}
          onNotify={onNotify}
        />
      )}

      {tab === 'earnings' && (
        <AdminEarningsPanel
          affiliateProducts={affiliateProducts}
          clicks={clicks}
          earnings={earnings}
          loading={loading}
          onChanged={loadAdminData}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
