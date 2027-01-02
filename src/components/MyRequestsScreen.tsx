import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { formatINR } from '../lib/rulesEngine';
import { fetchMyItemRequests, signInWithGoogle } from '../lib/firebase';
import type { ItemRequestRecord, ItemRequestStatus } from '../types';

interface MyRequestsScreenProps {
  user: User | null;
  authReady: boolean;
  onOpenCatalog: () => void;
}

const STATUS_LABELS: Record<ItemRequestStatus, string> = {
  new: 'New',
  confirmed: 'Confirmed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
};

function formatRequestDate(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    try {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }
  return '';
}

export const MyRequestsScreen: React.FC<MyRequestsScreenProps> = ({
  user,
  authReady,
  onOpenCatalog,
}) => {
  const [requests, setRequests] = useState<ItemRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const loadRequests = async () => {
    if (!user) {
      setRequests([]);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyItemRequests();
      setRequests(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    void loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <section>
      <div className="section-head">
        <div>
          <h1 className="section-title">My Requests</h1>
          <p className="section-sub">
            Track local shop item requests you submitted. No payment is collected online — delivery
            and charges are confirmed by phone.
          </p>
        </div>
        {user && requests.length > 0 && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void loadRequests()}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      {!authReady ? (
        <div className="empty-state">
          <p className="empty-state-desc">Checking your sign-in status…</p>
        </div>
      ) : !user ? (
        <div className="empty-state">
          <h2 className="empty-state-title">Sign in to view your requests</h2>
          <p className="empty-state-desc">
            Requests are linked to your Google account so only you can view them.
          </p>
          {error && (
            <div style={{ color: 'var(--danger)', fontSize: 13.5 }} role="alert">
              {error}
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleSignIn()}
            disabled={signingIn}
          >
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
        </div>
      ) : (
        <>
          {error && (
            <div className="panel" style={{ marginBottom: 16, borderColor: 'var(--danger)' }} role="alert">
              <div style={{ color: 'var(--danger)', fontSize: 13.5 }}>{error}</div>
            </div>
          )}

          {loading ? (
            <div className="empty-state">
              <p className="empty-state-desc">Loading your requests…</p>
            </div>
          ) : requests.length === 0 ? (
            <div className="empty-state">
              <h2 className="empty-state-title">No item requests yet</h2>
              <p className="empty-state-desc">
                Browse available local shop items and select “Request this item” to send a request.
              </p>
              <button type="button" className="btn btn-primary" onClick={onOpenCatalog}>
                Browse catalog
              </button>
            </div>
          ) : (
            <div className="record-list">
              {requests.map((req) => {
                const dateStr = formatRequestDate(req.createdAt);
                const meta = [
                  req.shopName,
                  req.area || null,
                  req.shopDelivers ? 'Delivers' : 'Pickup / check by phone',
                  dateStr || null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div key={req.id} className="record-card">
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 10,
                      }}
                    >
                      <div>
                        <h2
                          style={{
                            margin: 0,
                            fontFamily: 'var(--font-serif)',
                            fontSize: 22,
                            fontWeight: 400,
                          }}
                        >
                          {req.productName}
                        </h2>
                        <div style={{ color: 'var(--ink-muted)', fontSize: 13.5, marginTop: 4 }}>
                          {meta}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--brand)' }}>
                          {STATUS_LABELS[req.status] || req.status}
                        </div>
                        <div
                          className="tabular-nums"
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: 21,
                            fontWeight: 400,
                          }}
                        >
                          {formatINR(req.productPrice)}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        borderTop: '1px solid var(--border)',
                        paddingTop: 10,
                        display: 'grid',
                        gap: 4,
                        fontSize: 13.5,
                      }}
                    >
                      <div>
                        <span style={{ color: 'var(--ink-muted)' }}>Contact:</span>{' '}
                        {req.customerName} · {req.phone}
                      </div>
                      <div>
                        <span style={{ color: 'var(--ink-muted)' }}>Address:</span> {req.address}
                      </div>
                      {req.notes && (
                        <div>
                          <span style={{ color: 'var(--ink-muted)' }}>Note:</span> {req.notes}
                        </div>
                      )}
                      {req.adminNote && (
                        <div>
                          <span style={{ color: 'var(--ink-muted)' }}>Shop / order update:</span>{' '}
                          {req.adminNote}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};
