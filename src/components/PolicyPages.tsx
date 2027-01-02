import React from 'react';
import { CITY_NAME } from '../data/marketplaceData';

export type PolicyPageKey = 'privacy' | 'terms' | 'refund' | 'contact';

interface PolicyPagesProps {
  page: PolicyPageKey;
  onNavigate: (page: PolicyPageKey) => void;
  onBackHome: () => void;
}

const TABS: { key: PolicyPageKey; label: string }[] = [
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms of Use' },
  { key: 'refund', label: 'Refund & Cancellation' },
  { key: 'contact', label: 'Contact' },
];

export function PolicyPages({ page, onNavigate, onBackHome }: PolicyPagesProps) {
  return (
    <section style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="section-head" style={{ marginBottom: 16 }}>
        <div>
          <div className="hero-kicker" style={{ marginBottom: 4 }}>
            Draft Policy · Needs Review Before Launch
          </div>
          <h2 className="section-title">
            {page === 'privacy' && 'Privacy Policy (Draft)'}
            {page === 'terms' && 'Terms of Use (Draft)'}
            {page === 'refund' && 'Refund & Cancellation Policy (Draft)'}
            {page === 'contact' && 'Contact Us (Draft)'}
          </h2>
          <p className="section-sub">
            Draft placeholder text for SENSEL ({CITY_NAME}). Replace bracketed details and have a
            qualified advisor review before publishing broadly.
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={onBackHome}>
          Back to Marketplace
        </button>
      </div>

      <div
        className="notice-line"
        style={{ marginBottom: 20, background: 'var(--marigold-soft)', color: 'var(--ink)', borderColor: 'var(--marigold-line)' }}
      >
        <span>
          <strong>DRAFT — NOT FINAL LEGAL ADVICE.</strong> Please replace placeholders like{' '}
          <code>[Business Legal Name]</code>, <code>[Support Email]</code>, and{' '}
          <code>[Phone Number]</code> with your verified details before launching publicly.
        </span>
      </div>

      <div className="option-group" style={{ marginBottom: 22 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`opt-btn ${page === t.key ? 'selected' : ''}`}
            onClick={() => onNavigate(t.key)}
          >
            {t.label} (Draft)
          </button>
        ))}
      </div>

      <article
        className="panel"
        style={{ padding: '26px 28px', display: 'flex', flexDirection: 'column', gap: 18, lineHeight: 1.65 }}
      >
        {page === 'privacy' && (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Draft last updated: [Effective Date] · Operator: [Business Legal Name]
            </p>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>1. Browsing without an account</h3>
              <p style={{ margin: 0 }}>
                Shoppers can browse looks, products, and seller listings on SENSEL without signing
                in. Saved looks are stored only inside your browser&apos;s local storage and are not
                uploaded to our database.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
                2. Activity counts for signed-in sessions (no personal details)
              </h3>
              <p style={{ margin: 0 }}>
                To understand which looks and areas are helpful, SENSEL records basic counts for
                searches (occasion, neighbourhood area, source filter, and rough budget band),
                outbound seller link clicks, and local shop request submissions. Public/unauthenticated
                writes are blocked — counts are only written for signed-in verified users and do{' '}
                <strong>not</strong> store your name, email, phone number, address, account ID, or
                typed search text.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
                3. Information collected for local shop requests
              </h3>
              <p style={{ margin: 0 }}>
                When you choose &ldquo;Request this item&rdquo; for a local shop product, we ask you
                to sign in with Google and provide your name, phone number, delivery/contact
                address, optional note, and explicit consent. This information is used only to
                confirm availability, delivery, and charges by phone and to let you track the
                request status in &ldquo;My Requests.&rdquo;
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>4. Who can see your request data</h3>
              <p style={{ margin: 0 }}>
                Each shopper can read only their own submitted requests. An approved shopkeeper can
                read only requests for their own shop&apos;s items. The marketplace administrator can
                view all requests to coordinate fulfilment and update statuses. We do not sell your
                personal details. External online seller links take you to third-party websites
                governed by their own privacy policies.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
                5. Retention, deletion &amp; contact
              </h3>
              <p style={{ margin: 0 }}>
                Draft placeholder: State how long request records are retained (for example,{' '}
                <code>[Retention Period]</code>) and how shoppers can request correction or deletion
                by writing to <code>[Privacy Email]</code>. Grievance / privacy officer:{' '}
                <code>[Name / Registered Address]</code>.
              </p>
            </div>
          </>
        )}

        {page === 'terms' && (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Draft last updated: [Effective Date] · Operator: [Business Legal Name]
            </p>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>1. About SENSEL</h3>
              <p style={{ margin: 0 }}>
                SENSEL is a wedding and festive look discovery marketplace for {CITY_NAME}. It pairs
                available items from local shops and online sellers using fixed matching rules.
                SENSEL does not manufacture products or process payments.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>2. Prices, links &amp; availability</h3>
              <p style={{ margin: 0 }}>
                Displayed prices and availability may change without notice at any local shop or
                online seller. Always confirm the final price on the seller&apos;s website or by
                phone before purchasing.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
                3. Online sellers &amp; affiliate disclosures
              </h3>
              <p style={{ margin: 0 }}>
                Online products are bought and paid for directly on the third-party seller&apos;s
                website. Where a link is labelled <strong>Affiliate link</strong>,{' '}
                <code>[Business Legal Name]</code> may earn a commission at no extra cost to you.
                We are not responsible for third-party checkout, shipping, or product quality.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>4. Local shop item requests</h3>
              <p style={{ margin: 0 }}>
                Submitting &ldquo;Request this item&rdquo; does not place a paid order or guarantee
                stock. It is a request for confirmation by phone, including delivery availability
                and any applicable charges.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>5. Acceptable use &amp; governing law</h3>
              <p style={{ margin: 0 }}>
                Users must submit accurate contact details when requesting local shop items and must
                not misuse, scrape, or attempt unauthorized access to this site. Draft placeholder:
                Governing law <code>[Mumbai, Maharashtra, India]</code> and liability terms to be
                finalized by legal counsel.
              </p>
            </div>
          </>
        )}

        {page === 'refund' && (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Draft last updated: [Effective Date] · Operator: [Business Legal Name]
            </p>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>1. No online payments on SENSEL</h3>
              <p style={{ margin: 0 }}>
                SENSEL does <strong>not</strong> collect online payments, deposits, or card details.
                Therefore, no monetary refunds are processed directly through this website.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>2. Online seller purchases</h3>
              <p style={{ margin: 0 }}>
                If you purchase an item after clicking through to an online seller&apos;s website,
                that seller&apos;s own cancellation, exchange, return, and refund policy applies.
                Please contact the seller directly using the order receipt they sent you.
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>3. Local shop item requests</h3>
              <p style={{ margin: 0 }}>
                You may cancel a local shop request before it is confirmed or dispatched by letting
                the caller know during confirmation, or by contacting{' '}
                <code>[Support Phone / Email]</code>. Returns or exchanges after delivery depend on
                the individual local shop&apos;s policy — draft placeholder: specify your standard
                window (e.g., <code>[X days from delivery / unworn condition]</code>).
              </p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>4. Tracking cancellations &amp; returns</h3>
              <p style={{ margin: 0 }}>
                Updated statuses (<code>new</code>, <code>confirmed</code>, <code>delivered</code>,{' '}
                <code>cancelled</code>, or <code>returned</code>) appear in{' '}
                <strong>My Requests</strong> once updated by the admin.
              </p>
            </div>
          </>
        )}

        {page === 'contact' && (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Draft contact directory — replace all bracketed placeholders before going live.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              <div
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: 14,
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Business name</div>
                <strong>[Business Legal Name]</strong>
              </div>
              <div
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: 14,
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Email (draft)</div>
                <strong>[support@example.com]</strong>
              </div>
              <div
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: 14,
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Phone / WhatsApp (draft)
                </div>
                <strong>[+91 00000 00000]</strong>
              </div>
              <div
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: 14,
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Hours (draft)</div>
                <strong>[Mon–Sat, 10:00 AM – 7:00 PM IST]</strong>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>Address (draft)</h3>
              <p style={{ margin: 0 }}>[Street Address, Neighbourhood, {CITY_NAME}, Pin Code, India]</p>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>Existing item requests</h3>
              <p style={{ margin: 0 }}>
                To check on a local shop request you already submitted, open{' '}
                <strong>My Requests</strong> in the top bar and sign in with the same Google account.
                For seller partnerships or listing corrections, contact the email placeholder above
                once updated.
              </p>
            </div>
          </>
        )}
      </article>
    </section>
  );
}
