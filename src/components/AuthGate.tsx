import React, { useState } from 'react';

interface AuthGateProps {
  loading: boolean;
  signingIn: boolean;
  deniedEmail: string | null;
  deniedMessage: string | null;
  needsAdminBootstrap: boolean;
  bootstrapEmail: string | null;
  bootstrapping: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onBootstrapStore: (storeName: string, city: string) => void;
}

export function AuthGate({
  loading,
  signingIn,
  deniedEmail,
  deniedMessage,
  needsAdminBootstrap,
  bootstrapEmail,
  bootstrapping,
  onSignIn,
  onSignOut,
  onBootstrapStore,
}: AuthGateProps) {
  const [storeName, setStoreName] = useState('SENSEL Flagship Atelier');
  const [city, setCity] = useState('Mumbai');

  return (
    <div className="auth-gate">
      <div className="auth-card">
        <div className="auth-logo">S</div>
        <h1 className="brand-title" style={{ fontSize: 28, marginBottom: 6 }}>
          SENSEL
        </h1>
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 15 }}>
          In-Store Bridal &amp; Festive Styling Companion
        </p>

        {loading ? (
          <div style={{ marginTop: 22, color: 'var(--ink-muted)', fontSize: 14.5 }}>
            Checking store access…
          </div>
        ) : needsAdminBootstrap ? (
          <form
            style={{ marginTop: 20, textAlign: 'left' }}
            onSubmit={(e) => {
              e.preventDefault();
              onBootstrapStore(storeName.trim() || 'SENSEL Flagship Atelier', city.trim() || 'Mumbai');
            }}
          >
            <div
              style={{
                background: 'var(--gold-soft)',
                border: '1px solid #e3c894',
                borderRadius: 'var(--radius-md)',
                padding: 12,
                fontSize: 13,
                color: '#6b4c14',
                marginBottom: 14,
              }}
            >
              <strong>Admin Setup:</strong> Signed in as <strong>{bootstrapEmail}</strong>. Create your first store to enter SENSEL.
            </div>
            <label className="field-label" style={{ marginBottom: 6 }}>
              Store Name
            </label>
            <input
              type="text"
              className="text-input"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              maxLength={120}
              required
              style={{ marginBottom: 12 }}
            />
            <label className="field-label" style={{ marginBottom: 6 }}>
              City / Branch
            </label>
            <input
              type="text"
              className="text-input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              maxLength={80}
              style={{ marginBottom: 16 }}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={bootstrapping}
            >
              {bootstrapping ? 'Creating Store…' : 'Create Store & Enter SENSEL'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', marginTop: 10 }}
              onClick={onSignOut}
              disabled={bootstrapping}
            >
              Sign Out
            </button>
          </form>
        ) : deniedEmail ? (
          <div style={{ marginTop: 18 }}>
            <div
              style={{
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                padding: 14,
                borderRadius: 'var(--radius-md)',
                fontSize: 14,
                textAlign: 'left',
              }}
            >
              <strong>Access Restricted — Invite Required</strong>
              <div style={{ marginTop: 6 }}>Signed in as: {deniedEmail}</div>
              {deniedMessage && <div style={{ marginTop: 6 }}>{deniedMessage}</div>}
              <div style={{ marginTop: 6 }}>
                Ask your Store Owner or Admin to add your email to your store’s invited list.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', marginTop: 12 }}
              onClick={onSignOut}
            >
              Sign Out &amp; Try Another Account
            </button>
          </div>
        ) : (
          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              className="google-btn"
              onClick={onSignIn}
              disabled={signingIn}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              {signingIn ? 'Signing in…' : 'Sign in with Google'}
            </button>
            <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 12 }}>
              Invite-only store access. Only pre-invited Google emails can enter.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
