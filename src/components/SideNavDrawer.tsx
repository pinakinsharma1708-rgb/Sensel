import type { User } from 'firebase/auth';
import {
  Bookmark,
  ClipboardList,
  Compass,
  CreditCard,
  Home,
  Inbox,
  IndianRupee,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  LogIn,
  LogOut,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useEffect } from 'react';
import type { AdminTab, ShopkeeperTab, ViewKey } from '../types';

interface SideNavDrawerProps {
  open: boolean;
  activeView: ViewKey;
  shopkeeperTab: ShopkeeperTab;
  adminTab: AdminTab;
  savedCount: number;
  user: User | null;
  authReady: boolean;
  hasApprovedShop: boolean;
  hasLiveShops?: boolean;
  isServerVerifiedAdmin: boolean;
  onClose: () => void;
  onNavigate: (view: ViewKey) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenShopkeeperSection: (tab: ShopkeeperTab) => void;
  onOpenAdminSection: (tab: AdminTab) => void;
}

export function SideNavDrawer({
  open,
  activeView,
  shopkeeperTab,
  adminTab,
  savedCount,
  user,
  authReady,
  hasApprovedShop,
  hasLiveShops = true,
  isServerVerifiedAdmin,
  onClose,
  onNavigate,
  onSignIn,
  onSignOut,
  onOpenShopkeeperSection,
  onOpenAdminSection,
}: SideNavDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const navAndClose = (view: ViewKey) => {
    onClose();
    onNavigate(view);
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation menu"
      onClick={onClose}
    >
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <button
            type="button"
            className="brand-wordmark"
            style={{ fontSize: 22 }}
            onClick={() => navAndClose('home')}
          >
            SENSEL
          </button>
          <button
            type="button"
            className="menu-trigger"
            aria-label="Close menu"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="drawer-nav" aria-label="Main menu">
          <button
            type="button"
            className={`drawer-item ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => navAndClose('home')}
          >
            <span className="drawer-item-left">
              <Home size={18} />
              <span>Home</span>
            </span>
          </button>

          <button
            type="button"
            className={`drawer-item ${activeView === 'plan' ? 'active' : ''}`}
            onClick={() => navAndClose('plan')}
          >
            <span className="drawer-item-left">
              <Compass size={18} />
              <span>Find my look</span>
            </span>
          </button>

          <button
            type="button"
            className={`drawer-item ${activeView === 'looks' || activeView === 'buy' ? 'active' : ''}`}
            onClick={() => navAndClose('looks')}
          >
            <span className="drawer-item-left">
              <Sparkles size={18} />
              <span>Results</span>
            </span>
          </button>

          <button
            type="button"
            className={`drawer-item ${activeView === 'catalog' ? 'active' : ''}`}
            onClick={() => navAndClose('catalog')}
          >
            <span className="drawer-item-left">
              <LayoutGrid size={18} />
              <span>Catalog</span>
            </span>
          </button>

          {hasLiveShops && (
            <button
              type="button"
              className={`drawer-item ${activeView === 'sellers' ? 'active' : ''}`}
              onClick={() => navAndClose('sellers')}
            >
              <span className="drawer-item-left">
                <Store size={18} />
                <span>Shops</span>
              </span>
            </button>
          )}

          <button
            type="button"
            className={`drawer-item ${activeView === 'saved' ? 'active' : ''}`}
            onClick={() => navAndClose('saved')}
          >
            <span className="drawer-item-left">
              <Bookmark size={18} />
              <span>Saved</span>
            </span>
            {savedCount > 0 && <span className="drawer-count">{savedCount}</span>}
          </button>

          <button
            type="button"
            className={`drawer-item ${activeView === 'requests' ? 'active' : ''}`}
            onClick={() => navAndClose('requests')}
          >
            <span className="drawer-item-left">
              <ClipboardList size={18} />
              <span>My Requests</span>
            </span>
          </button>

          {authReady && !user && (
            <button
              type="button"
              className="drawer-item"
              onClick={() => {
                onClose();
                onSignIn();
              }}
            >
              <span className="drawer-item-left">
                <LogIn size={18} />
                <span>Sign in</span>
              </span>
            </button>
          )}

          {authReady && user && (
            <button
              type="button"
              className="drawer-item"
              onClick={() => {
                onClose();
                onSignOut();
              }}
            >
              <span className="drawer-item-left">
                <LogOut size={18} />
                <span>Sign out</span>
              </span>
            </button>
          )}
        </nav>

        <hr className="drawer-divider" />

        <button
          type="button"
          className="drawer-enrol-btn"
          onClick={() => navAndClose('sell')}
        >
          <Store size={19} style={{ flexShrink: 0, color: 'var(--brand)' }} />
          <span>Sell on SENSEL: enrol your shop</span>
        </button>

        {authReady && user && hasApprovedShop && (
          <>
            <div className="drawer-section-label">Shopkeeper</div>
            <nav className="drawer-nav" aria-label="Shopkeeper sections">
              <button
                type="button"
                className={`drawer-item ${activeView === 'shopkeeper' && shopkeeperTab === 'overview' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenShopkeeperSection('overview');
                }}
              >
                <span className="drawer-item-left">
                  <LayoutDashboard size={18} />
                  <span>Overview</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'shopkeeper' && shopkeeperTab === 'products' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenShopkeeperSection('products');
                }}
              >
                <span className="drawer-item-left">
                  <Package size={18} />
                  <span>My Products</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'shopkeeper' && shopkeeperTab === 'orders' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenShopkeeperSection('orders');
                }}
              >
                <span className="drawer-item-left">
                  <ShoppingBag size={18} />
                  <span>Orders</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'shopkeeper' && shopkeeperTab === 'billing' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenShopkeeperSection('billing');
                }}
              >
                <span className="drawer-item-left">
                  <CreditCard size={18} />
                  <span>Billing</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'shopkeeper' && shopkeeperTab === 'shop' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenShopkeeperSection('shop');
                }}
              >
                <span className="drawer-item-left">
                  <Store size={18} />
                  <span>Shop details</span>
                </span>
              </button>
            </nav>
          </>
        )}

        {authReady && user && isServerVerifiedAdmin && (
          <>
            <div className="drawer-section-label">Admin</div>
            <nav className="drawer-nav" aria-label="Admin sections">
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'overview' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('overview');
                }}
              >
                <span className="drawer-item-left">
                  <LayoutDashboard size={18} />
                  <span>Overview</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'applications' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('applications');
                }}
              >
                <span className="drawer-item-left">
                  <UserCheck size={18} />
                  <span>Applications</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'shops' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('shops');
                }}
              >
                <span className="drawer-item-left">
                  <Store size={18} />
                  <span>Shops</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'products' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('products');
                }}
              >
                <span className="drawer-item-left">
                  <ShieldCheck size={18} />
                  <span>Products</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'affiliate' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('affiliate');
                }}
              >
                <span className="drawer-item-left">
                  <Link2 size={18} />
                  <span>Affiliate Products</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'requests' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('requests');
                }}
              >
                <span className="drawer-item-left">
                  <Inbox size={18} />
                  <span>Requests</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'payments' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('payments');
                }}
              >
                <span className="drawer-item-left">
                  <CreditCard size={18} />
                  <span>Payments</span>
                </span>
              </button>
              <button
                type="button"
                className={`drawer-item ${activeView === 'admin' && adminTab === 'earnings' ? 'active' : ''}`}
                onClick={() => {
                  onClose();
                  onOpenAdminSection('earnings');
                }}
              >
                <span className="drawer-item-left">
                  <IndianRupee size={18} />
                  <span>Earnings</span>
                </span>
              </button>
            </nav>
          </>
        )}

        {authReady && user && (
          <div
            style={{
              marginTop: 'auto',
              paddingTop: 18,
              borderTop: '1px solid var(--border)',
              fontSize: 12.5,
              color: 'var(--ink-muted)',
              overflowWrap: 'anywhere',
            }}
          >
            Signed in as <strong style={{ color: 'var(--ink)' }}>{user.email || 'Account'}</strong>
          </div>
        )}
      </aside>
    </div>
  );
}
