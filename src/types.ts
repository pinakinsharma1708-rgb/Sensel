export type ViewKey =
  | 'home'
  | 'plan'
  | 'looks'
  | 'buy'
  | 'catalog'
  | 'sellers'
  | 'saved'
  | 'requests'
  | 'sell'
  | 'admin'
  | 'shopkeeper'
  | 'privacy'
  | 'terms'
  | 'refund'
  | 'contact';

export type ShopkeeperTab = 'overview' | 'products' | 'orders' | 'billing' | 'shop';
export type AdminTab =
  | 'overview'
  | 'applications'
  | 'shops'
  | 'products'
  | 'affiliate'
  | 'requests'
  | 'payments'
  | 'earnings';
export type CategoryKey = 'outfit' | 'jewellery' | 'footwear' | 'bag';
export type ProductSourceType = 'local_shop' | 'online';
export type SourceFilterKey = 'all' | 'local_shop' | 'online';
export type ItemNeedStatus = 'need' | 'owned' | 'skip';
export type FeedbackKey = 'price' | 'colour' | 'style';
export type ItemRequestStatus =
  | 'new'
  | 'confirmed'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface SellerRecord {
  id: string;
  sourceType: ProductSourceType;
  name: string;
  area: string;
  city: string;
  delivers: boolean;
  websiteUrl: string;
  specialty: string;
  categories: CategoryKey[];
  ownerUid?: string;
  ownerEmail?: string;
  approved?: boolean;
  active: boolean;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AffiliateBudgetBand =
  | 'under_5k'
  | '5k_15k'
  | '15k_35k'
  | '35k_75k'
  | '75k_plus';

export interface AffiliateProductRecord {
  id: string;
  title: string;
  category: CategoryKey;
  subtype: string;
  color: string;
  styles: string[];
  occasions: string[];
  seller: string;
  affiliateUrl: string;
  budgetBand: AffiliateBudgetBand;
  imageUrl: string;
  lastCheckedDate: string;
  hidden: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AffiliateClickRecord {
  id: string;
  productId: string;
  date: string;
  seller: string;
  category: CategoryKey | '';
  createdAt?: unknown;
}

export interface AffiliateEarningRecord {
  id: string;
  month: string;
  program: string;
  amount: number;
  currency: 'INR';
  ordersReported: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductRecord {
  id: string;
  sku: string;
  sourceType: ProductSourceType;
  shopId: string;
  ownerUid?: string;
  shopName: string;
  area: string;
  delivers: boolean;
  sellerName: string;
  productUrl: string;
  isAffiliate?: boolean;
  isAffiliateListing?: boolean;
  budgetBand?: AffiliateBudgetBand;
  imageUrl?: string;
  lastCheckedDate?: string;
  category: CategoryKey;
  subtype: string;
  name: string;
  price: number;
  color: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  approved?: boolean;
  isSample?: boolean;
  lastConfirmedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopperRequest {
  occasion: string;
  area: string;
  sourceFilter: SourceFilterKey;
  deliversOnly: boolean;
  budget: number;
  styleWords: string[];
  useColors: string[];
  avoidColors: string[];
  itemStatus: Record<CategoryKey, ItemNeedStatus>;
  ownedNote: string;
}

export interface MatchSignals {
  excludedShownIds: Set<string>;
  excludedFeedbackIds: Set<string>;
  boostedIds: Set<string>;
  avoidMoreColors: Set<string>;
  avoidStyleTags: Set<string>;
  maxPriceCeiling: number | null;
}

export interface CuratedLook {
  id: string;
  lookNumber: number;
  title: string;
  subtitle: string;
  neededCategories: CategoryKey[];
  ownedCategories: string[];
  skippedCategories: string[];
  items: Partial<Record<CategoryKey, ProductRecord>>;
  totalPrice: number;
  hasAffiliateItems?: boolean;
  pricedItemCount?: number;
  sellerCount: number;
  saved: boolean;
  signature: string;
  occasion?: string;
  area?: string;
  savedAt?: string;
}

export interface CurationResult {
  looks: CuratedLook[];
  ownedCategories: { key: CategoryKey; label: string }[];
  skippedCategories: { key: CategoryKey; label: string }[];
  neededCategories: { key: CategoryKey; label: string }[];
  totalValidFound: number;
  failureReason: string;
  partialReason: string;
  scopeCount: number;
}

export interface ItemRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  productId: string;
  productName: string;
  productSku: string;
  productPrice: number;
  shopId: string;
  shopOwnerUid?: string;
  shopName: string;
  area: string;
  shopDelivers: boolean;
  customerName: string;
  phone: string;
  address: string;
  consentGiven: boolean;
  consentText: string;
  notes: string;
  adminNote: string;
  status: ItemRequestStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AnalyticsEventType = 'search' | 'link_click' | 'order_request';

export interface AnalyticsEventInput {
  eventType: AnalyticsEventType;
  category?: CategoryKey;
  sourceType?: SourceFilterKey;
  isAffiliate?: boolean;
  area?: string;
  occasion?: string;
  budgetBand?: string;
  productId?: string;
}

export interface AnalyticsSummary {
  searches: number;
  linkClicks: number;
  affiliateClicks: number;
  orderRequests: number;
  totalEvents: number;
  topOccasions: { label: string; count: number }[];
  topAreas: { label: string; count: number }[];
}

export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'cancelled';
export type PaymentMethod = 'upi' | 'bank_transfer' | 'cash' | 'card' | 'other';

export interface PaymentRecord {
  id: string;
  shopId: string;
  shopName: string;
  shopOwnerUid: string;
  requestId: string;
  amount: number;
  currency: 'INR';
  status: PaymentStatus;
  method: PaymentMethod;
  reference: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
