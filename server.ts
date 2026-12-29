import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseClientConfig;
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Valid projectId missing in firebase-applet-config.json');
  }
  return {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

const { projectId, firestoreDatabaseId } = loadFirebaseConfig();
const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
const adminAuth = getAuth(adminApp);

// Kept strictly server-side; never sent to or bundled into the browser.
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'pinakin.workmail@gmail.com')
  .trim()
  .toLowerCase();

const MONTHLY_PRICE_INR = 999;
const TRIAL_DAYS = 7;
const TRIAL_SECONDS = TRIAL_DAYS * 24 * 60 * 60;
const TRIAL_MS = TRIAL_SECONDS * 1000;

function getRazorpayConfig() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const planId = (process.env.RAZORPAY_PLAN_ID || '').trim();
  const rawGst = Number(process.env.GST_PERCENT || 0);
  const gstPercent = Number.isFinite(rawGst) && rawGst >= 0 && rawGst <= 28 ? rawGst : 0;
  const gstAmount = Math.round((MONTHLY_PRICE_INR * gstPercent) / 100);
  const totalMonthly = MONTHLY_PRICE_INR + gstAmount;
  const isTestKey = keyId.startsWith('rzp_test_');
  const configured = Boolean(keyId && keySecret && webhookSecret && isTestKey);
  return {
    keyId,
    keySecret,
    webhookSecret,
    planId,
    gstPercent,
    gstAmount,
    totalMonthly,
    isTestKey,
    configured,
  };
}

type ServerRole = 'guest' | 'user' | 'admin';

export type SubscriptionStatus =
  | 'awaiting_autopay'
  | 'trial_active'
  | 'active'
  | 'payment_failed'
  | 'cancelled'
  | 'ended';

interface WebhookLogEntry {
  eventId: string;
  event: string;
  shopId: string;
  subscriptionId: string;
  paymentId: string;
  receivedAt: string;
  summary: string;
}

interface ShopSubscriptionRecord {
  shopId: string;
  shopName: string;
  ownerUid: string;
  razorpaySubscriptionId: string;
  pendingReplacementSubscriptionId: string;
  supersededSubscriptionIds: string[];
  pendingPlanChoice: 'trial' | 'immediate' | null;
  razorpayPlanId: string;
  status: SubscriptionStatus;
  trialUsed: boolean;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  scheduledFirstChargeAt: string | null;
  currentPeriodEnd: string | null;
  accessUntil: string | null;
  cancelRequestedAt: string | null;
  cancelPending: boolean;
  cancelledDuringTrial: boolean;
  noChargeAfterTrial: boolean;
  lastPaymentId: string;
  lastPaidAt: string | null;
  lastFailureReason: string;
  lastFailureAt: string | null;
  consentAcceptedAt: string | null;
  monthlyAmount: number;
  gstPercent: number;
  gstAmount: number;
  totalMonthly: number;
  mode: 'test';
  updatedAt: string;
  events: WebhookLogEntry[];
}

const endTrialInFlight = new Set<string>();

interface BillingStore {
  cachedPlanId: string;
  cachedPlanAmountPaise: number;
  subscriptionsByShop: Record<string, ShopSubscriptionRecord>;
  shopIdByRazorpaySubId: Record<string, string>;
  processedEventIds: string[];
  recentEvents: WebhookLogEntry[];
}

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'billing-store.json');

function loadBillingStore(): BillingStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<BillingStore>;
      return {
        cachedPlanId: typeof parsed.cachedPlanId === 'string' ? parsed.cachedPlanId : '',
        cachedPlanAmountPaise: Number(parsed.cachedPlanAmountPaise || 0),
        subscriptionsByShop: parsed.subscriptionsByShop || {},
        shopIdByRazorpaySubId: parsed.shopIdByRazorpaySubId || {},
        processedEventIds: Array.isArray(parsed.processedEventIds)
          ? parsed.processedEventIds.slice(-500)
          : [],
        recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 200) : [],
      };
    }
  } catch (err) {
    console.error('Failed to read billing store:', err);
  }
  return {
    cachedPlanId: '',
    cachedPlanAmountPaise: 0,
    subscriptionsByShop: {},
    shopIdByRazorpaySubId: {},
    processedEventIds: [],
    recentEvents: [],
  };
}

let billingStore: BillingStore = loadBillingStore();

function persistBillingStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(billingStore, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist billing store:', err);
  }
}

function isValidShopId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

function isBillingLiveForShop(rec: ShopSubscriptionRecord | undefined, nowMs = Date.now()): boolean {
  if (!rec) return false;
  if (rec.status === 'active') return true;
  if (rec.status === 'trial_active') {
    if (!rec.trialEndsAt) return false;
    return nowMs < Date.parse(rec.trialEndsAt);
  }
  if (rec.status === 'cancelled') {
    // Cancelling during the trial retains access until the trial ends (no Rs 999 charge).
    if (rec.accessUntil) return nowMs < Date.parse(rec.accessUntil);
    return false;
  }
  return false;
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
  webhookSecret: string,
): boolean {
  if (!webhookSecret || !signatureHeader || rawBody.length === 0) return false;
  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: ServerRole;
  idToken: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  return token.length >= 20 ? token : null;
}

async function verifyCaller(req: Request): Promise<VerifiedCaller | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  try {
    // Signature/expiry verification only (no IAM required on Starter Tier).
    const decoded = await adminAuth.verifyIdToken(token);
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    const emailVerified = decoded.email_verified === true;
    const isAdmin = emailVerified && email.length > 0 && email === ADMIN_EMAIL;
    return {
      uid: decoded.uid,
      email,
      emailVerified,
      role: isAdmin ? 'admin' : 'user',
      idToken: token,
    };
  } catch {
    return null;
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (caller.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
}

interface FirestoreShopSnapshot {
  id: string;
  name: string;
  ownerUid: string;
  approved: boolean;
  active: boolean;
}

async function fetchShopViaCallerToken(
  idToken: string,
  shopId: string,
): Promise<{ ok: true; shop: FirestoreShopSnapshot } | { ok: false; status: number; error: string }> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/shops/${encodeURIComponent(shopId)}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 403) {
      return { ok: false, status: 403, error: 'You do not have access to this shop.' };
    }
    if (res.status === 404) {
      return { ok: false, status: 404, error: 'Shop not found.' };
    }
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Unable to verify shop ownership right now.' };
    }
    const docJson = (await res.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean } | undefined
      >;
    };
    const f = docJson.fields || {};
    return {
      ok: true,
      shop: {
        id: shopId,
        name: f.name?.stringValue || shopId,
        ownerUid: f.ownerUid?.stringValue || '',
        approved: f.approved?.booleanValue === true,
        active: f.active?.booleanValue === true,
      },
    };
  } catch {
    return { ok: false, status: 502, error: 'Unable to contact Firestore to verify shop.' };
  }
}

async function razorpayFetch(
  method: string,
  endpoint: string,
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const { keyId, keySecret } = getRazorpayConfig();
  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
  const res = await fetch(`https://api.razorpay.com/v1${endpoint}`, {
    method,
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { ok: res.ok, status: res.status, data };
}

async function ensureRazorpayPlan(): Promise<string> {
  const cfg = getRazorpayConfig();
  if (cfg.planId) return cfg.planId;
  const amountPaise = cfg.totalMonthly * 100;
  if (billingStore.cachedPlanId && billingStore.cachedPlanAmountPaise === amountPaise) {
    return billingStore.cachedPlanId;
  }
  const created = await razorpayFetch('POST', '/plans', {
    period: 'monthly',
    interval: 1,
    item: {
      name: `SENSEL Shopkeeper Plan (${cfg.gstPercent > 0 ? `incl. ${cfg.gstPercent}% GST` : 'Monthly'})`,
      amount: amountPaise,
      currency: 'INR',
      description: `Rs ${MONTHLY_PRICE_INR}/month${cfg.gstPercent > 0 ? ` + ${cfg.gstPercent}% GST` : ''} after 7-day free trial`,
    },
  });
  if (!created.ok || typeof created.data.id !== 'string') {
    const errObj = created.data.error as { description?: string } | undefined;
    throw new Error(errObj?.description || 'Failed to create Razorpay TEST plan.');
  }
  billingStore.cachedPlanId = created.data.id;
  billingStore.cachedPlanAmountPaise = amountPaise;
  persistBillingStore();
  return created.data.id;
}

function unixToIso(sec: unknown): string | null {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
}

function buildPublicBillingPayload(
  shopId: string,
  shopApproved: boolean,
  rec: ShopSubscriptionRecord | undefined,
) {
  const cfg = getRazorpayConfig();
  const nowMs = Date.now();
  const trialEligible = !rec?.trialUsed;
  const firstChargeDateIso = rec?.scheduledFirstChargeAt
    ? rec.scheduledFirstChargeAt
    : trialEligible
      ? new Date(nowMs + TRIAL_MS).toISOString()
      : new Date(nowMs).toISOString();

  return {
    shopId,
    shopApproved,
    mode: 'test' as const,
    configured: cfg.configured,
    keyMode: cfg.isTestKey ? 'test' : cfg.keyId ? 'invalid_non_test' : 'unconfigured',
    monthlyAmount: MONTHLY_PRICE_INR,
    gstPercent: cfg.gstPercent,
    gstAmount: cfg.gstAmount,
    totalMonthly: cfg.totalMonthly,
    currency: 'INR' as const,
    trialDays: TRIAL_DAYS,
    trialEligible,
    firstChargeDateIso,
    cancellationPolicy:
      'Cancel anytime from Billing with the "Cancel subscription" button. Cancelling during the 7-day free trial stops the Rs 999 charge and keeps your access until the trial ends.',
    status: rec ? rec.status : ('awaiting_autopay' as SubscriptionStatus),
    live: shopApproved && isBillingLiveForShop(rec, nowMs),
    trialUsed: Boolean(rec?.trialUsed),
    trialStartedAt: rec?.trialStartedAt || null,
    trialEndsAt: rec?.trialEndsAt || null,
    scheduledFirstChargeAt: rec?.scheduledFirstChargeAt || null,
    currentPeriodEnd: rec?.currentPeriodEnd || null,
    accessUntil: rec?.accessUntil || null,
    cancelPending: Boolean(rec?.cancelPending),
    cancelRequestedAt: rec?.cancelRequestedAt || null,
    cancelledDuringTrial: Boolean(rec?.cancelledDuringTrial),
    noChargeAfterTrial: Boolean(rec?.noChargeAfterTrial),
    razorpaySubscriptionId: rec?.razorpaySubscriptionId || '',
    pendingReplacementSubscriptionId: rec?.pendingReplacementSubscriptionId || '',
    pendingPlanChoice: rec?.pendingPlanChoice || null,
    lastPaymentId: rec?.lastPaymentId || '',
    lastPaidAt: rec?.lastPaidAt || null,
    lastFailureReason: rec?.lastFailureReason || '',
    lastFailureAt: rec?.lastFailureAt || null,
    updatedAt: rec?.updatedAt || null,
    events: rec ? rec.events.slice(0, 15) : [],
  };
}

function applyVerifiedWebhookEvent(
  eventId: string,
  eventName: string,
  payload: Record<string, unknown>,
): { handled: boolean; shopId: string; summary: string } {
  const subWrapper = payload.subscription as { entity?: Record<string, unknown> } | undefined;
  const sub = subWrapper?.entity;
  const payWrapper = payload.payment as { entity?: Record<string, unknown> } | undefined;
  const pay = payWrapper?.entity;

  const subscriptionId =
    (typeof sub?.id === 'string' && sub.id) ||
    (typeof pay?.subscription_id === 'string' && pay.subscription_id) ||
    '';
  const notes = (sub?.notes || pay?.notes || {}) as Record<string, unknown>;
  const shopIdFromNotes = typeof notes.shopId === 'string' ? notes.shopId : '';
  const shopId =
    (subscriptionId && billingStore.shopIdByRazorpaySubId[subscriptionId]) || shopIdFromNotes;

  if (!shopId || !isValidShopId(shopId)) {
    return { handled: false, shopId: '', summary: `Ignored ${eventName} (unknown shopId)` };
  }

  let rec = billingStore.subscriptionsByShop[shopId];
  if (!rec) {
    rec = {
      shopId,
      shopName: typeof notes.shopName === 'string' ? notes.shopName : shopId,
      ownerUid: typeof notes.ownerUid === 'string' ? notes.ownerUid : '',
      razorpaySubscriptionId: subscriptionId,
      pendingReplacementSubscriptionId: '',
      supersededSubscriptionIds: [],
      pendingPlanChoice: notes.planChoice === 'immediate' ? 'immediate' : notes.planChoice === 'trial' ? 'trial' : null,
      razorpayPlanId: typeof sub?.plan_id === 'string' ? sub.plan_id : '',
      status: 'awaiting_autopay',
      trialUsed: false,
      trialStartedAt: null,
      trialEndsAt: null,
      scheduledFirstChargeAt: unixToIso(sub?.start_at),
      currentPeriodEnd: unixToIso(sub?.current_end),
      accessUntil: null,
      cancelRequestedAt: null,
      cancelPending: false,
      cancelledDuringTrial: false,
      noChargeAfterTrial: false,
      lastPaymentId: '',
      lastPaidAt: null,
      lastFailureReason: '',
      lastFailureAt: null,
      consentAcceptedAt: null,
      monthlyAmount: MONTHLY_PRICE_INR,
      gstPercent: getRazorpayConfig().gstPercent,
      gstAmount: getRazorpayConfig().gstAmount,
      totalMonthly: getRazorpayConfig().totalMonthly,
      mode: 'test',
      updatedAt: new Date().toISOString(),
      events: [],
    };
    billingStore.subscriptionsByShop[shopId] = rec;
  }

  // Normalize older persisted records
  if (!Array.isArray(rec.supersededSubscriptionIds)) rec.supersededSubscriptionIds = [];
  if (typeof rec.pendingReplacementSubscriptionId !== 'string') rec.pendingReplacementSubscriptionId = '';

  const nowIso = new Date().toISOString();
  const paymentId = typeof pay?.id === 'string' ? pay.id : '';
  const isSuperseded = Boolean(subscriptionId && rec.supersededSubscriptionIds.includes(subscriptionId));
  const isReplacement = Boolean(
    subscriptionId && rec.pendingReplacementSubscriptionId && subscriptionId === rec.pendingReplacementSubscriptionId,
  );

  // Guard against late webhooks from an old trial subscription cancelled during "End trial and pay now"
  if (isSuperseded) {
    const summary = `Superseded subscription ${subscriptionId} (${eventName}) — ignored so replacement billing stays intact`;
    const logEntry: WebhookLogEntry = {
      eventId,
      event: eventName,
      shopId,
      subscriptionId,
      paymentId,
      receivedAt: nowIso,
      summary,
    };
    rec.events = [logEntry, ...rec.events].slice(0, 50);
    billingStore.recentEvents = [logEntry, ...billingStore.recentEvents].slice(0, 200);
    billingStore.processedEventIds.push(eventId);
    if (billingStore.processedEventIds.length > 500) {
      billingStore.processedEventIds = billingStore.processedEventIds.slice(-500);
    }
    rec.updatedAt = nowIso;
    persistBillingStore();
    return { handled: true, shopId, summary };
  }

  if (subscriptionId) {
    if (!isReplacement) {
      rec.razorpaySubscriptionId = subscriptionId;
    }
    billingStore.shopIdByRazorpaySubId[subscriptionId] = shopId;
  }

  let summary = eventName;

  switch (eventName) {
    case 'subscription.authenticated': {
      rec.lastFailureReason = '';
      const isImmediatePlan = isReplacement || rec.pendingPlanChoice === 'immediate' || notes.planChoice === 'immediate';
      if (!isImmediatePlan && !rec.trialUsed) {
        const startAtIso = unixToIso(sub?.start_at) || new Date(Date.now() + TRIAL_MS).toISOString();
        rec.status = 'trial_active';
        rec.trialUsed = true;
        rec.trialStartedAt = nowIso;
        rec.trialEndsAt = startAtIso;
        rec.scheduledFirstChargeAt = startAtIso;
        rec.accessUntil = startAtIso;
        rec.pendingPlanChoice = null;
        summary = `AutoPay authorised · 7-day free trial started (ends ${startAtIso.slice(0, 10)})`;
      } else if (isImmediatePlan) {
        // Immediate subscription waits for subscription.activated / subscription.charged confirmation.
        summary = 'AutoPay authorised · Awaiting immediate Rs 999 payment confirmation';
      } else {
        summary = 'AutoPay authorised · Awaiting payment confirmation';
      }
      break;
    }
    case 'subscription.activated':
    case 'subscription.charged': {
      if (isReplacement) {
        rec.razorpaySubscriptionId = subscriptionId;
        rec.pendingReplacementSubscriptionId = '';
      }
      rec.status = 'active';
      rec.trialUsed = true;
      rec.pendingPlanChoice = null;
      rec.cancelPending = false;
      rec.cancelledDuringTrial = false;
      rec.noChargeAfterTrial = false;
      rec.lastFailureReason = '';
      rec.lastFailureAt = null;
      rec.currentPeriodEnd = unixToIso(sub?.current_end) || rec.currentPeriodEnd;
      rec.accessUntil = rec.currentPeriodEnd;
      if (paymentId) rec.lastPaymentId = paymentId;
      rec.lastPaidAt = nowIso;
      summary = `Payment verified (${eventName})${paymentId ? ` · ${paymentId}` : ''}`;
      break;
    }
    case 'subscription.pending':
    case 'subscription.halted':
    case 'payment.failed': {
      rec.status = 'payment_failed';
      rec.lastFailureAt = nowIso;
      rec.lastFailureReason =
        (typeof pay?.error_description === 'string' && pay.error_description) ||
        `Webhook reported ${eventName}`;
      summary = `Payment failed (${eventName}) · Products hidden`;
      break;
    }
    case 'subscription.cancelled': {
      if (isReplacement) {
        rec.pendingReplacementSubscriptionId = '';
      }
      const nowMs = Date.now();
      const inTrial = Boolean(rec.trialEndsAt && nowMs < Date.parse(rec.trialEndsAt));
      rec.status = 'cancelled';
      rec.cancelPending = false;
      if (inTrial && rec.trialEndsAt) {
        rec.cancelledDuringTrial = true;
        rec.noChargeAfterTrial = true;
        rec.accessUntil = rec.trialEndsAt;
        summary = `Cancelled during trial · No Rs 999 charge; access until ${rec.trialEndsAt.slice(0, 10)}`;
      } else {
        rec.accessUntil = unixToIso(sub?.current_end) || rec.currentPeriodEnd || nowIso;
        summary = `Subscription cancelled · Access until ${(rec.accessUntil || nowIso).slice(0, 10)}`;
      }
      break;
    }
    case 'subscription.completed':
    case 'subscription.expired': {
      rec.status = 'ended';
      rec.cancelPending = false;
      rec.accessUntil = nowIso;
      summary = `Subscription ended (${eventName}) · Products hidden`;
      break;
    }
    default: {
      summary = `Verified webhook received: ${eventName}`;
      break;
    }
  }

  rec.updatedAt = nowIso;
  const logEntry: WebhookLogEntry = {
    eventId,
    event: eventName,
    shopId,
    subscriptionId,
    paymentId,
    receivedAt: nowIso,
    summary,
  };
  rec.events = [logEntry, ...rec.events].slice(0, 50);
  billingStore.recentEvents = [logEntry, ...billingStore.recentEvents].slice(0, 200);
  billingStore.processedEventIds.push(eventId);
  if (billingStore.processedEventIds.length > 500) {
    billingStore.processedEventIds = billingStore.processedEventIds.slice(-500);
  }
  persistBillingStore();
  return { handled: true, shopId, summary };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // IMPORTANT: Webhook MUST receive raw bytes BEFORE express.json() for HMAC-SHA256 verification.
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const { webhookSecret } = getRazorpayConfig();
      if (!webhookSecret) {
        res.status(503).json({ error: 'Webhook secret not configured on server.' });
        return;
      }
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }
      let parsed: { event?: string; payload?: Record<string, unknown> };
      try {
        parsed = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          payload?: Record<string, unknown>;
        };
      } catch {
        res.status(400).json({ error: 'Invalid JSON payload.' });
        return;
      }
      const eventName = typeof parsed.event === 'string' ? parsed.event : '';
      const eventId =
        String(req.headers['x-razorpay-event-id'] || '') ||
        crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32);

      if (billingStore.processedEventIds.includes(eventId)) {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }

      const result = applyVerifiedWebhookEvent(eventId, eventName, parsed.payload || {});
      res.status(200).json({ received: true, handled: result.handled });
    },
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/auth/role', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await verifyCaller(req);
    if (!caller) {
      res.status(401).json({ role: 'guest' as ServerRole });
      return;
    }
    res.status(200).json({ role: caller.role });
  });

  app.get('/api/admin/access', requireAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ allowed: true });
  });

  // Public boolean-only shop billing eligibility map (no private billing info exposed).
  app.get('/api/billing/eligible-shops', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const nowMs = Date.now();
    const statuses: Record<string, boolean> = {};
    for (const [shopId, rec] of Object.entries(billingStore.subscriptionsByShop)) {
      statuses[shopId] = isBillingLiveForShop(rec, nowMs);
    }
    res.status(200).json({ statuses, checkedAt: nowMs });
  });

  app.get('/api/billing/status', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await verifyCaller(req);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Verified Google sign-in required.' });
      return;
    }
    const shopId = String(req.query.shopId || '').trim();
    if (!isValidShopId(shopId)) {
      res.status(400).json({ error: 'Valid shopId is required.' });
      return;
    }
    const shopCheck = await fetchShopViaCallerToken(caller.idToken, shopId);
    if (!shopCheck.ok) {
      res.status(shopCheck.status).json({ error: shopCheck.error });
      return;
    }
    if (caller.role !== 'admin' && shopCheck.shop.ownerUid !== caller.uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const rec = billingStore.subscriptionsByShop[shopId];
    res.status(200).json(buildPublicBillingPayload(shopId, shopCheck.shop.approved, rec));
  });

  app.post('/api/billing/subscriptions', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await verifyCaller(req);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Verified Google sign-in required.' });
      return;
    }
    const { shopId, consentAccepted, planChoice, startWithoutTrial } = (req.body || {}) as {
      shopId?: string;
      consentAccepted?: boolean;
      planChoice?: 'trial' | 'immediate';
      startWithoutTrial?: boolean;
    };
    const cleanShopId = String(shopId || '').trim();
    if (!isValidShopId(cleanShopId)) {
      res.status(400).json({ error: 'Valid shopId is required.' });
      return;
    }
    if (consentAccepted !== true) {
      res.status(400).json({ error: 'You must accept the billing terms and consent checkbox first.' });
      return;
    }

    const shopCheck = await fetchShopViaCallerToken(caller.idToken, cleanShopId);
    if (!shopCheck.ok) {
      res.status(shopCheck.status).json({ error: shopCheck.error });
      return;
    }
    if (shopCheck.shop.ownerUid !== caller.uid) {
      res.status(403).json({ error: 'Only the shop owner can authorise AutoPay.' });
      return;
    }
    if (!shopCheck.shop.approved) {
      res.status(400).json({
        error: 'Your shop must be approved by the admin before AutoPay can be authorised.',
      });
      return;
    }

    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error:
          'Razorpay TEST keys are not configured on the server yet. Set RAZORPAY_KEY_ID (rzp_test_...), RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in server secrets.',
      });
      return;
    }

    const existing = billingStore.subscriptionsByShop[cleanShopId];
    if (existing?.status === 'active') {
      res.status(409).json({ error: 'This shop already has an active subscription.' });
      return;
    }
    if (existing?.status === 'trial_active') {
      res.status(409).json({
        error:
          'This shop is already on a 7-day free trial. Use "End trial and pay now" to switch to immediate billing without duplicate charges.',
      });
      return;
    }

    const trialEligible = !existing?.trialUsed;
    const chosenPlan: 'trial' | 'immediate' =
      planChoice === 'immediate' || startWithoutTrial === true
        ? 'immediate'
        : planChoice === 'trial'
          ? 'trial'
          : trialEligible
            ? 'trial'
            : 'immediate';

    if (chosenPlan === 'trial' && !trialEligible) {
      res.status(409).json({
        error: 'One free trial per shop has already been used. Choose "Subscribe now" instead.',
        trialAlreadyUsed: true,
      });
      return;
    }

    // Reuse existing pending subscription for the same plan choice to avoid duplicate subscriptions.
    if (
      existing &&
      existing.status === 'awaiting_autopay' &&
      existing.razorpaySubscriptionId &&
      existing.pendingPlanChoice === chosenPlan &&
      (!existing.supersededSubscriptionIds ||
        !existing.supersededSubscriptionIds.includes(existing.razorpaySubscriptionId))
    ) {
      res.status(200).json({
        keyId: cfg.keyId,
        subscriptionId: existing.razorpaySubscriptionId,
        shopId: cleanShopId,
        shopName: shopCheck.shop.name,
        monthlyAmount: MONTHLY_PRICE_INR,
        gstPercent: cfg.gstPercent,
        gstAmount: cfg.gstAmount,
        totalMonthly: cfg.totalMonthly,
        isTrial: chosenPlan === 'trial',
        trialDays: chosenPlan === 'trial' ? TRIAL_DAYS : 0,
        firstChargeDateIso:
          existing.scheduledFirstChargeAt ||
          new Date(Date.now() + (chosenPlan === 'trial' ? TRIAL_MS : 0)).toISOString(),
        reused: true,
      });
      return;
    }

    try {
      // If switching from an awaiting_autopay subscription with a different plan choice, cancel the old one first.
      const supersededList = Array.isArray(existing?.supersededSubscriptionIds)
        ? [...existing.supersededSubscriptionIds]
        : [];
      if (
        existing &&
        existing.status === 'awaiting_autopay' &&
        existing.razorpaySubscriptionId &&
        !supersededList.includes(existing.razorpaySubscriptionId)
      ) {
        const cancelOld = await razorpayFetch(
          'POST',
          `/subscriptions/${encodeURIComponent(existing.razorpaySubscriptionId)}/cancel`,
          { cancel_at_cycle_end: 0 },
        );
        if (!cancelOld.ok) {
          const checkOld = await razorpayFetch(
            'GET',
            `/subscriptions/${encodeURIComponent(existing.razorpaySubscriptionId)}`,
          );
          const oldSt = String(checkOld.data.status || '');
          if (!['cancelled', 'completed', 'expired'].includes(oldSt)) {
            res.status(502).json({
              error:
                'Could not cancel the previous pending subscription before switching plans. Please try again.',
            });
            return;
          }
        }
        supersededList.push(existing.razorpaySubscriptionId);
      }

      const planId = await ensureRazorpayPlan();
      const startAtUnix =
        chosenPlan === 'trial' ? Math.floor(Date.now() / 1000) + TRIAL_SECONDS : undefined;
      const createBody: Record<string, unknown> = {
        plan_id: planId,
        total_count: 120,
        quantity: 1,
        customer_notify: 1,
        ...(startAtUnix ? { start_at: startAtUnix } : {}),
        notes: {
          shopId: cleanShopId,
          shopName: shopCheck.shop.name.slice(0, 80),
          ownerUid: caller.uid,
          planChoice: chosenPlan,
          mode: 'test',
        },
      };
      const created = await razorpayFetch('POST', '/subscriptions', createBody);
      if (!created.ok || typeof created.data.id !== 'string') {
        const errObj = created.data.error as { description?: string } | undefined;
        res.status(502).json({
          error: errObj?.description || 'Razorpay could not create the TEST subscription.',
        });
        return;
      }

      const subId = created.data.id;
      const firstChargeIso = startAtUnix
        ? new Date(startAtUnix * 1000).toISOString()
        : new Date().toISOString();
      const nowIso = new Date().toISOString();

      const nextRecord: ShopSubscriptionRecord = {
        shopId: cleanShopId,
        shopName: shopCheck.shop.name,
        ownerUid: caller.uid,
        razorpaySubscriptionId: subId,
        pendingReplacementSubscriptionId: '',
        supersededSubscriptionIds: supersededList,
        pendingPlanChoice: chosenPlan,
        razorpayPlanId: planId,
        // Never mark active/trial_active here: ONLY signature-verified webhooks change status.
        status: 'awaiting_autopay',
        trialUsed: Boolean(existing?.trialUsed),
        trialStartedAt: existing?.trialStartedAt || null,
        trialEndsAt: existing?.trialEndsAt || null,
        scheduledFirstChargeAt: firstChargeIso,
        currentPeriodEnd: null,
        accessUntil: existing?.accessUntil || null,
        cancelRequestedAt: null,
        cancelPending: false,
        cancelledDuringTrial: Boolean(existing?.cancelledDuringTrial),
        noChargeAfterTrial: Boolean(existing?.noChargeAfterTrial),
        lastPaymentId: existing?.lastPaymentId || '',
        lastPaidAt: existing?.lastPaidAt || null,
        lastFailureReason: existing?.lastFailureReason || '',
        lastFailureAt: existing?.lastFailureAt || null,
        consentAcceptedAt: nowIso,
        monthlyAmount: MONTHLY_PRICE_INR,
        gstPercent: cfg.gstPercent,
        gstAmount: cfg.gstAmount,
        totalMonthly: cfg.totalMonthly,
        mode: 'test',
        updatedAt: nowIso,
        events: existing?.events || [],
      };

      billingStore.subscriptionsByShop[cleanShopId] = nextRecord;
      billingStore.shopIdByRazorpaySubId[subId] = cleanShopId;
      persistBillingStore();

      res.status(200).json({
        keyId: cfg.keyId,
        subscriptionId: subId,
        shopId: cleanShopId,
        shopName: shopCheck.shop.name,
        monthlyAmount: MONTHLY_PRICE_INR,
        gstPercent: cfg.gstPercent,
        gstAmount: cfg.gstAmount,
        totalMonthly: cfg.totalMonthly,
        isTrial: chosenPlan === 'trial',
        trialDays: chosenPlan === 'trial' ? TRIAL_DAYS : 0,
        firstChargeDateIso: firstChargeIso,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to start Razorpay subscription.',
      });
    }
  });

  // Path 3: "End trial and pay now" — cancels scheduled trial subscription FIRST to prevent double charge,
  // reuses any in-flight replacement subscription, and waits for verified webhook to activate.
  app.post('/api/billing/subscriptions/end-trial', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await verifyCaller(req);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Verified Google sign-in required.' });
      return;
    }
    const { shopId, consentAccepted } = (req.body || {}) as {
      shopId?: string;
      consentAccepted?: boolean;
    };
    const cleanShopId = String(shopId || '').trim();
    if (!isValidShopId(cleanShopId)) {
      res.status(400).json({ error: 'Valid shopId is required.' });
      return;
    }
    if (consentAccepted !== true) {
      res.status(400).json({ error: 'You must accept the payment consent checkbox first.' });
      return;
    }
    const shopCheck = await fetchShopViaCallerToken(caller.idToken, cleanShopId);
    if (!shopCheck.ok) {
      res.status(shopCheck.status).json({ error: shopCheck.error });
      return;
    }
    if (shopCheck.shop.ownerUid !== caller.uid) {
      res.status(403).json({ error: 'Only the shop owner can switch billing.' });
      return;
    }
    if (!shopCheck.shop.approved) {
      res.status(400).json({ error: 'Your shop must be approved before changing plans.' });
      return;
    }
    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'Razorpay TEST keys are not configured on the server yet.',
      });
      return;
    }

    if (endTrialInFlight.has(cleanShopId)) {
      res.status(409).json({
        error: 'A plan switch is already in progress for this shop. Please wait a moment.',
      });
      return;
    }

    const rec = billingStore.subscriptionsByShop[cleanShopId];
    if (!rec) {
      res.status(404).json({ error: 'No active trial found for this shop.' });
      return;
    }
    if (rec.status === 'active') {
      res.status(409).json({ error: 'This shop already has an active paid subscription.' });
      return;
    }
    if (rec.status !== 'trial_active' && !rec.pendingReplacementSubscriptionId) {
      res.status(409).json({
        error: 'Only a shop currently in a free trial can use "End trial and pay now".',
      });
      return;
    }

    endTrialInFlight.add(cleanShopId);
    try {
      // Idempotency: if a replacement immediate subscription already exists, reuse it instead of creating a second one.
      if (rec.pendingReplacementSubscriptionId) {
        res.status(200).json({
          keyId: cfg.keyId,
          subscriptionId: rec.pendingReplacementSubscriptionId,
          replacedSubscriptionId: rec.razorpaySubscriptionId,
          reused: true,
          shopId: cleanShopId,
          shopName: shopCheck.shop.name,
          monthlyAmount: MONTHLY_PRICE_INR,
          gstPercent: cfg.gstPercent,
          gstAmount: cfg.gstAmount,
          totalMonthly: cfg.totalMonthly,
          isTrial: false,
          trialDays: 0,
          firstChargeDateIso: new Date().toISOString(),
        });
        return;
      }

      if (!Array.isArray(rec.supersededSubscriptionIds)) rec.supersededSubscriptionIds = [];
      const oldSubId = rec.razorpaySubscriptionId;

      // Step 1: Cancel the scheduled trial subscription FIRST so it can never charge Rs 999 later.
      if (oldSubId && !rec.supersededSubscriptionIds.includes(oldSubId)) {
        const cancelRes = await razorpayFetch(
          'POST',
          `/subscriptions/${encodeURIComponent(oldSubId)}/cancel`,
          { cancel_at_cycle_end: 0 },
        );
        if (!cancelRes.ok) {
          const checkOld = await razorpayFetch('GET', `/subscriptions/${encodeURIComponent(oldSubId)}`);
          const oldStatus = String(checkOld.data.status || '');
          if (!['cancelled', 'completed', 'expired'].includes(oldStatus)) {
            res.status(502).json({
              error:
                'Could not cancel the scheduled trial subscription first. No new charge was created so you will not be charged twice.',
            });
            return;
          }
        }
        // Mark superseded BEFORE creating replacement so any late cancelled webhook won't disrupt the new subscription.
        rec.supersededSubscriptionIds.push(oldSubId);
        rec.noChargeAfterTrial = true;
        persistBillingStore();
      }

      // Step 2: Create ONE immediate subscription (no start_at -> charges Rs 999 immediately in Checkout).
      const planId = await ensureRazorpayPlan();
      const created = await razorpayFetch('POST', '/subscriptions', {
        plan_id: planId,
        total_count: 120,
        quantity: 1,
        customer_notify: 1,
        notes: {
          shopId: cleanShopId,
          shopName: shopCheck.shop.name.slice(0, 80),
          ownerUid: caller.uid,
          planChoice: 'immediate',
          replacesSubscriptionId: oldSubId,
          mode: 'test',
        },
      });
      if (!created.ok || typeof created.data.id !== 'string') {
        const errObj = created.data.error as { description?: string } | undefined;
        res.status(502).json({
          error:
            errObj?.description ||
            'Your scheduled trial was cancelled to prevent double charging, but the new subscription could not be created. Please click "Subscribe now" to finish.',
        });
        return;
      }

      const newSubId = created.data.id;
      const nowIso = new Date().toISOString();
      rec.pendingReplacementSubscriptionId = newSubId;
      rec.pendingPlanChoice = 'immediate';
      rec.consentAcceptedAt = nowIso;
      rec.updatedAt = nowIso;
      billingStore.shopIdByRazorpaySubId[newSubId] = cleanShopId;
      persistBillingStore();

      res.status(200).json({
        keyId: cfg.keyId,
        subscriptionId: newSubId,
        replacedSubscriptionId: oldSubId,
        reused: false,
        shopId: cleanShopId,
        shopName: shopCheck.shop.name,
        monthlyAmount: MONTHLY_PRICE_INR,
        gstPercent: cfg.gstPercent,
        gstAmount: cfg.gstAmount,
        totalMonthly: cfg.totalMonthly,
        isTrial: false,
        trialDays: 0,
        firstChargeDateIso: nowIso,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to switch from trial to paid plan.',
      });
    } finally {
      endTrialInFlight.delete(cleanShopId);
    }
  });

  app.post('/api/billing/subscriptions/cancel', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await verifyCaller(req);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Verified Google sign-in required.' });
      return;
    }
    const { shopId } = (req.body || {}) as { shopId?: string };
    const cleanShopId = String(shopId || '').trim();
    if (!isValidShopId(cleanShopId)) {
      res.status(400).json({ error: 'Valid shopId is required.' });
      return;
    }
    const shopCheck = await fetchShopViaCallerToken(caller.idToken, cleanShopId);
    if (!shopCheck.ok) {
      res.status(shopCheck.status).json({ error: shopCheck.error });
      return;
    }
    if (caller.role !== 'admin' && shopCheck.shop.ownerUid !== caller.uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const rec = billingStore.subscriptionsByShop[cleanShopId];
    if (!rec || !rec.razorpaySubscriptionId) {
      res.status(404).json({ error: 'No subscription found for this shop.' });
      return;
    }
    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      res.status(503).json({ error: 'Razorpay TEST keys are not configured on the server.' });
      return;
    }

    // During trial, cancel immediately on Razorpay (0) so the scheduled Rs 999 charge never fires.
    // On an active paid cycle, cancel at end of cycle (1).
    const inTrialWindow =
      rec.status === 'trial_active' ||
      rec.status === 'awaiting_autopay' ||
      Boolean(rec.trialEndsAt && Date.now() < Date.parse(rec.trialEndsAt));
    const cancelAtCycleEnd = inTrialWindow ? 0 : 1;

    const cancelled = await razorpayFetch(
      'POST',
      `/subscriptions/${encodeURIComponent(rec.razorpaySubscriptionId)}/cancel`,
      { cancel_at_cycle_end: cancelAtCycleEnd },
    );
    if (!cancelled.ok) {
      const errObj = cancelled.data.error as { description?: string } | undefined;
      res.status(502).json({
        error: errObj?.description || 'Razorpay could not cancel the subscription right now.',
      });
      return;
    }

    // Do NOT change payment/subscription status here — wait for signature-verified webhook!
    rec.cancelPending = true;
    rec.cancelRequestedAt = new Date().toISOString();
    rec.updatedAt = rec.cancelRequestedAt;
    persistBillingStore();

    res.status(200).json({
      requested: true,
      inTrialWindow,
      message: inTrialWindow
        ? 'Cancellation requested with Razorpay. Once the webhook confirms, no Rs 999 charge will occur and access stays until your trial ends.'
        : 'Cancellation requested for the end of the current billing cycle. Waiting for Razorpay webhook confirmation.',
    });
  });

  app.get('/api/admin/billing', requireAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getRazorpayConfig();
    const nowMs = Date.now();
    const subscriptions = Object.values(billingStore.subscriptionsByShop).map((rec) => ({
      shopId: rec.shopId,
      shopName: rec.shopName,
      ownerUid: rec.ownerUid,
      razorpaySubscriptionId: rec.razorpaySubscriptionId,
      status: rec.status,
      live: isBillingLiveForShop(rec, nowMs),
      trialUsed: rec.trialUsed,
      trialEndsAt: rec.trialEndsAt,
      scheduledFirstChargeAt: rec.scheduledFirstChargeAt,
      currentPeriodEnd: rec.currentPeriodEnd,
      accessUntil: rec.accessUntil,
      cancelPending: rec.cancelPending,
      cancelledDuringTrial: rec.cancelledDuringTrial,
      noChargeAfterTrial: rec.noChargeAfterTrial,
      lastPaymentId: rec.lastPaymentId,
      lastPaidAt: rec.lastPaidAt,
      lastFailureReason: rec.lastFailureReason,
      updatedAt: rec.updatedAt,
    }));
    res.status(200).json({
      mode: 'test',
      configured: cfg.configured,
      keyMode: cfg.isTestKey ? 'test' : cfg.keyId ? 'invalid_non_test' : 'unconfigured',
      monthlyAmount: MONTHLY_PRICE_INR,
      gstPercent: cfg.gstPercent,
      gstAmount: cfg.gstAmount,
      totalMonthly: cfg.totalMonthly,
      subscriptions,
      recentEvents: billingStore.recentEvents.slice(0, 40),
    });
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
