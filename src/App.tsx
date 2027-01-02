import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bookmark, Menu } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminScreen } from './components/AdminScreen';
import { CatalogScreen } from './components/CatalogScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeScreen } from './components/HomeScreen';
import { LooksScreen } from './components/LooksScreen';
import { MyRequestsScreen } from './components/MyRequestsScreen';
import { PlannerScreen } from './components/PlannerScreen';
import { PolicyPages, type PolicyPageKey } from './components/PolicyPages';
import { RequestItemModal } from './components/RequestItemModal';
import { SavedScreen } from './components/SavedScreen';
import { SellOnSenselScreen } from './components/SellOnSenselScreen';
import { SellersScreen } from './components/SellersScreen';
import { ShopkeeperScreen } from './components/ShopkeeperScreen';
import {
  ShopperChatbot,
  mergeChatPatchIntoRequest,
} from './components/ShopperChatbot';
import { RefineModal } from './components/ShopperModals';
import { SideNavDrawer } from './components/SideNavDrawer';
import { WhereToBuyScreen } from './components/WhereToBuyScreen';
import { ZariScrollRail } from './components/ZariScrollRail';
import {
  ALL_AREAS_LABEL,
  AREAS,
  CITY_NAME,
  STYLE_WORDS,
} from './data/marketplaceData';
import { fetchPublicEligibleShops } from './lib/billing';
import {
  affiliateProductToCatalogItem,
  auth,
  fetchMyShops,
  fetchPublicAffiliateProducts,
  fetchPublicCatalog,
  fetchUserRoleFromServer,
  getProductConfirmationInfo,
  recordAffiliateClick,
  recordAnalyticsEvent,
  signInWithGoogle,
  signOutUser,
  testConnection,
  type ServerUserRole,
} from './lib/firebase';
import { curateLooksWithRules, formatINR } from './lib/rulesEngine';
import { getBudgetBand } from './lib/validation';
import {
  buildShareLookUrl,
  clearShareParamsFromUrl,
  copyTextToClipboard,
  resolveSharedLook,
} from './lib/shareLook';
import type {
  AdminTab,
  CategoryKey,
  CuratedLook,
  FeedbackKey,
  ItemNeedStatus,
  MatchSignals,
  ProductRecord,
  SellerRecord,
  ShopkeeperTab,
  ShopperRequest,
  SourceFilterKey,
  ViewKey,
} from './types';

const SAVED_STORAGE_KEY = 'sensel_shopper_saved_looks_v1';

function isAdminUrl(): boolean {
  try {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const viewParam = new URLSearchParams(window.location.search).get('view')?.toLowerCase();
    return (
      path === '/admin' ||
      path.startsWith('/admin/') ||
      hash === '#admin' ||
      hash.startsWith('#/admin') ||
      viewParam === 'admin'
    );
  } catch {
    return false;
  }
}

function redirectHomeSilently(): void {
  try {
    if (window.location.pathname !== '/' || window.location.search || window.location.hash) {
      window.history.replaceState({}, '', '/');
    }
  } catch {
    // ignore history errors
  }
}

function createInitialRequest(): ShopperRequest {
  return {
    occasion: 'Wedding / Pheras',
    area: ALL_AREAS_LABEL,
    sourceFilter: 'all',
    deliversOnly: false,
    budget: 125000,
    styleWords: ['Regal Heritage'],
    useColors: ['Sindoor Red', 'Ivory & Gold'],
    avoidColors: ['Black Onyx'],
    itemStatus: {
      outfit: 'need',
      jewellery: 'need',
      footwear: 'need',
      bag: 'need',
    },
    ownedNote: '',
  };
}

function createEmptySignals(): MatchSignals {
  return {
    excludedShownIds: new Set(),
    excludedFeedbackIds: new Set(),
    boostedIds: new Set(),
    avoidMoreColors: new Set(),
    avoidStyleTags: new Set(),
    maxPriceCeiling: null,
  };
}

function loadSavedLooks(): CuratedLook[] {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function MarketplaceApp() {
  const [activeView, setActiveView] = useState<ViewKey>('home');
  const [request, setRequest] = useState<ShopperRequest>(createInitialRequest);
  const [customStyleOptions, setCustomStyleOptions] = useState<string[]>(STYLE_WORDS);
  const [signals, setSignals] = useState<MatchSignals>(createEmptySignals);
  const [savedLooks, setSavedLooks] = useState<CuratedLook[]>(() => loadSavedLooks());
  const [contextMsg, setContextMsg] = useState('');

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [serverRole, setServerRole] = useState<ServerUserRole>('guest');
  const [roleChecked, setRoleChecked] = useState(false);
  const [hasAnyShop, setHasAnyShop] = useState(false);
  const [hasApprovedShop, setHasApprovedShop] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [shopkeeperTab, setShopkeeperTab] = useState<ShopkeeperTab>('overview');
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const roleCheckSeqRef = useRef(0);
  const prevUidRef = useRef<string | null>(null);
  const initialAuthHandledRef = useRef(false);

  const [liveProducts, setLiveProducts] = useState<ProductRecord[]>([]);
  const [liveAffiliateProducts, setLiveAffiliateProducts] = useState<ProductRecord[]>([]);
  const [liveShops, setLiveShops] = useState<SellerRecord[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  const [selectedBuyLook, setSelectedBuyLook] = useState<CuratedLook | null>(null);
  const [missingSharedIds, setMissingSharedIds] = useState<string[]>([]);
  const sharedResolvedRef = useRef(false);

  const [refineOpen, setRefineOpen] = useState(false);
  const [refineTargetLookId, setRefineTargetLookId] = useState<string | null>(null);
  const [requestProduct, setRequestProduct] = useState<ProductRecord | null>(null);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const refreshPublicCatalog = useCallback(async () => {
    try {
      const [data, billingStatuses, affiliateRows] = await Promise.all([
        fetchPublicCatalog().catch(() => ({ products: [] as ProductRecord[], shops: [] as SellerRecord[] })),
        fetchPublicEligibleShops().catch(() => ({} as Record<string, boolean>)),
        fetchPublicAffiliateProducts().catch(() => []),
      ]);
      // Hide enrolled shopkeeper shops unless server-verified billing is live
      // (active, active 7-day trial, or cancelled during trial before trial ends).
      const liveShopIds = new Set<string>();
      const visibleShops = data.shops.filter((s) => {
        if (!s.ownerUid || s.isSample) {
          liveShopIds.add(s.id);
          return true;
        }
        const ok = billingStatuses[s.id] === true;
        if (ok) liveShopIds.add(s.id);
        return ok;
      });
      const visibleProducts = data.products.filter((p) => {
        if (!p.ownerUid || p.isSample) return true;
        return p.shopId ? liveShopIds.has(p.shopId) : billingStatuses[p.shopId] === true;
      });
      setLiveProducts(visibleProducts);
      setLiveAffiliateProducts(affiliateRows.map(affiliateProductToCatalogItem));
      setLiveShops(visibleShops);
    } catch {
      setLiveProducts([]);
      setLiveAffiliateProducts([]);
      setLiveShops([]);
    } finally {
      setCatalogLoaded(true);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      const seq = ++roleCheckSeqRef.current;
      const wasInitial = !initialAuthHandledRef.current;
      const prevUid = prevUidRef.current;
      initialAuthHandledRef.current = true;
      prevUidRef.current = u ? u.uid : null;

      setCurrentUser(u);
      setAuthReady(true);

      if (!u) {
        setServerRole('guest');
        setRoleChecked(true);
        setHasAnyShop(false);
        setHasApprovedShop(false);
        if (isAdminUrl()) {
          redirectHomeSilently();
        }
        setActiveView((prev) => (prev === 'admin' ? 'home' : prev));
        return;
      }

      setRoleChecked(false);
      void fetchUserRoleFromServer(u).then((role) => {
        if (seq !== roleCheckSeqRef.current) return;
        setServerRole(role);
        setRoleChecked(true);

        const freshSignIn = !wasInitial && !prevUid;
        if (role === 'admin') {
          if (isAdminUrl() || freshSignIn) {
            try {
              window.history.replaceState({}, '', '/admin');
            } catch {
              // ignore history errors
            }
            setActiveView('admin');
          }
        } else {
          if (isAdminUrl()) {
            redirectHomeSilently();
          }
          setActiveView((prev) => (prev === 'admin' ? 'home' : prev));
        }
      });

      if (u.emailVerified) {
        void fetchMyShops()
          .then((myShops) => {
            if (seq !== roleCheckSeqRef.current) return;
            setHasAnyShop(myShops.length > 0);
            setHasApprovedShop(myShops.some((s) => Boolean(s.approved)));
          })
          .catch(() => {
            if (seq !== roleCheckSeqRef.current) return;
            setHasAnyShop(false);
            setHasApprovedShop(false);
          });
      } else {
        setHasAnyShop(false);
        setHasApprovedShop(false);
      }
    });
    void refreshPublicCatalog();
    return unsub;
  }, [refreshPublicCatalog]);

  useEffect(() => {
    const handlePopState = () => {
      if (isAdminUrl() && (!roleChecked || serverRole !== 'admin')) {
        redirectHomeSilently();
        setActiveView('home');
      } else if (isAdminUrl() && serverRole === 'admin') {
        setActiveView('admin');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [roleChecked, serverRole]);

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedLooks));
    } catch {
      // ignore storage quota failures
    }
  }, [savedLooks]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2600);
  }, []);

  // Real Firestore catalog only (approved shop products + visible affiliate products)
  const activeProducts = useMemo(
    () => [...liveProducts, ...liveAffiliateProducts],
    [liveProducts, liveAffiliateProducts],
  );
  const activeSellers = liveShops;
  const hasLocalShopProducts = useMemo(
    () => liveProducts.some((p) => p.sourceType === 'local_shop'),
    [liveProducts],
  );

  // Resolve any shareable ?buy=... link strictly against available active catalog items
  useEffect(() => {
    if (!catalogLoaded || sharedResolvedRef.current) return;
    const parsed = resolveSharedLook(activeProducts);
    if (parsed.hadShareParam) {
      sharedResolvedRef.current = true;
      setSelectedBuyLook(parsed.look);
      setMissingSharedIds(parsed.missingIds);
      setActiveView('buy');
    }
  }, [activeProducts, catalogLoaded]);

  const availableAreas = useMemo(() => {
    const localAreas = new Set<string>();
    activeProducts.forEach((p) => {
      if (p.sourceType === 'local_shop' && p.area) localAreas.add(p.area);
    });
    if (localAreas.size === 0) return AREAS;
    return [ALL_AREAS_LABEL, ...Array.from(localAreas).sort()];
  }, [activeProducts]);

  const curationResult = useMemo(
    () => curateLooksWithRules(activeProducts, request, signals, savedLooks),
    [activeProducts, request, savedLooks, signals],
  );

  const goToView = (view: ViewKey) => {
    if (view === 'admin' && serverRole !== 'admin') {
      redirectHomeSilently();
      setActiveView('home');
      return;
    }
    if (view !== 'buy') {
      clearShareParamsFromUrl();
    }
    if (view !== 'admin' && isAdminUrl()) {
      redirectHomeSilently();
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenWhereToBuy = (look: CuratedLook) => {
    setSelectedBuyLook({
      ...look,
      occasion: look.occasion || request.occasion,
      area: look.area || request.area,
    });
    setMissingSharedIds([]);
    try {
      const shareUrl = buildShareLookUrl(
        look,
        look.occasion || request.occasion,
        look.area || request.area,
      );
      const u = new URL(shareUrl);
      window.history.replaceState({}, '', u.pathname + u.search + u.hash);
    } catch {
      // ignore history errors
    }
    setActiveView('buy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyShareLink = async (look: CuratedLook) => {
    const shareUrl = buildShareLookUrl(
      look,
      look.occasion || request.occasion,
      look.area || request.area,
    );
    const ok = await copyTextToClipboard(shareUrl);
    showToast(ok ? 'Shareable look link copied' : 'Open "Look details" to copy the link');
  };

  const toggleSaveLookObject = (target: CuratedLook) => {
    const alreadySaved = savedLooks.some((l) => l.signature === target.signature);
    if (alreadySaved) {
      setSavedLooks((prev) => prev.filter((l) => l.signature !== target.signature));
      showToast(`Removed ${target.title} from saved looks`);
    } else {
      const nextBoosted = new Set(signals.boostedIds);
      Object.values(target.items).forEach((it) => {
        if (it?.id) nextBoosted.add(it.id);
      });
      setSignals((prev) => ({ ...prev, boostedIds: nextBoosted }));
      setSavedLooks((prev) => [
        {
          ...target,
          saved: true,
          occasion: target.occasion || request.occasion,
          area: target.area || request.area,
          savedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      showToast(`Saved ${target.title} to this browser`);
    }
  };

  const handleReset = () => {
    setRequest({
      occasion: 'Mehendi',
      area: ALL_AREAS_LABEL,
      sourceFilter: 'all',
      deliversOnly: false,
      budget: 75000,
      styleWords: [],
      useColors: [],
      avoidColors: [],
      itemStatus: {
        outfit: 'need',
        jewellery: 'need',
        footwear: 'need',
        bag: 'need',
      },
      ownedNote: '',
    });
    setSignals(createEmptySignals());
    setContextMsg('');
    showToast('Preferences cleared');
  };

  const handleBuildLooks = () => {
    setSignals(createEmptySignals());
    setContextMsg('Matched with fixed rules from your chosen preferences');
    void recordAnalyticsEvent({
      eventType: 'search',
      occasion: request.occasion,
      area: request.sourceFilter === 'online' ? 'Online' : request.area,
      sourceType: request.sourceFilter,
      budgetBand: getBudgetBand(request.budget),
    });
    goToView('looks');
  };

  const handleLinkClick = useCallback((product: ProductRecord) => {
    if (product.isAffiliateListing) {
      void recordAffiliateClick(product);
    }
    void recordAnalyticsEvent({
      eventType: 'link_click',
      category: product.category,
      sourceType: product.sourceType,
      isAffiliate: Boolean(product.isAffiliate || product.isAffiliateListing),
      area: product.sourceType === 'online' ? 'Online' : product.area,
      productId: product.id,
    });
  }, []);

  const handleSellerLinkClick = useCallback((seller: SellerRecord) => {
    void recordAnalyticsEvent({
      eventType: 'link_click',
      sourceType: seller.sourceType,
      isAffiliate: false,
      area: seller.sourceType === 'online' ? 'Online' : seller.area,
    });
  }, []);

  const handleCatalogFilterSearch = useCallback(
    (info: {
      sourceType: SourceFilterKey;
      area: string;
      occasion: string;
      category: 'all' | CategoryKey;
    }) => {
      void recordAnalyticsEvent({
        eventType: 'search',
        sourceType: info.sourceType,
        area: info.sourceType === 'online' ? 'Online' : info.area,
        occasion: info.occasion === 'All Occasions' ? '' : info.occasion,
        category: info.category === 'all' ? undefined : info.category,
      });
    },
    [],
  );

  const handleSaveLook = (lookId: string) => {
    const target = curationResult.looks.find((l) => l.id === lookId);
    if (!target) return;
    toggleSaveLookObject(target);
  };

  const handleShowMore = () => {
    const nextExcluded = new Set(signals.excludedShownIds);
    curationResult.looks.forEach((look) => {
      Object.values(look.items).forEach((it) => {
        if (it?.id) nextExcluded.add(it.id);
      });
    });
    setSignals((prev) => ({ ...prev, excludedShownIds: nextExcluded }));
    setContextMsg(`Showing fresh options — excluded ${nextExcluded.size} shown item(s)`);
  };

  const handleResetExclusions = () => {
    setSignals(createEmptySignals());
    setContextMsg('Excluded items and temporary rule changes reset');
  };

  const handleApplyRefine = (reasons: FeedbackKey[]) => {
    const targets = refineTargetLookId
      ? curationResult.looks.filter((l) => l.id === refineTargetLookId)
      : curationResult.looks;

    const nextExcludedFeedback = new Set(signals.excludedFeedbackIds);
    const nextAvoidColors = new Set(signals.avoidMoreColors);
    const nextAvoidStyles = new Set(signals.avoidStyleTags);
    let nextCeiling = signals.maxPriceCeiling;

    targets.forEach((t) => {
      Object.values(t.items).forEach((it) => {
        if (it?.id) nextExcludedFeedback.add(it.id);
      });
    });

    const changes: string[] = [];

    if (reasons.includes('price') && curationResult.looks.length > 0) {
      const confirmedTotals = curationResult.looks
        .filter((l) => !l.hasAffiliateItems)
        .map((l) => l.totalPrice);
      const minShown = confirmedTotals.length > 0 ? Math.min(...confirmedTotals) : request.budget;
      const eightyPct = Math.floor(request.budget * 0.8);
      nextCeiling = Math.max(5000, Math.min(eightyPct, minShown - 1));
      changes.push(`price capped at ${formatINR(nextCeiling)}`);
    }

    if (reasons.includes('colour')) {
      targets.forEach((t) => {
        if (t.items.outfit) nextAvoidColors.add(t.items.outfit.color);
        else {
          Object.values(t.items).forEach((it) => {
            if (it) nextAvoidColors.add(it.color);
          });
        }
      });
      changes.push(`excluded ${Array.from(nextAvoidColors).join(', ')}`);
    }

    if (reasons.includes('style')) {
      targets.forEach((t) => {
        const firstStyle = t.items.outfit?.styles?.[0];
        if (firstStyle) nextAvoidStyles.add(firstStyle.toLowerCase());
      });
      changes.push('shifted away from rejected style');
    }

    setSignals((prev) => ({
      ...prev,
      excludedFeedbackIds: nextExcludedFeedback,
      avoidMoreColors: nextAvoidColors,
      avoidStyleTags: nextAvoidStyles,
      maxPriceCeiling: nextCeiling,
    }));
    setRefineOpen(false);
    setContextMsg(`Updated results (${changes.join(' · ')})`);
  };

  const handleStartFromProduct = (product: ProductRecord) => {
    setRequest((prev) => ({
      ...prev,
      sourceFilter: product.sourceType === 'online' ? 'online' : 'all',
      area: product.sourceType === 'local_shop' ? product.area : ALL_AREAS_LABEL,
      occasion: product.occasions[0] || prev.occasion,
      styleWords: [],
      useColors: [],
      avoidColors: [],
    }));
    setSignals(createEmptySignals());
    setContextMsg(
      product.sourceType === 'local_shop'
        ? `Showing matches in ${product.area} for ${product.occasions[0] || request.occasion}`
        : `Showing online matches for ${product.occasions[0] || request.occasion}`,
    );
    goToView('looks');
  };

  const handleExploreSeller = (area: string, source: SourceFilterKey) => {
    setRequest((prev) => ({
      ...prev,
      sourceFilter: source,
      area,
      styleWords: [],
      useColors: [],
      avoidColors: [],
    }));
    setSignals(createEmptySignals());
    setContextMsg(
      source === 'online'
        ? 'Filtered to online sellers'
        : `Filtered to local shops in ${area}`,
    );
    void recordAnalyticsEvent({
      eventType: 'search',
      sourceType: source,
      area: source === 'online' ? 'Online' : area,
      occasion: request.occasion,
    });
    goToView('looks');
  };

  return (
    <div>
      <header
        className={`topbar ${activeView === 'home' ? 'topbar-home' : ''} ${
          activeView === 'home' && headerScrolled ? 'scrolled' : ''
        }`}
      >
        <div className="topbar-inner">
          <div className="header-left">
            <button
              type="button"
              className="menu-trigger"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
            <nav className="nav-links" aria-label="Primary navigation">
              <button
                type="button"
                className={`nav-link ${activeView === 'plan' || activeView === 'looks' || activeView === 'buy' ? 'active' : ''}`}
                onClick={() => goToView('plan')}
              >
                Find my look
              </button>
              <button
                type="button"
                className={`nav-link ${activeView === 'catalog' ? 'active' : ''}`}
                onClick={() => goToView('catalog')}
              >
                Catalog
              </button>
              {activeSellers.length > 0 && (
                <button
                  type="button"
                  className={`nav-link ${activeView === 'sellers' ? 'active' : ''}`}
                  onClick={() => goToView('sellers')}
                >
                  Shops
                </button>
              )}
            </nav>
          </div>

          <div className="header-center">
            <button
              type="button"
              className="brand-wordmark"
              onClick={() => goToView('home')}
            >
              SENSEL
            </button>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className={`header-util-btn ${activeView === 'saved' ? 'active' : ''}`}
              aria-label={savedLooks.length > 0 ? `Saved (${savedLooks.length})` : 'Saved'}
              onClick={() => goToView('saved')}
            >
              <Bookmark size={17} />
              <span className="header-saved-text">Saved</span>
              {savedLooks.length > 0 && (
                <span className="header-util-count">{savedLooks.length}</span>
              )}
            </button>
            {authReady && (
              <button
                type="button"
                className="header-account-btn"
                onClick={() => {
                  if (currentUser) {
                    setDrawerOpen(true);
                  } else {
                    void signInWithGoogle().catch(() => {
                      // user closed popup or sign-in cancelled
                    });
                  }
                }}
              >
                {currentUser ? 'Account' : 'Account'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={activeView === 'home' ? 'market-container-home' : 'market-container'}>
        {activeView === 'home' && (
          <HomeScreen
            productCount={activeProducts.length}
            shopCount={activeSellers.length}
            catalogLoaded={catalogLoaded}
            onFindLook={() => goToView('plan')}
            onSelectOccasion={(occasion) => {
              setRequest((prev) => ({ ...prev, occasion }));
              setSignals(createEmptySignals());
              goToView('plan');
            }}
            onOpenCatalog={() => goToView('catalog')}
            onOpenShops={() => goToView('sellers')}
            onOpenSell={() => goToView('sell')}
          />
        )}

        {activeView === 'plan' && (
          <PlannerScreen
            request={request}
            availableAreas={availableAreas}
            customStyleOptions={customStyleOptions}
            matchingCount={curationResult.looks.length}
            hasLocalShopProducts={hasLocalShopProducts}
            onSelectOccasion={(occasion) =>
              setRequest((prev) => ({ ...prev, occasion }))
            }
            onSelectArea={(area) => setRequest((prev) => ({ ...prev, area }))}
            onSelectSourceFilter={(sourceFilter) =>
              setRequest((prev) => ({ ...prev, sourceFilter }))
            }
            onToggleDeliversOnly={(deliversOnly) =>
              setRequest((prev) => ({ ...prev, deliversOnly }))
            }
            onSetBudget={(val) =>
              setRequest((prev) => ({
                ...prev,
                budget: Math.max(5000, Math.min(500000, val)),
              }))
            }
            onToggleStyleWord={(word) =>
              setRequest((prev) => ({
                ...prev,
                styleWords: prev.styleWords.includes(word)
                  ? prev.styleWords.filter((w) => w !== word)
                  : [...prev.styleWords, word],
              }))
            }
            onAddCustomStyle={(word) => {
              setCustomStyleOptions((prev) =>
                prev.includes(word) ? prev : [...prev, word],
              );
              setRequest((prev) => ({
                ...prev,
                styleWords: prev.styleWords.includes(word)
                  ? prev.styleWords
                  : [...prev.styleWords, word],
              }));
            }}
            onToggleColor={(mode, colorName) =>
              setRequest((prev) => {
                if (mode === 'use') {
                  const exists = prev.useColors.includes(colorName);
                  return {
                    ...prev,
                    useColors: exists
                      ? prev.useColors.filter((c) => c !== colorName)
                      : [...prev.useColors, colorName],
                    avoidColors: exists
                      ? prev.avoidColors
                      : prev.avoidColors.filter((c) => c !== colorName),
                  };
                }
                const exists = prev.avoidColors.includes(colorName);
                return {
                  ...prev,
                  avoidColors: exists
                    ? prev.avoidColors.filter((c) => c !== colorName)
                    : [...prev.avoidColors, colorName],
                  useColors: exists
                    ? prev.useColors
                    : prev.useColors.filter((c) => c !== colorName),
                };
              })
            }
            onSetItemStatus={(catKey: CategoryKey, status: ItemNeedStatus) =>
              setRequest((prev) => ({
                ...prev,
                itemStatus: { ...prev.itemStatus, [catKey]: status },
              }))
            }
            onSetOwnedNote={(ownedNote) =>
              setRequest((prev) => ({ ...prev, ownedNote }))
            }
            onReset={handleReset}
            onBuildLooks={handleBuildLooks}
          />
        )}

        {activeView === 'looks' && (
          <LooksScreen
            request={request}
            signals={signals}
            curationResult={curationResult}
            contextMsg={contextMsg}
            totalCatalogCount={activeProducts.length}
            onEditPreferences={() => goToView('plan')}
            onUseAllAreas={() => {
              setRequest((prev) => ({ ...prev, area: ALL_AREAS_LABEL }));
              setContextMsg(`Expanded search to ${ALL_AREAS_LABEL}`);
            }}
            onOpenCatalog={() => goToView('catalog')}
            onSaveLook={handleSaveLook}
            onOpenWhereToBuy={handleOpenWhereToBuy}
            onCopyShareLink={(look) => void handleCopyShareLink(look)}
            onRequestLocalItem={(product) => setRequestProduct(product)}
            onLinkClick={handleLinkClick}
            onShowMore={handleShowMore}
            onResetExclusions={handleResetExclusions}
            onOpenRefine={(lookId) => {
              setRefineTargetLookId(lookId);
              setRefineOpen(true);
            }}
          />
        )}

        {activeView === 'buy' && (
          <WhereToBuyScreen
            look={selectedBuyLook}
            occasion={request.occasion}
            area={request.area}
            missingSharedIds={missingSharedIds}
            onBackToLooks={() => goToView('looks')}
            onOpenCatalog={() => goToView('catalog')}
            onSaveLook={toggleSaveLookObject}
            onRequestLocalItem={(product) => setRequestProduct(product)}
            onLinkClick={handleLinkClick}
            isSaved={
              selectedBuyLook
                ? savedLooks.some((l) => l.signature === selectedBuyLook.signature)
                : false
            }
            onNotify={showToast}
          />
        )}

        {activeView === 'catalog' && (
          <CatalogScreen
            products={activeProducts}
            availableAreas={availableAreas}
            onStartFromProduct={handleStartFromProduct}
            onRequestLocalItem={(product) => setRequestProduct(product)}
            onLinkClick={handleLinkClick}
            onOpenSell={() => goToView('sell')}
            onFilterSearch={handleCatalogFilterSearch}
          />
        )}

        {activeView === 'sellers' && (
          <SellersScreen
            sellers={activeSellers}
            products={activeProducts}
            onExploreSeller={handleExploreSeller}
            onSellerLinkClick={handleSellerLinkClick}
            onOpenSell={() => goToView('sell')}
          />
        )}

        {activeView === 'saved' && (
          <SavedScreen
            savedLooks={savedLooks}
            onRemove={(signature) => {
              setSavedLooks((prev) => prev.filter((l) => l.signature !== signature));
            }}
            onClearAll={() => {
              setSavedLooks([]);
              showToast('Cleared saved looks');
            }}
            onOpenLookDetails={handleOpenWhereToBuy}
            onCopyShareLink={(look) => void handleCopyShareLink(look)}
            onFindLook={() => goToView('plan')}
          />
        )}

        {activeView === 'requests' && (
          <MyRequestsScreen
            user={currentUser}
            authReady={authReady}
            onOpenCatalog={() => goToView('catalog')}
          />
        )}

        {activeView === 'sell' && (
          <SellOnSenselScreen
            user={currentUser}
            authReady={authReady}
            hasAnyShop={hasAnyShop}
            hasApprovedShop={hasApprovedShop}
            onSignIn={() => {
              void signInWithGoogle().catch(() => {
                // user closed popup or cancelled sign-in
              });
            }}
            onOpenShopPortal={() => {
              setShopkeeperTab(hasApprovedShop ? 'overview' : 'shop');
              goToView('shopkeeper');
            }}
            onBackHome={() => goToView('home')}
          />
        )}

        {activeView === 'admin' && authReady && roleChecked && currentUser && serverRole === 'admin' && (
          <AdminScreen
            user={currentUser}
            authReady={authReady}
            serverVerifiedAdmin={serverRole === 'admin'}
            activeTab={adminTab}
            onTabChange={setAdminTab}
            onCatalogChanged={() => void refreshPublicCatalog()}
            onNotify={showToast}
          />
        )}

        {activeView === 'shopkeeper' && (
          <ShopkeeperScreen
            user={currentUser}
            authReady={authReady}
            activeTab={shopkeeperTab}
            onTabChange={setShopkeeperTab}
            onShopsLoaded={({ hasAny, hasApproved }) => {
              setHasAnyShop(hasAny);
              setHasApprovedShop(hasApproved);
            }}
            onNotify={showToast}
          />
        )}

        {(activeView === 'privacy' ||
          activeView === 'terms' ||
          activeView === 'refund' ||
          activeView === 'contact') && (
          <PolicyPages
            page={activeView as PolicyPageKey}
            onNavigate={(p) => goToView(p)}
            onBackHome={() => goToView('home')}
          />
        )}
      </main>

      <footer className="site-footer">
        <span>
          SENSEL · {CITY_NAME} Wedding &amp; Festive Look Marketplace · Browse without signing in.
        </span>
        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
          As an Amazon Associate I earn from qualifying purchases.
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
          Mood images are AI-generated, not products.
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 16,
            flexWrap: 'wrap',
            marginTop: 6,
          }}
        >
          {(
            [
              ['privacy', 'Privacy (Draft)'],
              ['terms', 'Terms (Draft)'],
              ['refund', 'Refund (Draft)'],
              ['contact', 'Contact (Draft)'],
              ['shopkeeper', 'Shopkeeper'],
            ] as [ViewKey, string][]
          ).map(([viewKey, label]) => (
            <button
              key={viewKey}
              type="button"
              onClick={() => goToView(viewKey)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--ink-muted)',
                fontWeight: viewKey === 'shopkeeper' ? 600 : 500,
                cursor: 'pointer',
                padding: 0,
                fontSize: 'inherit',
                textDecoration: 'underline',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </footer>

      <ZariScrollRail />

      <SideNavDrawer
        open={drawerOpen}
        activeView={activeView}
        shopkeeperTab={shopkeeperTab}
        adminTab={adminTab}
        savedCount={savedLooks.length}
        user={currentUser}
        authReady={authReady}
        hasApprovedShop={hasApprovedShop}
        hasLiveShops={activeSellers.length > 0}
        isServerVerifiedAdmin={Boolean(roleChecked && serverRole === 'admin')}
        onClose={() => setDrawerOpen(false)}
        onNavigate={goToView}
        onSignIn={() => {
          void signInWithGoogle().catch(() => {
            // user closed popup or cancelled sign-in
          });
        }}
        onSignOut={() => {
          void signOutUser().then(() => {
            redirectHomeSilently();
            setActiveView('home');
          });
        }}
        onOpenShopkeeperSection={(nextTab) => {
          if (!hasApprovedShop) return;
          setShopkeeperTab(nextTab);
          goToView('shopkeeper');
        }}
        onOpenAdminSection={(nextTab) => {
          if (!roleChecked || serverRole !== 'admin') return;
          setAdminTab(nextTab);
          try {
            window.history.replaceState({}, '', '/admin');
          } catch {
            // ignore history errors
          }
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <RefineModal
        open={refineOpen}
        onClose={() => setRefineOpen(false)}
        onApply={handleApplyRefine}
        onWarn={showToast}
      />

      <RequestItemModal
        product={requestProduct}
        user={currentUser}
        onClose={() => setRequestProduct(null)}
        onViewMyRequests={() => {
          setRequestProduct(null);
          goToView('requests');
        }}
        onNotify={showToast}
      />

      {activeView !== 'admin' && activeView !== 'shopkeeper' && (
        <ShopperChatbot
          onApplyFormPatch={(patch, openPlanner) => {
            setRequest((prev) => mergeChatPatchIntoRequest(prev, patch));
            setSignals(createEmptySignals());
            showToast('Updated Find my look preferences');
            if (openPlanner) goToView('plan');
          }}
          onOpenPlanner={() => goToView('plan')}
        />
      )}

      <div className={`toast ${toastVisible ? 'show' : ''}`}>{toastMsg}</div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceApp />
    </ErrorBoundary>
  );
}
