import type { User } from 'firebase/auth';
import React, { useCallback, useEffect, useState } from 'react';
import {
  createItemRequestDoc,
  fetchMyItemRequests,
  getTimeMs,
  recordAnalyticsEvent,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import { formatINR } from '../lib/rulesEngine';
import {
  MAX_ADDRESS_LEN,
  MAX_NOTE_LEN,
  MAX_PHONE_LEN,
  MAX_SHOP_NAME_LEN,
  REQUEST_CONSENT_TEXT,
  validateItemRequestDraft,
} from '../lib/validation';
import type { ItemRequestRecord, ItemRequestStatus, ProductRecord } from '../types';

function formatRequestDate(ts: unknown): string {
  const ms = getTimeMs(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getStatusLabel(status: ItemRequestStatus): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'confirmed':
      return 'Confirmed';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    case 'returned':
      return 'Returned';
  }
}

export function getStatusColor(status: ItemRequestStatus): string {
  switch (status) {
    case 'new':
      return 'var(--gold)';
    case 'confirmed':
      return 'var(--brand)';
    case 'delivered':
      return 'var(--emerald)';
    case 'cancelled':
    case 'returned':
      return 'var(--danger)';
  }
}

export function RequestItemModal({
  product,
  user,
  onClose,
  onViewMyRequests,
  onNotify,
}: {
  product: ProductRecord | null;
  user: User | null;
  onClose: () => void;
  onViewMyRequests: () => void;
  onNotify: (msg: string) => void;
}) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setCustomerName(user?.displayName || '');
      setPhone('');
      setAddress('');
      setNotes('');
      setConsentGiven(false);
      setErrorMsg('');
      setSubmittedId(null);
    }
  }, [product, user?.displayName]);

  if (!product) return null;

  const handleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const check = validateItemRequestDraft({
      customerName,
      phone,
      address,
      notes,
      consentGiven,
    });
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setSubmitting(true);
    try {
      const id = await createItemRequestDoc(product, check.data);
      void recordAnalyticsEvent({
        eventType: 'order_request',
        category: product.category,
        sourceType: 'local_shop',
        area: product.area,
        productId: product.id,
        isAffiliate: false,
      });
      setSubmittedId(id);
      onNotify('Item request submitted — no payment taken');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not submit request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3 className="modal-title">Request this item</h3>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            Close
          </button>
        </div>

        <div
          style={{
            background: '#fcfaf7',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: 14,
            marginBottom: 16,
          }}
        >
          <div className="meta-line" style={{ fontSize: 12.5 }}>
            <span style={{ color: 'var(--gold)', fontWeight: 600 }}>Local shop</span>
            <span aria-hidden="true">·</span>
            <span>{product.shopName}</span>
            <span aria-hidden="true">·</span>
            <span>{product.area}</span>
            <span aria-hidden="true">·</span>
            <span>Delivers: {product.delivers ? 'Yes' : 'No'}</span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: 12,
              marginTop: 4,
            }}
          >
            <strong style={{ fontSize: 16 }}>{product.name}</strong>
            <strong className="tabular-nums" style={{ color: 'var(--brand)', fontSize: 17 }}>
              {formatINR(product.price)}
            </strong>
          </div>
          {product.isSample && (
            <div style={{ fontSize: 12, color: '#5c4313', marginTop: 4 }}>
              Sample preview item — requests are still saved privately to test the workflow.
            </div>
          )}
        </div>

        <div className="notice-line" style={{ marginBottom: 16, fontSize: 13.5 }}>
          <span>
            <strong>No payment is taken online.</strong> Delivery availability, final price, and
            any delivery charges will be confirmed by phone.
          </span>
        </div>

        {submittedId ? (
          <div>
            <h4 style={{ margin: '0 0 8px', fontSize: 22, color: 'var(--emerald)' }}>
              Request sent
            </h4>
            <p style={{ margin: '0 0 12px', color: 'var(--ink-muted)', fontSize: 14.5 }}>
              Your request reference is <strong>{submittedId}</strong>. Status is{' '}
              <strong>New</strong>. Delivery and any charges will be confirmed by phone — no
              payment has been charged.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Done
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onViewMyRequests();
                }}
              >
                View My Requests
              </button>
            </div>
          </div>
        ) : !user ? (
          <div>
            <p style={{ color: 'var(--ink-muted)', marginTop: 0, fontSize: 14.5 }}>
              Sign in with Google so you can track this request privately. You only need to sign in
              to request items from local shops — browsing stays open without an account.
            </p>
            {errorMsg && (
              <p style={{ color: 'var(--danger)', fontSize: 13.5 }}>{errorMsg}</p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="btn btn-soft" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={signingIn}
                onClick={() => void handleSignIn()}
              >
                {signingIn ? 'Signing in…' : 'Sign in with Google'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              Signed in as <strong style={{ color: 'var(--ink)' }}>{user.email}</strong>
            </div>

            <div>
              <label className="field-hint">Full name *</label>
              <input
                className="text-input"
                required
                maxLength={MAX_SHOP_NAME_LEN}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your name"
              />
            </div>

            <div>
              <label className="field-hint">Phone number *</label>
              <input
                className="text-input"
                type="tel"
                required
                maxLength={MAX_PHONE_LEN}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div>
              <label className="field-hint">Delivery / contact address *</label>
              <textarea
                className="text-input"
                rows={3}
                required
                maxLength={MAX_ADDRESS_LEN}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Flat, building, street, area, pin code"
              />
            </div>

            <div>
              <label className="field-hint">Optional note (size, preferred call time)</label>
              <input
                className="text-input"
                maxLength={MAX_NOTE_LEN}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Call after 5 PM, looking for size M"
              />
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                fontSize: 13,
                color: 'var(--ink)',
                cursor: 'pointer',
                background: '#fcfaf7',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 12,
              }}
            >
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>{REQUEST_CONSENT_TEXT}</span>
            </label>

            {errorMsg && (
              <p style={{ color: 'var(--danger)', fontSize: 13.5, margin: 0 }}>{errorMsg}</p>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
              <button type="button" className="btn btn-soft" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Sending…' : 'Submit Request (No Payment)'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function MyRequestsModal({
  open,
  user,
  onClose,
}: {
  open: boolean;
  user: User | null;
  onClose: () => void;
}) {
  const [requests, setRequests] = useState<ItemRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchMyItemRequests();
      setRequests(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not load your requests.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && user) {
      void load();
    }
  }, [open, user, load]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 680 }}>
        <div className="modal-head">
          <h3 className="modal-title">My item requests</h3>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            Close
          </button>
        </div>

        {!user ? (
          <div>
            <p style={{ color: 'var(--ink-muted)', marginTop: 0 }}>
              Sign in with Google to view your own local shop requests. You will only see requests
              submitted from your account.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                void signInWithGoogle().catch((err) =>
                  setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.'),
                );
              }}
            >
              Sign in with Google
            </button>
            {errorMsg && (
              <p style={{ color: 'var(--danger)', fontSize: 13.5, marginTop: 10 }}>{errorMsg}</p>
            )}
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 14,
                fontSize: 13,
                color: 'var(--ink-muted)',
              }}
            >
              <span>
                Signed in as <strong style={{ color: 'var(--ink)' }}>{user.email}</strong> · Only
                your own requests are visible
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                  disabled={loading}
                  onClick={() => void load()}
                >
                  Refresh
                </button>
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
                  onClick={() => void signOutUser()}
                >
                  Sign out
                </button>
              </div>
            </div>

            {errorMsg && (
              <p style={{ color: 'var(--danger)', fontSize: 13.5 }}>{errorMsg}</p>
            )}

            {loading ? (
              <p style={{ color: 'var(--ink-muted)' }}>Loading your requests…</p>
            ) : requests.length === 0 ? (
              <p style={{ color: 'var(--ink-muted)' }}>
                No item requests submitted yet. Use &ldquo;Request this item&rdquo; on any local
                shop listing to request availability and delivery confirmation by phone.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="panel"
                    style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        alignItems: 'baseline',
                      }}
                    >
                      <strong style={{ fontSize: 16 }}>{r.productName}</strong>
                      <strong
                        style={{
                          fontSize: 13,
                          color: getStatusColor(r.status),
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {getStatusLabel(r.status)}
                      </strong>
                    </div>
                    <div className="meta-line" style={{ fontSize: 12.5 }}>
                      <span>{r.shopName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.area}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatINR(r.productPrice)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRequestDate(r.createdAt)}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                      Phone: {r.phone} · Address: {r.address}
                    </div>
                    {r.notes && (
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                        Your note: {r.notes}
                      </div>
                    )}
                    {r.adminNote && (
                      <div
                        style={{
                          fontSize: 12.5,
                          color: 'var(--brand)',
                          background: 'var(--brand-soft)',
                          padding: '6px 10px',
                          borderRadius: 8,
                        }}
                      >
                        Update: {r.adminNote}
                      </div>
                    )}
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      No payment taken online — delivery and charges confirmed by phone.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
