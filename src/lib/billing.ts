import type { User } from 'firebase/auth';

export type SubscriptionStatus =
  | 'awaiting_autopay'
  | 'trial_active'
  | 'active'
  | 'payment_failed'
  | 'cancelled'
  | 'ended';

export interface BillingWebhookEvent {
  eventId: string;
  event: string;
  shopId: string;
  subscriptionId: string;
  paymentId: string;
  receivedAt: string;
  summary: string;
}

export interface ShopBillingStatus {
  shopId: string;
  shopApproved: boolean;
  mode: 'test';
  configured: boolean;
  keyMode: 'test' | 'invalid_non_test' | 'unconfigured';
  monthlyAmount: number;
  gstPercent: number;
  gstAmount: number;
  totalMonthly: number;
  currency: 'INR';
  trialDays: number;
  trialEligible: boolean;
  firstChargeDateIso: string;
  cancellationPolicy: string;
  status: SubscriptionStatus;
  live: boolean;
  trialUsed: boolean;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  scheduledFirstChargeAt: string | null;
  currentPeriodEnd: string | null;
  accessUntil: string | null;
  cancelPending: boolean;
  cancelRequestedAt: string | null;
  cancelledDuringTrial: boolean;
  noChargeAfterTrial: boolean;
  razorpaySubscriptionId: string;
  pendingReplacementSubscriptionId?: string;
  pendingPlanChoice?: 'trial' | 'immediate' | null;
  lastPaymentId: string;
  lastPaidAt: string | null;
  lastFailureReason: string;
  lastFailureAt: string | null;
  updatedAt: string | null;
  events: BillingWebhookEvent[];
}

export interface AdminBillingSummary {
  mode: 'test';
  configured: boolean;
  keyMode: 'test' | 'invalid_non_test' | 'unconfigured';
  monthlyAmount: number;
  gstPercent: number;
  gstAmount: number;
  totalMonthly: number;
  subscriptions: {
    shopId: string;
    shopName: string;
    ownerUid: string;
    razorpaySubscriptionId: string;
    status: SubscriptionStatus;
    live: boolean;
    trialUsed: boolean;
    trialEndsAt: string | null;
    scheduledFirstChargeAt: string | null;
    currentPeriodEnd: string | null;
    accessUntil: string | null;
    cancelPending: boolean;
    cancelledDuringTrial: boolean;
    noChargeAfterTrial: boolean;
    lastPaymentId: string;
    lastPaidAt: string | null;
    lastFailureReason: string;
    updatedAt: string;
  }[];
  recentEvents: BillingWebhookEvent[];
}

export interface CreateSubscriptionResponse {
  keyId: string;
  subscriptionId: string;
  shopId: string;
  shopName: string;
  monthlyAmount: number;
  gstPercent: number;
  gstAmount: number;
  totalMonthly: number;
  isTrial: boolean;
  trialDays: number;
  firstChargeDateIso: string;
  reused?: boolean;
  replacedSubscriptionId?: string;
}

export function getBillingStatusMeta(status: SubscriptionStatus): {
  label: string;
  color: string;
  bg: string;
} {
  switch (status) {
    case 'trial_active':
      return { label: '7-day free trial', color: 'var(--emerald)', bg: 'var(--emerald-soft)' };
    case 'active':
      return { label: 'Active (AutoPay)', color: 'var(--emerald)', bg: 'var(--emerald-soft)' };
    case 'payment_failed':
      return { label: 'Payment failed · Hidden', color: 'var(--danger)', bg: 'var(--danger-soft)' };
    case 'cancelled':
      return { label: 'Cancelled', color: 'var(--gold)', bg: 'var(--gold-soft)' };
    case 'ended':
      return { label: 'Ended · Hidden', color: 'var(--danger)', bg: 'var(--danger-soft)' };
    case 'awaiting_autopay':
    default:
      return { label: 'Awaiting AutoPay · Hidden', color: 'var(--gold)', bg: 'var(--gold-soft)' };
  }
}

export function formatBillingDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export async function fetchPublicEligibleShops(): Promise<Record<string, boolean>> {
  try {
    const res = await fetch('/api/billing/eligible-shops', { cache: 'no-store' });
    if (!res.ok) return {};
    const data = (await res.json()) as { statuses?: Record<string, boolean> };
    return data.statuses || {};
  } catch {
    return {};
  }
}

export async function fetchShopBillingStatus(
  user: User,
  shopId: string,
): Promise<ShopBillingStatus> {
  const token = await user.getIdToken();
  const res = await fetch(`/api/billing/status?shopId=${encodeURIComponent(shopId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const data = (await res.json()) as ShopBillingStatus & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load billing status.');
  }
  return data;
}

export async function createTestSubscription(
  user: User,
  shopId: string,
  consentAccepted: boolean,
  planChoice: 'trial' | 'immediate',
): Promise<CreateSubscriptionResponse> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/subscriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      shopId,
      consentAccepted,
      planChoice,
      startWithoutTrial: planChoice === 'immediate',
    }),
  });
  const data = (await res.json()) as CreateSubscriptionResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not start Razorpay subscription.');
  }
  return data;
}

export async function endTrialAndPayNow(
  user: User,
  shopId: string,
  consentAccepted: boolean,
): Promise<CreateSubscriptionResponse> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/subscriptions/end-trial', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ shopId, consentAccepted }),
  });
  const data = (await res.json()) as CreateSubscriptionResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not switch from trial to immediate payment.');
  }
  return data;
}

export async function cancelTestSubscription(
  user: User,
  shopId: string,
): Promise<{ requested: boolean; inTrialWindow: boolean; message: string }> {
  const token = await user.getIdToken();
  const res = await fetch('/api/billing/subscriptions/cancel', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ shopId }),
  });
  const data = (await res.json()) as {
    requested: boolean;
    inTrialWindow: boolean;
    message: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not request cancellation.');
  }
  return data;
}

export async function fetchAdminBillingSummary(user: User): Promise<AdminBillingSummary> {
  const token = await user.getIdToken();
  const res = await fetch('/api/admin/billing', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const data = (await res.json()) as AdminBillingSummary & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load admin billing summary.');
  }
  return data;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, handler: (resp: unknown) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Could not load Razorpay Checkout script.')),
        { once: true },
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Razorpay Checkout script.'));
    document.head.appendChild(script);
  });
}

export async function openRazorpaySubscriptionCheckout(params: {
  keyId: string;
  subscriptionId: string;
  shopName: string;
  email: string;
  isTrial: boolean;
  onSubmitted: () => void;
  onDismiss: () => void;
  onFailed: (message: string) => void;
}): Promise<void> {
  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout failed to initialize.');
  }

  const rzp = new window.Razorpay({
    key: params.keyId,
    subscription_id: params.subscriptionId,
    name: 'SENSEL (TEST MODE)',
    description: params.isTrial
      ? `7-day free trial for ${params.shopName}, then Rs 999/month`
      : `Monthly seller subscription for ${params.shopName}`,
    prefill: {
      email: params.email,
    },
    notes: {
      mode: 'test',
    },
    theme: {
      color: '#17130d',
    },
    handler: () => {
      // Never mark paid/active from the client handler; wait for verified webhook.
      params.onSubmitted();
    },
    modal: {
      ondismiss: () => {
        params.onDismiss();
      },
    },
  });

  rzp.on('payment.failed', (resp: unknown) => {
    const errObj = resp as { error?: { description?: string } } | undefined;
    params.onFailed(errObj?.error?.description || 'Authorisation failed inside Razorpay Checkout.');
  });

  rzp.open();
}
