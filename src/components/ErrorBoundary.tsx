import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed?.error) {
          friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'operation'} on ${parsed.path})` : ''}`;
        }
      } catch {
        // plain error string
      }

      return (
        <div className="auth-gate">
          <div className="auth-card" style={{ maxWidth: 540 }}>
            <div className="auth-logo">S</div>
            <h1 className="brand-title" style={{ fontSize: 24, marginBottom: 8 }}>
              Something went wrong
            </h1>
            <div
              style={{
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                padding: 14,
                borderRadius: 'var(--radius-md)',
                fontSize: 13.5,
                textAlign: 'left',
                wordBreak: 'break-word',
                marginBottom: 16,
              }}
            >
              {friendly}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => window.location.reload()}
            >
              Reload SENSEL
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
