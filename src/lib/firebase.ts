import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AffiliateBudgetBand,
  AffiliateClickRecord,
  AffiliateEarningRecord,
  AffiliateProductRecord,
  AnalyticsEventInput,
  AnalyticsSummary,
  CategoryKey,
  FirestoreErrorInfo,
  ItemRequestRecord,
  ItemRequestStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ProductRecord,
  SellerRecord,
} from '../types';
import { OperationType } from '../types';
import {
  ALLOWED_AFFILIATE_BUDGET_BANDS,
  MAX_NOTE_LEN,
  getTodayDateString,
  makeUniqueDocId,
  sanitizeAnalyticsPayload,
  slugifyDocId,
  type ValidatedAffiliateProductPayload,
  type ValidatedEarningPayload,
  type ValidatedItemRequestInput,
  type ValidatedPaymentPayload,
  type ValidatedProductPayload,
  type ValidatedShopPayload,
} from './validation';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const DATABASE_INFO = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
};

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type ServerUserRole = 'guest' | 'user' | 'admin';

export async function fetchUserRoleFromServer(user: User | null): Promise<ServerUserRole> {
  if (!user) return 'guest';
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/role', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      cache: 'no-store',
    });
    if (!res.ok) return 'user';
    const data = (await res.json()) as { role?: string };
    if (data.role === 'admin') return 'admin';
    return 'user';
  } catch {
    return 'user';
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function mapShopDoc(id: string, data: Record<string, unknown>): SellerRecord {
  const sourceType = data.sourceType === 'online' ? 'online' : 'local_shop';
  return {
    id,
    sourceType,
    name: String(data.name || ''),
    area: String(data.area || (sourceType === 'online' ? 'Online' : '')),
    city: String(data.city || 'Mumbai'),
    delivers: typeof data.delivers === 'boolean' ? data.delivers : sourceType === 'online',
    websiteUrl: String(data.websiteUrl || ''),
    specialty: String(data.specialty || ''),
    categories: Array.isArray(data.categories)
      ? (data.categories.filter(Boolean) as CategoryKey[])
      : [],
    ownerUid: String(data.ownerUid || ''),
    ownerEmail: String(data.ownerEmail || ''),
    approved: Boolean(data.approved),
    active: Boolean(data.active),
    isSample: Boolean(data.isSample),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapProductDoc(id: string, data: Record<string, unknown>): ProductRecord {
  const sourceType = data.sourceType === 'online' ? 'online' : 'local_shop';
  const shopName = String(data.shopName || data.sellerName || '');
  return {
    id,
    sku: String(data.sku || ''),
    sourceType,
    shopId: String(data.shopId || ''),
    ownerUid: String(data.ownerUid || ''),
    shopName,
    area: String(data.area || (sourceType === 'online' ? 'Online' : '')),
    delivers: typeof data.delivers === 'boolean' ? data.delivers : sourceType === 'online',
    sellerName: String(data.sellerName || (sourceType === 'online' ? shopName : '')),
    productUrl: String(data.productUrl || ''),
    isAffiliate: Boolean(data.isAffiliate),
    category: (['outfit', 'jewellery', 'footwear', 'bag'].includes(String(data.category))
      ? String(data.category)
      : 'outfit') as CategoryKey,
    subtype: String(data.subtype || ''),
    name: String(data.name || ''),
    price: Number(data.price || 0),
    color: String(data.color || ''),
    occasions: Array.isArray(data.occasions) ? data.occasions.map(String) : [],
    styles: Array.isArray(data.styles) ? data.styles.map(String) : [],
    available: Boolean(data.available),
    approved: Boolean(data.approved),
    isSample: Boolean(data.isSample),
    lastConfirmedAt: data.lastConfirmedAt,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export const PRODUCT_CONFIRM_DAYS = 14;
export const PRODUCT_CONFIRM_MS = PRODUCT_CONFIRM_DAYS * 24 * 60 * 60 * 1000;

export interface ProductConfirmationInfo {
  confirmedMs: number;
  ageDays: number;
  daysLeft: number;
  isStale: boolean;
  isExpiringSoon: boolean;
}

export function getProductConfirmationInfo(
  p: Pick<ProductRecord, 'ownerUid' | 'isSample' | 'lastConfirmedAt' | 'updatedAt' | 'createdAt'>,
  nowMs = Date.now(),
): ProductConfirmationInfo {
  const confirmedMs =
    getTimeMs(p.lastConfirmedAt) || getTimeMs(p.updatedAt) || getTimeMs(p.createdAt);
  if (!p.ownerUid || p.isSample) {
    return {
      confirmedMs,
      ageDays: 0,
      daysLeft: PRODUCT_CONFIRM_DAYS,
      isStale: false,
      isExpiringSoon: false,
    };
  }
  if (!confirmedMs) {
    return {
      confirmedMs: 0,
      ageDays: PRODUCT_CONFIRM_DAYS + 1,
      daysLeft: 0,
      isStale: true,
      isExpiringSoon: false,
    };
  }
  const elapsedMs = Math.max(0, nowMs - confirmedMs);
  const ageDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
  const isStale = elapsedMs > PRODUCT_CONFIRM_MS;
  const daysLeft = isStale ? 0 : Math.max(0, Math.ceil((PRODUCT_CONFIRM_MS - elapsedMs) / (24 * 60 * 60 * 1000)));
  const isExpiringSoon = !isStale && daysLeft <= 3;
  return { confirmedMs, ageDays, daysLeft, isStale, isExpiringSoon };
}

// Public read for shoppers (strictly matches rules: approved == true && available/active == true)
export async function fetchPublicCatalog(): Promise<{
  products: ProductRecord[];
  shops: SellerRecord[];
}> {
  const [productsSnap, shopsSnap] = await Promise.all([
    (async () => {
      try {
        return await getDocs(
          query(
            collection(db, 'products'),
            where('approved', '==', true),
            where('available', '==', true),
            limit(300),
          ),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'products');
      }
    })(),
    (async () => {
      try {
        return await getDocs(
          query(
            collection(db, 'shops'),
            where('approved', '==', true),
            where('active', '==', true),
            limit(100),
          ),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'shops');
      }
    })(),
  ]);

  return {
    products: productsSnap.docs.map((d) => mapProductDoc(d.id, d.data())),
    shops: shopsSnap.docs.map((d) => mapShopDoc(d.id, d.data())),
  };
}

// Admin read (sees unavailable products and inactive shops as well)
export async function fetchAdminCatalog(): Promise<{
  products: ProductRecord[];
  shops: SellerRecord[];
}> {
  const [productsSnap, shopsSnap] = await Promise.all([
    (async () => {
      try {
        return await getDocs(query(collection(db, 'products'), limit(500)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'products');
      }
    })(),
    (async () => {
      try {
        return await getDocs(query(collection(db, 'shops'), limit(200)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'shops');
      }
    })(),
  ]);

  return {
    products: productsSnap.docs.map((d) => mapProductDoc(d.id, d.data())),
    shops: shopsSnap.docs.map((d) => mapShopDoc(d.id, d.data())),
  };
}

export async function saveShopDoc(
  existingId: string | null,
  payload: ValidatedShopPayload,
): Promise<string> {
  const id = existingId || makeUniqueDocId(payload.sourceType === 'online' ? 'onl' : 'shp', payload.name);
  const path = `shops/${id}`;
  try {
    if (existingId) {
      await setDoc(
        doc(db, 'shops', id),
        {
          ...payload,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(doc(db, 'shops', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteShopDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shops', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shops/${id}`);
  }
}

export async function saveProductDoc(
  existingId: string | null,
  payload: ValidatedProductPayload,
): Promise<string> {
  const id = existingId || makeUniqueDocId('prd', payload.sku || payload.name);
  const path = `products/${id}`;
  try {
    if (existingId) {
      await setDoc(
        doc(db, 'products', id),
        {
          ...payload,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(doc(db, 'products', id), {
        ...payload,
        lastConfirmedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProductDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
  }
}

export async function importProductsBatch(
  rows: ValidatedProductPayload[],
  existingShops: SellerRecord[],
): Promise<{ importedProducts: number; createdShops: number }> {
  const knownByName = new Map<string, SellerRecord>();
  existingShops.forEach((s) => {
    knownByName.set(`${s.sourceType}:${s.name.toLowerCase()}`, s);
  });

  const shopsToCreate = new Map<string, ValidatedShopPayload>();
  const resolvedRows: ValidatedProductPayload[] = rows.map((row) => {
    const key = `${row.sourceType}:${(row.sourceType === 'online' ? row.sellerName : row.shopName).toLowerCase()}`;
    const existing = knownByName.get(key);
    if (existing) {
      return { ...row, shopId: existing.id };
    }
    const shopId = slugifyDocId(row.sourceType === 'online' ? 'onl' : 'shp', row.shopName);
    if (!shopsToCreate.has(shopId)) {
      shopsToCreate.set(shopId, {
        sourceType: row.sourceType,
        name: row.sourceType === 'online' ? row.sellerName : row.shopName,
        area: row.sourceType === 'local_shop' ? row.area : 'Online',
        city: row.sourceType === 'local_shop' ? 'Mumbai' : '',
        delivers: row.sourceType === 'local_shop' ? row.delivers : true,
        websiteUrl: '',
        specialty: 'Added via catalog import',
        categories: [row.category],
        ownerUid: '',
        ownerEmail: '',
        approved: true,
        active: true,
        isSample: row.isSample,
      });
    }
    return { ...row, shopId };
  });

  let createdShops = 0;
  let importedProducts = 0;

  try {
    const shopEntries = Array.from(shopsToCreate.entries());
    for (let i = 0; i < shopEntries.length; i += 400) {
      const batch = writeBatch(db);
      for (const [shopId, shopData] of shopEntries.slice(i, i + 400)) {
        batch.set(doc(db, 'shops', shopId), {
          ...shopData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdShops += 1;
      }
      await batch.commit();
    }

    for (let i = 0; i < resolvedRows.length; i += 400) {
      const batch = writeBatch(db);
      for (const row of resolvedRows.slice(i, i + 400)) {
        const prodId = slugifyDocId('prd', row.sku);
        batch.set(doc(db, 'products', prodId), {
          ...row,
          approved: true,
          ownerUid: row.ownerUid || '',
          lastConfirmedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedProducts += 1;
      }
      await batch.commit();
    }
    return { importedProducts, createdShops };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

function mapItemRequestDoc(
  id: string,
  data: Record<string, unknown>,
): ItemRequestRecord {
  const validStatuses: ItemRequestStatus[] = [
    'new',
    'confirmed',
    'delivered',
    'cancelled',
    'returned',
  ];
  const rawStatus = String(data.status || 'new') as ItemRequestStatus;
  return {
    id,
    userId: String(data.userId || ''),
    userEmail: String(data.userEmail || ''),
    productId: String(data.productId || ''),
    productName: String(data.productName || ''),
    productSku: String(data.productSku || ''),
    productPrice: Number(data.productPrice || 0),
    shopId: String(data.shopId || ''),
    shopOwnerUid: String(data.shopOwnerUid || ''),
    shopName: String(data.shopName || ''),
    area: String(data.area || ''),
    shopDelivers: Boolean(data.shopDelivers),
    customerName: String(data.customerName || ''),
    phone: String(data.phone || ''),
    address: String(data.address || ''),
    consentGiven: Boolean(data.consentGiven),
    consentText: String(data.consentText || ''),
    notes: String(data.notes || ''),
    adminNote: String(data.adminNote || ''),
    status: validStatuses.includes(rawStatus) ? rawStatus : 'new',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function createItemRequestDoc(
  product: ProductRecord,
  details: ValidatedItemRequestInput,
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('Please sign in with a verified Google account first.');
  }
  const id = makeUniqueDocId('req', product.sku || product.id);
  const path = `itemRequests/${id}`;
  try {
    await setDoc(doc(db, 'itemRequests', id), {
      userId: user.uid,
      userEmail: user.email.toLowerCase(),
      productId: product.id.slice(0, 128),
      productName: product.name.slice(0, 160),
      productSku: product.sku.slice(0, 64),
      productPrice: Number(product.price),
      shopId: (product.shopId || '').slice(0, 128),
      shopOwnerUid: product.isSample ? '' : (product.ownerUid || '').slice(0, 128),
      shopName: product.shopName.slice(0, 120),
      area: product.area.slice(0, 80),
      shopDelivers: Boolean(product.delivers),
      customerName: details.customerName,
      phone: details.phone,
      address: details.address,
      consentGiven: true,
      consentText: details.consentText,
      notes: details.notes,
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyItemRequests(): Promise<ItemRequestRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'itemRequests'),
        where('userId', '==', uid),
        limit(50),
      ),
    );
    return snap.docs
      .map((d) => mapItemRequestDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'itemRequests');
  }
}

export async function fetchAllItemRequestsAdmin(): Promise<ItemRequestRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'itemRequests'), limit(200)));
    return snap.docs
      .map((d) => mapItemRequestDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'itemRequests');
  }
}

export async function updateItemRequestStatusAdmin(
  requestId: string,
  status: ItemRequestStatus,
  adminNote: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'itemRequests', requestId), {
      status,
      adminNote: adminNote.trim().slice(0, MAX_NOTE_LEN),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `itemRequests/${requestId}`);
  }
}

export function getTimeMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    const fn = (ts as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds?: number }).seconds || 0) * 1000;
  }
  const d = new Date(String(ts));
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

// Zero public write access: only record events when signed in with a verified Google account.
export async function recordAnalyticsEvent(
  input: AnalyticsEventInput,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  try {
    const clean = sanitizeAnalyticsPayload(input);
    const prefix =
      input.eventType === 'search'
        ? 'srch'
        : input.eventType === 'link_click'
          ? 'clk'
          : 'ord';
    const id = makeUniqueDocId(prefix, `${Date.now()}`);
    await setDoc(doc(db, 'analyticsEvents', id), {
      ...clean,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking event recording
  }
}

export async function fetchAnalyticsSummaryAdmin(): Promise<AnalyticsSummary> {
  try {
    const eventsRef = collection(db, 'analyticsEvents');
    const [
      searchCountSnap,
      linkClickCountSnap,
      orderReqCountSnap,
      recentSearchesSnap,
      affiliateClicks,
    ] = await Promise.all([
      getCountFromServer(query(eventsRef, where('eventType', '==', 'search'))),
      getCountFromServer(query(eventsRef, where('eventType', '==', 'link_click'))),
      getCountFromServer(query(eventsRef, where('eventType', '==', 'order_request'))),
      getDocs(query(eventsRef, where('eventType', '==', 'search'), limit(200))),
      getCountFromServer(
        query(
          eventsRef,
          where('eventType', '==', 'link_click'),
          where('isAffiliate', '==', true),
        ),
      )
        .then((s) => s.data().count)
        .catch(() => 0),
    ]);

    const occasionCounts = new Map<string, number>();
    const areaCounts = new Map<string, number>();
    recentSearchesSnap.docs.forEach((d) => {
      const data = d.data();
      const occ = typeof data.occasion === 'string' ? data.occasion.trim() : '';
      const area = typeof data.area === 'string' ? data.area.trim() : '';
      if (occ) occasionCounts.set(occ, (occasionCounts.get(occ) || 0) + 1);
      if (area) areaCounts.set(area, (areaCounts.get(area) || 0) + 1);
    });

    const searches = searchCountSnap.data().count;
    const linkClicks = linkClickCountSnap.data().count;
    const orderRequests = orderReqCountSnap.data().count;

    const toTop = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    return {
      searches,
      linkClicks,
      affiliateClicks,
      orderRequests,
      totalEvents: searches + linkClicks + orderRequests,
      topOccasions: toTop(occasionCounts),
      topAreas: toTop(areaCounts),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analyticsEvents');
  }
}

// ==================== SHOPKEEPER & PAYMENTS ====================
function mapPaymentDoc(id: string, data: Record<string, unknown>): PaymentRecord {
  const validStatuses: PaymentStatus[] = ['pending', 'paid', 'refunded', 'cancelled'];
  const validMethods: PaymentMethod[] = ['upi', 'bank_transfer', 'cash', 'card', 'other'];
  const rawStatus = String(data.status || 'pending') as PaymentStatus;
  const rawMethod = String(data.method || 'upi') as PaymentMethod;
  return {
    id,
    shopId: String(data.shopId || ''),
    shopName: String(data.shopName || ''),
    shopOwnerUid: String(data.shopOwnerUid || ''),
    requestId: String(data.requestId || ''),
    amount: Number(data.amount || 0),
    currency: 'INR',
    status: validStatuses.includes(rawStatus) ? rawStatus : 'pending',
    method: validMethods.includes(rawMethod) ? rawMethod : 'upi',
    reference: String(data.reference || ''),
    notes: String(data.notes || ''),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function fetchMyShops(): Promise<SellerRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'shops'), where('ownerUid', '==', uid), limit(20)),
    );
    return snap.docs.map((d) => mapShopDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shops');
  }
}

export async function submitShopApplication(
  payload: ValidatedShopPayload,
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('Please sign in with a verified Google account first.');
  }
  const id = makeUniqueDocId(payload.sourceType === 'online' ? 'onl' : 'shp', payload.name);
  try {
    await setDoc(doc(db, 'shops', id), {
      ...payload,
      ownerUid: user.uid,
      ownerEmail: user.email.toLowerCase(),
      approved: false,
      active: false,
      isSample: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shops/${id}`);
  }
}

export async function fetchMyShopProducts(): Promise<ProductRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'products'), where('ownerUid', '==', uid), limit(200)),
    );
    return snap.docs.map((d) => mapProductDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function saveShopkeeperProduct(
  existingProduct: ProductRecord | null,
  shop: SellerRecord,
  payload: ValidatedProductPayload,
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required.');
  }
  const id = existingProduct
    ? existingProduct.id
    : makeUniqueDocId('prd', payload.sku || payload.name);
  const path = `products/${id}`;
  try {
    if (existingProduct) {
      await updateDoc(doc(db, 'products', id), {
        sku: payload.sku,
        sourceType: payload.sourceType,
        shopName: payload.shopName,
        area: payload.area,
        delivers: payload.delivers,
        sellerName: payload.sellerName,
        productUrl: payload.productUrl,
        isAffiliate: payload.isAffiliate,
        category: payload.category,
        subtype: payload.subtype,
        name: payload.name,
        price: payload.price,
        color: payload.color,
        occasions: payload.occasions,
        styles: payload.styles,
        available: payload.available,
        ...(payload.available ? { lastConfirmedAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'products', id), {
        ...payload,
        shopId: shop.id,
        ownerUid: user.uid,
        approved: false, // Must be approved by Admin before shoppers see it
        isSample: false,
        lastConfirmedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      existingProduct ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function markProductSoldOutShopkeeper(productId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required.');
  }
  try {
    await updateDoc(doc(db, 'products', productId), {
      available: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function confirmProductAvailableShopkeeper(productId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required.');
  }
  try {
    await updateDoc(doc(db, 'products', productId), {
      available: true,
      lastConfirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function confirmAllProductsAvailableShopkeeper(productIds: string[]): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required.');
  }
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  try {
    let count = 0;
    for (let i = 0; i < uniqueIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const pid of uniqueIds.slice(i, i + 400)) {
        batch.update(doc(db, 'products', pid), {
          available: true,
          lastConfirmedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

export async function fetchMyShopOrders(shopId: string): Promise<ItemRequestRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid || !shopId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'itemRequests'),
        where('shopOwnerUid', '==', uid),
        where('shopId', '==', shopId),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => mapItemRequestDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'itemRequests');
  }
}

export async function fetchMyShopPayments(shopId: string): Promise<PaymentRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid || !shopId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'payments'),
        where('shopOwnerUid', '==', uid),
        where('shopId', '==', shopId),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => mapPaymentDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function fetchAllPaymentsAdmin(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(200)));
    return snap.docs
      .map((d) => mapPaymentDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function savePaymentAdmin(
  existingId: string | null,
  payload: ValidatedPaymentPayload,
): Promise<string> {
  const id = existingId || makeUniqueDocId('pay', payload.shopId);
  const path = `payments/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'payments', id), {
        shopOwnerUid: payload.shopOwnerUid,
        requestId: payload.requestId,
        amount: payload.amount,
        currency: payload.currency,
        status: payload.status,
        method: payload.method,
        reference: payload.reference,
        notes: payload.notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'payments', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePaymentAdmin(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payments/${id}`);
  }
}

// ==================== AFFILIATE PRODUCTS, CLICKS & EARNINGS ====================
function mapAffiliateProductDoc(
  id: string,
  data: Record<string, unknown>,
): AffiliateProductRecord {
  const rawBand = String(data.budgetBand || '15k_35k') as AffiliateBudgetBand;
  const rawCat = String(data.category || 'outfit');
  return {
    id,
    title: String(data.title || ''),
    category: (['outfit', 'jewellery', 'footwear', 'bag'].includes(rawCat)
      ? rawCat
      : 'outfit') as CategoryKey,
    subtype: String(data.subtype || ''),
    color: String(data.color || ''),
    styles: Array.isArray(data.styles) ? data.styles.map(String) : [],
    occasions: Array.isArray(data.occasions) ? data.occasions.map(String) : [],
    seller: String(data.seller || ''),
    affiliateUrl: String(data.affiliateUrl || ''),
    budgetBand: ALLOWED_AFFILIATE_BUDGET_BANDS.includes(rawBand) ? rawBand : '15k_35k',
    imageUrl: String(data.imageUrl || ''),
    lastCheckedDate: String(data.lastCheckedDate || ''),
    hidden: Boolean(data.hidden),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export function affiliateProductToCatalogItem(
  ap: AffiliateProductRecord,
): ProductRecord {
  return {
    id: ap.id,
    sku: 'AFF',
    sourceType: 'online',
    shopId: '',
    ownerUid: '',
    shopName: ap.seller,
    area: 'Online',
    delivers: true,
    sellerName: ap.seller,
    productUrl: ap.affiliateUrl,
    isAffiliate: true,
    isAffiliateListing: true,
    budgetBand: ap.budgetBand,
    imageUrl: ap.imageUrl,
    lastCheckedDate: ap.lastCheckedDate,
    category: ap.category,
    subtype: ap.subtype,
    name: ap.title,
    price: 0, // Never store or display a fake/scraped price for affiliate items
    color: ap.color,
    occasions: ap.occasions,
    styles: ap.styles,
    available: !ap.hidden,
    approved: !ap.hidden,
    isSample: false,
    createdAt: ap.createdAt,
    updatedAt: ap.updatedAt,
  };
}

export async function fetchPublicAffiliateProducts(): Promise<AffiliateProductRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'affiliateProducts'),
        where('hidden', '==', false),
        limit(300),
      ),
    );
    return snap.docs.map((d) => mapAffiliateProductDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'affiliateProducts');
  }
}

export async function fetchAdminAffiliateProducts(): Promise<AffiliateProductRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'affiliateProducts'), limit(500)));
    return snap.docs
      .map((d) => mapAffiliateProductDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.updatedAt || b.createdAt) - getTimeMs(a.updatedAt || a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'affiliateProducts');
  }
}

export async function saveAffiliateProductAdmin(
  existingId: string | null,
  payload: ValidatedAffiliateProductPayload,
): Promise<string> {
  const id = existingId || makeUniqueDocId('aff', payload.title);
  const path = `affiliateProducts/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'affiliateProducts', id), {
        title: payload.title,
        category: payload.category,
        subtype: payload.subtype,
        color: payload.color,
        styles: payload.styles,
        occasions: payload.occasions,
        seller: payload.seller,
        affiliateUrl: payload.affiliateUrl,
        budgetBand: payload.budgetBand,
        imageUrl: payload.imageUrl,
        lastCheckedDate: payload.lastCheckedDate,
        hidden: payload.hidden,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'affiliateProducts', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleAffiliateHiddenAdmin(
  id: string,
  hidden: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'affiliateProducts', id), {
      hidden,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `affiliateProducts/${id}`);
  }
}

export async function deleteAffiliateProductAdmin(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'affiliateProducts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `affiliateProducts/${id}`);
  }
}

export async function importAffiliateProductsBatch(
  rows: ValidatedAffiliateProductPayload[],
): Promise<number> {
  let imported = 0;
  try {
    for (let i = 0; i < rows.length; i += 400) {
      const batch = writeBatch(db);
      for (const row of rows.slice(i, i + 400)) {
        const id = makeUniqueDocId('aff', `${row.seller}-${row.title}`);
        batch.set(doc(db, 'affiliateProducts', id), {
          ...row,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported += 1;
      }
      await batch.commit();
    }
    return imported;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'affiliateProducts');
  }
}

// Record click by product and date with ZERO personal data.
// Passes through the server rate-limiter/dedup endpoint first to block bulk click spam.
// Writes to Firestore `clicks` only when signed in with a verified Google account (no public writes).
export async function recordAffiliateClick(product: ProductRecord): Promise<void> {
  if (!product.isAffiliateListing) return;
  const date = getTodayDateString();
  try {
    const guardRes = await fetch('/api/affiliate/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: product.id, date }),
    });
    if (!guardRes.ok) return;
    const guardData = (await guardRes.json()) as { allowed?: boolean };
    if (!guardData.allowed) return;

    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;

    const clickId = makeUniqueDocId('clk', `${product.id}-${date}`);
    await setDoc(doc(db, 'clicks', clickId), {
      productId: product.id.slice(0, 128),
      date,
      seller: (product.sellerName || product.shopName || '').slice(0, 120),
      category: product.category,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: never interrupt outbound affiliate navigation
  }
}

function mapAffiliateClickDoc(
  id: string,
  data: Record<string, unknown>,
): AffiliateClickRecord {
  const rawCat = String(data.category || '');
  return {
    id,
    productId: String(data.productId || ''),
    date: String(data.date || ''),
    seller: String(data.seller || ''),
    category: (['outfit', 'jewellery', 'footwear', 'bag'].includes(rawCat)
      ? rawCat
      : '') as CategoryKey | '',
    createdAt: data.createdAt,
  };
}

export async function fetchAffiliateClicksAdmin(): Promise<AffiliateClickRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'clicks'), limit(1000)));
    return snap.docs
      .map((d) => mapAffiliateClickDoc(d.id, d.data()))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clicks');
  }
}

function mapAffiliateEarningDoc(
  id: string,
  data: Record<string, unknown>,
): AffiliateEarningRecord {
  return {
    id,
    month: String(data.month || ''),
    program: String(data.program || ''),
    amount: Number(data.amount || 0),
    currency: 'INR',
    ordersReported: Number(data.ordersReported || 0),
    notes: String(data.notes || ''),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function fetchAffiliateEarningsAdmin(): Promise<AffiliateEarningRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'earnings'), limit(300)));
    return snap.docs
      .map((d) => mapAffiliateEarningDoc(d.id, d.data()))
      .sort((a, b) => b.month.localeCompare(a.month));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'earnings');
  }
}

export async function saveAffiliateEarningAdmin(
  existingId: string | null,
  payload: ValidatedEarningPayload,
): Promise<string> {
  const id = existingId || makeUniqueDocId('ern', `${payload.month}-${payload.program}`);
  const path = `earnings/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'earnings', id), {
        month: payload.month,
        program: payload.program,
        amount: payload.amount,
        currency: payload.currency,
        ordersReported: payload.ordersReported,
        notes: payload.notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'earnings', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAffiliateEarningAdmin(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'earnings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `earnings/${id}`);
  }
}
