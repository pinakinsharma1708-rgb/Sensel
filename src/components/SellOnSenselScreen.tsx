import type { User } from 'firebase/auth';
import React from 'react';
import { CITY_NAME } from '../data/marketplaceData';

interface SellOnSenselScreenProps {
  user: User | null;
  authReady: boolean;
  hasAnyShop: boolean;
  hasApprovedShop: boolean;
  onSignIn: () => void;
  onOpenShopPortal: () => void;
  onBackHome: () => void;
}

const STEPS = [
  {
    num: '1',
    title: 'Sign in with Google',
    desc: 'Use your verified Google account so we can securely link your shop, products, orders, and billing to you alone.',
  },
  {
    num: '2',
    title: 'Fill in shop details',
    desc: 'Share your shop name, neighbourhood area (or online store link), delivery availability, specialty, and the categories you sell.',
  },
  {
    num: '3',
    title: 'Wait for approval',
    desc: 'New shop applications start as pending and stay hidden from shoppers until reviewed and approved.',
  },
  {
    num: '4',
    title: 'Set up AutoPay (7-day free trial, then Rs 999/month)',
    desc: 'After approval, authorise UPI or card AutoPay in Razorpay Checkout (TEST mode) to begin your one-time 7-day free trial. Your first Rs 999 charge is scheduled after the trial ends, and cancelling during the trial stops the charge while keeping access until the trial ends.',
  },
  {
    num: '5',
    title: 'Add products',
    desc: 'List your outfits, jewellery, footwear, and bags. You can edit only your own products, and approved items appear inside matching shopper looks.',
  },
];

export function SellOnSenselScreen({
  user,
  authReady,
  hasAnyShop,
  hasApprovedShop,
  onSignIn,
  onOpenShopPortal,
  onBackHome,
}: SellOnSenselScreenProps) {
  return (
    <section style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="section-head" style={{ marginBottom: 18 }}>
        <div>
          <div className="hero-kicker" style={{ marginBottom: 4 }}>
            For Local Shops &amp; Online Sellers · {CITY_NAME}
          </div>
          <h1 className="section-title" style={{ marginBottom: 6 }}>
            Sell on SENSEL: enrol your shop
          </h1>
          <p className="section-sub">
            Reach wedding and festive shoppers browsing complete looks matched to their occasion,
            neighbourhood, and budget. Here is how onboarding works:
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={onBackHome}>
          Back to Home
        </button>
      </div>

      <div className="enrol-steps">
        {STEPS.map((step) => (
          <div key={step.num} className="enrol-step-card">
            <div className="enrol-step-num" aria-hidden="true">
              {step.num}
            </div>
            <div>
              <h2
                style={{
                  margin: '0 0 4px',
                  fontFamily: 'var(--font-serif)',
                  fontSize: 23,
                  fontWeight: 600,
                }}
              >
                {step.title}
              </h2>
              <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 15, lineHeight: 1.55 }}>
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div
        className="panel"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          background: 'linear-gradient(120deg, #faf3e4 0%, #ffffff 100%)',
          borderColor: '#dfc99b',
        }}
      >
        <div>
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>
            {!user
              ? 'Ready to start your application?'
              : hasApprovedShop
                ? 'Your shop is approved and active.'
                : hasAnyShop
                  ? 'Your application is submitted and awaiting review.'
                  : 'You are signed in — continue to your shop details.'}
          </strong>
          <span style={{ color: 'var(--ink-muted)', fontSize: 13.5 }}>
            {!user
              ? 'Start with step 1: sign in with Google. No payment is taken today.'
              : hasApprovedShop
                ? 'Manage Overview, My Products, Orders, Billing, and Shop details from your portal.'
                : hasAnyShop
                  ? 'Check your approval status anytime from the Shopkeeper portal.'
                  : 'Fill in your shop name, area, delivery option, and categories to apply.'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {authReady && !user && (
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in with Google
            </button>
          )}
          {authReady && user && (
            <button type="button" className="btn btn-primary" onClick={onOpenShopPortal}>
              {hasApprovedShop
                ? 'Open shopkeeper portal'
                : hasAnyShop
                  ? 'View Application Status'
                  : 'Fill in Shop Details'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
