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

export type ScreenKey = 'request' | 'looks' | 'catalog' | 'ops';
export type UserRole = 'admin' | 'owner' | 'staff';
export type CategoryKey = 'outfit' | 'jewellery' | 'footwear' | 'bag';
export type OutcomeChoice = 'bought' | 'not_bought';
export type SessionOutcome = 'pending' | OutcomeChoice;
export type FeedbackKey = 'price' | 'colour' | 'style';

export interface FirestoreTimestampLike {
  seconds?: number;
  nanoseconds?: number;
  toDate?: () => Date;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  storeId: string;
  createdAt?: FirestoreTimestampLike;
  lastLoginAt?: FirestoreTimestampLike;
}

export interface StoreRecord {
  id: string;
  name: string;
  city?: string;
  invitedEmails: string[];
  invites: Record<string, 'owner' | 'staff'>;
  ownerUid?: string;
  createdAt?: FirestoreTimestampLike;
  updatedAt?: FirestoreTimestampLike;
}

export interface ProductRecord {
  id: string;
  storeId: string;
  sku: string;
  category: CategoryKey;
  subtype?: string;
  name: string;
  price: number;
  color: string;
  rack: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  stockCheckedAt: string;
  photoDataUrl?: string;
  createdAt?: FirestoreTimestampLike;
  updatedAt?: FirestoreTimestampLike;
}

export interface SampleProductInput {
  sku: string;
  category: CategoryKey;
  subtype: string;
  name: string;
  price: number;
  color: string;
  rack: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  stockCheckedAt: string;
}

export interface OwnedState {
  outfit: boolean;
  jewellery: boolean;
  footwear: boolean;
  bag: boolean;
}

export interface RequestState {
  occasion: string;
  budget: number;
  styleWords: string[];
  useColors: string[];
  avoidColors: string[];
  owned: OwnedState;
  ownedNote: string;
}

export interface SessionSignals {
  excludedShownIds: Set<string>;
  excludedFeedbackIds: Set<string>;
  boostedIds: Set<string>;
  avoidMoreColors: Set<string>;
  avoidStyleTags: Set<string>;
  maxPriceCeiling: number | null;
  budgetMultiplier: number;
}

export interface CuratedLook {
  id: string;
  lookNumber: number;
  title: string;
  subtitle: string;
  neededCategories: CategoryKey[];
  skippedCategories: string[];
  items: Partial<Record<CategoryKey, ProductRecord>>;
  totalPrice: number;
  loved: boolean;
  signature: string;
  occasion?: string;
}

export interface CurationResult {
  looks: CuratedLook[];
  skippedCategories: { key: CategoryKey; label: string }[];
  totalValidFound: number;
  failureReason: string;
  partialReason: string;
}

export interface ReactionLogEntry {
  type: string;
  at: string;
  [key: string]: unknown;
}

export interface LookSummary {
  title: string;
  totalPrice: number;
  loved: boolean;
  itemIds: string[];
}

export interface SessionRecord {
  id: string;
  storeId: string;
  staffUid: string;
  staffEmail: string;
  occasion: string;
  budget: number;
  styleWords: string[];
  useColors: string[];
  avoidColors: string[];
  owned: OwnedState;
  excludedShownCount: number;
  looksBuiltCount: number;
  failureReason: string;
  looksSummary: LookSummary[];
  reactions: ReactionLogEntry[];
  lastReaction: string;
  outcome: SessionOutcome;
  billAmount?: number | null;
  outcomeReason: string;
  customerName?: string;
  outcomeRecordedAt?: FirestoreTimestampLike;
  createdAt?: FirestoreTimestampLike;
  updatedAt?: FirestoreTimestampLike;
}

export interface SaleItem {
  productId: string;
  name: string;
  category: CategoryKey;
  price: number;
}

export interface SaleRecord {
  id: string;
  storeId: string;
  sessionId: string;
  staffUid: string;
  customerName: string;
  lookTitle: string;
  items: SaleItem[];
  totalAmount: number;
  reason: string;
  createdAt?: FirestoreTimestampLike;
}

export interface InvoiceRecord {
  id: string;
  storeId: string;
  saleId: string;
  invoiceNumber: string;
  customerName: string;
  subtotal: number;
  gstAmount: number;
  totalAmount: number;
  status: 'issued' | 'paid' | 'void';
  createdAt?: FirestoreTimestampLike;
}

export interface SubscriptionRecord {
  id: string;
  storeId: string;
  plan: string;
  status: 'active' | 'trial' | 'past_due' | 'cancelled';
  amountInr: number;
  updatedAt?: FirestoreTimestampLike;
}

export interface PaymentRecord {
  id: string;
  storeId: string;
  subscriptionId: string;
  amountInr: number;
  method: string;
  status: 'captured' | 'pending' | 'failed' | 'refunded';
  paidAt?: FirestoreTimestampLike;
}

export interface CsvProductRow {
  sku: string;
  name: string;
  category: CategoryKey;
  subtype: string;
  price: number;
  color: string;
  rack: string;
  occasions: string[];
  styles: string[];
  available: boolean;
  stockCheckedAt: string;
}
