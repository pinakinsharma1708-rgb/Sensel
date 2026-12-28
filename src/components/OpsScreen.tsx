import React, { useState } from 'react';
import { formatINR } from '../lib/rulesEngine';
import type {
  InvoiceRecord,
  PaymentRecord,
  SaleRecord,
  SessionRecord,
  StoreRecord,
  SubscriptionRecord,
  UserProfile,
} from '../types';

interface OpsScreenProps {
  currentUser: UserProfile;
  currentStore: StoreRecord;
  sessions: SessionRecord[];
  sales: SaleRecord[];
  invoices: InvoiceRecord[];
  team: UserProfile[];
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  onOpenOutcome: (sessionId: string) => void;
  onInviteEmail: (email: string, role: 'staff' | 'owner') => Promise<boolean>;
  onAdminRecordBilling: (plan: string, amountInr: number) => Promise<void>;
}

export function OpsScreen({
  currentUser,
  currentStore,
  sessions,
  sales,
  invoices,
  team,
  subscriptions,
  payments,
  onOpenOutcome,
  onInviteEmail,
  onAdminRecordBilling,
}: OpsScreenProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'staff' | 'owner'>('staff');
  const [inviting, setInviting] = useState(false);

  const [adminPlan, setAdminPlan] = useState('Atelier Pro');
  const [adminAmount, setAdminAmount] = useState(9999);
  const [writingBilling, setWritingBilling] = useState(false);

  const canInvite = currentUser.role === 'owner' || currentUser.role === 'admin';
  const isAdmin = currentUser.role === 'admin';

  const invitedEntries = Object.entries(currentStore.invites || {}).filter(
    ([em]) => !team.some((u) => u.email.toLowerCase() === em.toLowerCase()),
  );

  const handleInvite = async () => {
    setInviting(true);
    try {
      const ok = await onInviteEmail(inviteEmail, inviteRole);
      if (ok) setInviteEmail('');
    } finally {
      setInviting(false);
    }
  };

  const handleBilling = async () => {
    setWritingBilling(true);
    try {
      await onAdminRecordBilling(adminPlan, adminAmount);
    } finally {
      setWritingBilling(false);
    }
  };

  return (
    <section className="screen">
      <div className="section-head">
        <div>
          <h2 className="section-title">Store Operations, Sessions &amp; Billing</h2>
          <p className="section-sub">
            All saved styling sessions, bought/not-bought outcomes, invoices, and team access.
          </p>
        </div>
      </div>

      <div className="ops-grid">
        <div className="card">
          <div className="field-label">
            <span>Saved Styling Sessions &amp; Outcomes</span>
            <span className="field-hint">sessions</span>
          </div>
          {sessions.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              No styling sessions saved yet.
            </div>
          ) : (
            sessions.slice(0, 12).map((s) => {
              const badgeStyle: React.CSSProperties =
                s.outcome === 'bought'
                  ? { background: 'var(--emerald-soft)', color: 'var(--emerald)' }
                  : s.outcome === 'not_bought'
                    ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                    : {};
              const outcomeLabel =
                s.outcome === 'bought'
                  ? `BOUGHT • ${formatINR(s.billAmount)}`
                  : s.outcome === 'not_bought'
                    ? 'NOT BOUGHT'
                    : 'PENDING OUTCOME';
              const canEditOutcome = s.outcome === 'pending' || canInvite;

              return (
                <div key={s.id} className="list-row">
                  <div>
                    <strong>{s.occasion}</strong> • Target {formatINR(s.budget)} •{' '}
                    {s.staffEmail}
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {s.outcomeReason
                        ? `Reason: ${s.outcomeReason}`
                        : `${(s.reactions || []).length} interaction(s) logged`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="badge" style={badgeStyle}>
                      {outcomeLabel}
                    </span>
                    {canEditOutcome && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                        onClick={() => onOpenOutcome(s.id)}
                      >
                        Record
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="card">
          <div className="field-label">
            <span>Sales &amp; Invoices</span>
            <span className="field-hint">sales &amp; invoices</span>
          </div>
          {sales.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              No sales recorded yet.
            </div>
          ) : (
            sales.slice(0, 6).map((s) => (
              <div key={s.id} className="list-row">
                <div>
                  <strong>{s.customerName}</strong> • {s.lookTitle}
                </div>
                <strong>{formatINR(s.totalAmount)}</strong>
              </div>
            ))
          )}
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--ink-muted)',
              margin: '12px 0 6px',
            }}
          >
            Invoices
          </div>
          {invoices.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              No invoices issued yet.
            </div>
          ) : (
            invoices.slice(0, 6).map((inv) => (
              <div key={inv.id} className="list-row">
                <div>
                  <strong>{inv.invoiceNumber}</strong> • {inv.customerName}
                </div>
                <span>
                  {formatINR(inv.totalAmount)} ({inv.status})
                </span>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="field-label">
            <span>Store Team &amp; Invites</span>
            <span className="field-hint">stores &amp; users</span>
          </div>
          {team.map((u) => (
            <div key={u.id} className="list-row">
              <div>
                <strong>{u.displayName || u.email}</strong>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{u.email}</div>
              </div>
              <span className="badge">{u.role.toUpperCase()}</span>
            </div>
          ))}
          {invitedEntries.map(([em, role]) => (
            <div key={em} className="list-row" style={{ borderStyle: 'dashed' }}>
              <div>
                <strong>{em}</strong>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Pending Google sign-in
                </div>
              </div>
              <span className="badge">INVITED: {role.toUpperCase()}</span>
            </div>
          ))}

          {canInvite && (
            <div
              style={{
                marginTop: 14,
                paddingTop: 14,
                borderTop: '1px solid var(--border)',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                Invite Staff / Co-Owner Email
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="email"
                  className="text-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="stylist@store.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
                <select
                  className="select-input"
                  style={{ width: 120 }}
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'staff' | 'owner')}
                >
                  <option value="staff">Staff</option>
                  <option value="owner">Owner</option>
                </select>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleInvite}
                  disabled={inviting}
                >
                  {inviting ? 'Inviting…' : 'Invite'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="field-label">
            <span>Subscription &amp; Payments</span>
            <span className="field-hint">Server / Admin write-only</span>
          </div>
          {subscriptions.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              No subscription records yet.
            </div>
          ) : (
            subscriptions.map((sub) => (
              <div key={sub.id} className="list-row">
                <div>
                  <strong>{sub.plan}</strong> ({sub.status})
                </div>
                <strong>{formatINR(sub.amountInr)}</strong>
              </div>
            ))
          )}
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--ink-muted)',
              margin: '12px 0 6px',
            }}
          >
            Recent Payments
          </div>
          {payments.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              No payments recorded yet.
            </div>
          ) : (
            payments.map((p) => (
              <div key={p.id} className="list-row">
                <div>
                  {p.method || 'UPI/Card'} • {p.status}
                </div>
                <strong>{formatINR(p.amountInr)}</strong>
              </div>
            ))
          )}

          {isAdmin && (
            <div
              style={{
                marginTop: 14,
                paddingTop: 14,
                borderTop: '1px solid var(--border)',
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  marginBottom: 8,
                  color: 'var(--brand)',
                }}
              >
                Admin Only: Record Subscription / Payment
              </div>
              <div className="form-row-2">
                <input
                  type="text"
                  className="text-input"
                  value={adminPlan}
                  onChange={(e) => setAdminPlan(e.target.value)}
                  maxLength={80}
                />
                <input
                  type="number"
                  className="text-input"
                  value={adminAmount}
                  min={1}
                  onChange={(e) => setAdminAmount(Number(e.target.value))}
                />
              </div>
              <button
                type="button"
                className="btn btn-gold"
                onClick={handleBilling}
                disabled={writingBilling}
              >
                {writingBilling ? 'Writing…' : 'Write Subscription & Payment'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
