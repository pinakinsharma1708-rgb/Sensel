import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AuthGate } from './components/AuthGate';
import { CatalogScreen } from './components/CatalogScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LooksScreen } from './components/LooksScreen';
import {
  CatalogItemModal,
  CsvModal,
  FeedbackModal,
  OutcomeModal,
  ShortlistModal,
} from './components/Modals';
import { OpsScreen } from './components/OpsScreen';
import { RequestScreen } from './components/RequestScreen';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  SAMPLE_PRODUCTS,
  STYLE_WORDS,
} from './data/constants';
import { auth, db, googleProvider, handleFirestoreError } from './lib/firebase';
import {
  curateLooksWithRules,
  formatINR,
  getEffectiveBudget,
  todayISODate,
} from './lib/rulesEngine';
import {
  OperationType,
  type CategoryKey,
  type CsvProductRow,
  type CuratedLook,
  type CurationResult,
  type FeedbackKey,
  type InvoiceRecord,
  type OutcomeChoice,
  type PaymentRecord,
  type ProductRecord,
  type ReactionLogEntry,
  type RequestState,
  type SaleRecord,
  type ScreenKey,
  type SessionRecord,
  type SessionSignals,
  type StoreRecord,
  type SubscriptionRecord,
  type UserProfile,
} from './types';

function createInitialRequest(): RequestState {
  return {
    occasion: 'Wedding / Pheras',
    budget: 125000,
    styleWords: ['Regal Heritage'],
    useColors: ['Sindoor Red', 'Ivory & Gold'],
    avoidColors: ['Black Onyx'],
    owned: { outfit: false, jewellery: false, footwear: false, bag: false },
    ownedNote: '',
  };
}

function createEmptySignals(): SessionSignals {
  return {
    excludedShownIds: new Set(),
    excludedFeedbackIds: new Set(),
    boostedIds: new Set(),
    avoidMoreColors: new Set(),
    avoidStyleTags: new Set(),
    maxPriceCeiling: null,
    budgetMultiplier: 1.0,
  };
}

function SenselApp() {
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);
  const [needsAdminBootstrap, setNeedsAdminBootstrap] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [currentStore, setCurrentStore] = useState<StoreRecord | null>(null);

  const [activeScreen, setActiveScreen] = useState<ScreenKey>('request');
  const [catalog, setCatalog] = useState<ProductRecord[]>([]);
  const [storeTeam, setStoreTeam] = useState<UserProfile[]>([]);
  const [storeSessions, setStoreSessions] = useState<SessionRecord[]>([]);
  const [storeSales, setStoreSales] = useState<SaleRecord[]>([]);
  const [storeInvoices, setStoreInvoices] = useState<InvoiceRecord[]>([]);
  const [storeSubscriptions, setStoreSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [storePayments, setStorePayments] = useState<PaymentRecord[]>([]);

  const [requestState, setRequestState] = useState<RequestState>(createInitialRequest);
  const [customStyleOptions, setCustomStyleOptions] = useState<string[]>(STYLE_WORDS);
  const [signals, setSignals] = useState<SessionSignals>(createEmptySignals);
  const [lovedLooks, setLovedLooks] = useState<CuratedLook[]>([]);
  const [curationResult, setCurationResult] = useState<CurationResult>({
    looks: [],
    skippedCategories: [],
    totalValidFound: 0,
    failureReason: '',
    partialReason: '',
  });
  const [contextMsg, setContextMsg] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [reactionsLog, setReactionsLog] = useState<ReactionLogEntry[]>([]);

  const [submittingBrief, setSubmittingBrief] = useState(false);
  const [seedingProducts, setSeedingProducts] = useState(false);

  // Modals
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackTargetLookId, setFeedbackTargetLookId] = useState<string | null>(null);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [outcomeSessionId, setOutcomeSessionId] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<ProductRecord | null>(null);
  const [shortlistOpen, setShortlistOpen] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2800);
  }, []);

  const loadStoreData = useCallback(async (storeId: string) => {
    const fetchScoped = async <T,>(colName: string, maxRows = 150): Promise<T[]> => {
      try {
        const q = query(
          collection(db, colName),
          where('storeId', '==', storeId),
          limit(maxRows),
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    };

    const [prods, users, sessions, sales, invoices, subs, pays] = await Promise.all([
      fetchScoped<ProductRecord>('products', 250),
      fetchScoped<UserProfile>('users', 100),
      fetchScoped<SessionRecord>('sessions', 100),
      fetchScoped<SaleRecord>('sales', 100),
      fetchScoped<InvoiceRecord>('invoices', 100),
      fetchScoped<SubscriptionRecord>('subscriptions', 50),
      fetchScoped<PaymentRecord>('payments', 50),
    ]);

    sessions.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));

    setCatalog(prods);
    setStoreTeam(users);
    setStoreSessions(sessions);
    setStoreSales(sales);
    setStoreInvoices(invoices);
    setStoreSubscriptions(subs);
    setStorePayments(pays);
    return prods;
  }, []);

  const hydrateProfileAndStore = useCallback(
    async (user: FirebaseUser, profile: UserProfile) => {
      let storeSnap;
      try {
        storeSnap = await getDoc(doc(db, 'stores', profile.storeId));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `stores/${profile.storeId}`);
      }
      const storeRecord: StoreRecord = storeSnap.exists()
        ? ({ id: storeSnap.id, ...storeSnap.data() } as StoreRecord)
        : {
            id: profile.storeId,
            name: profile.storeId,
            invitedEmails: [],
            invites: {},
          };

      setCurrentUser(profile);
      setCurrentStore(storeRecord);
      setDeniedEmail(null);
      setDeniedMessage(null);
      setNeedsAdminBootstrap(false);

      const loadedCatalog = await loadStoreData(profile.storeId);
      const initialResult = curateLooksWithRules(
        loadedCatalog,
        createInitialRequest(),
        createEmptySignals(),
        [],
      );
      setCurationResult(initialResult);
      setContextMsg('Ready — submit the brief to save a session and build looks');
      void user;
    },
    [loadStoreData],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCurrentUser(null);
        setCurrentStore(null);
        setDeniedEmail(null);
        setDeniedMessage(null);
        setNeedsAdminBootstrap(false);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      const email = (user.email || '').toLowerCase();
      const userRef = doc(db, 'users', user.uid);

      try {
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          // Check invite-only stores first
          const inviteQuery = query(
            collection(db, 'stores'),
            where('invitedEmails', 'array-contains', email),
            limit(5),
          );
          const storeMatches = await getDocs(inviteQuery);

          if (!storeMatches.empty) {
            const invitedStoreDoc = storeMatches.docs[0];
            const storeData = invitedStoreDoc.data() as StoreRecord;
            const assignedRole = storeData.invites?.[email];
            if (assignedRole !== 'owner' && assignedRole !== 'staff') {
              setDeniedEmail(email);
              setDeniedMessage(`Invalid invite role for ${email}`);
              setAuthLoading(false);
              return;
            }

            const newProfilePayload = {
              uid: user.uid,
              email,
              displayName: (user.displayName || email.split('@')[0]).slice(0, 120),
              photoURL: (user.photoURL || '').slice(0, 500),
              role: assignedRole,
              storeId: invitedStoreDoc.id,
              createdAt: serverTimestamp(),
              lastLoginAt: serverTimestamp(),
            };
            try {
              await setDoc(userRef, newProfilePayload);
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
            }
            const createdSnap = await getDoc(userRef);
            await hydrateProfileAndStore(user, {
              id: createdSnap.id,
              ...createdSnap.data(),
            } as UserProfile);
            setAuthLoading(false);
            return;
          }

          // Bootstrapped verified admin can create the first store
          if (email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) {
            setNeedsAdminBootstrap(true);
            setAuthLoading(false);
            return;
          }

          setDeniedEmail(email);
          setDeniedMessage(null);
          setAuthLoading(false);
          return;
        }

        // Existing user: update only allowed profile fields (never role or storeId)
        const existingData = userSnap.data() as Omit<UserProfile, 'id'>;
        try {
          await updateDoc(userRef, {
            displayName: (
              user.displayName ||
              existingData.displayName ||
              email
            ).slice(0, 120),
            photoURL: (user.photoURL || existingData.photoURL || '').slice(0, 500),
            lastLoginAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }

        await hydrateProfileAndStore(user, {
          id: userSnap.id,
          ...existingData,
          displayName: user.displayName || existingData.displayName || email,
          photoURL: user.photoURL || existingData.photoURL || '',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Permission denied';
        setDeniedEmail(email);
        setDeniedMessage(msg.length > 200 ? 'Unable to verify store access.' : msg);
        showToast('Access error: permission denied');
      } finally {
        setAuthLoading(false);
      }
    });

    return unsubscribe;
  }, [hydrateProfileAndStore, showToast]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed';
      showToast('Sign-in failed: ' + msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveScreen('request');
    setActiveSessionId(null);
    setLovedLooks([]);
    setReactionsLog([]);
  };

  const handleBootstrapStore = async (storeName: string, city: string) => {
    if (!firebaseUser) return;
    const email = (firebaseUser.email || '').toLowerCase();
    setBootstrapping(true);
    try {
      const storeRef = doc(collection(db, 'stores'));
      const userRef = doc(db, 'users', firebaseUser.uid);

      try {
        await setDoc(storeRef, {
          name: storeName.slice(0, 120),
          city: city.slice(0, 80),
          invitedEmails: [email],
          invites: { [email]: 'owner' },
          ownerUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `stores/${storeRef.id}`);
      }

      try {
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          email,
          displayName: (firebaseUser.displayName || email.split('@')[0]).slice(0, 120),
          photoURL: (firebaseUser.photoURL || '').slice(0, 500),
          role: 'admin',
          storeId: storeRef.id,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
      }

      const createdSnap = await getDoc(userRef);
      await hydrateProfileAndStore(firebaseUser, {
        id: createdSnap.id,
        ...createdSnap.data(),
      } as UserProfile);
      showToast('Store created! Welcome to SENSEL.');
    } catch (err) {
      showToast('Setup failed: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBootstrapping(false);
    }
  };

  const rebuildLooks = useCallback(
    (
      nextCatalog: ProductRecord[],
      nextRequest: RequestState,
      nextSignals: SessionSignals,
      nextLoved: CuratedLook[],
      msg: string,
    ) => {
      const res = curateLooksWithRules(nextCatalog, nextRequest, nextSignals, nextLoved);
      setCurationResult(res);
      setContextMsg(msg);
      return res;
    },
    [],
  );

  const persistSession = useCallback(
    async (
      reactionEvent: string,
      res: CurationResult,
      nextReq: RequestState,
      nextSignals: SessionSignals,
      nextLog: ReactionLogEntry[],
      sessionIdOverride: string | null,
      extraMeta: Record<string, unknown> = {},
    ) => {
      if (!currentUser) return null;
      const updatedLog =
        reactionEvent && reactionEvent !== 'brief_submitted'
          ? [
              ...nextLog,
              { type: reactionEvent, at: new Date().toISOString(), ...extraMeta },
            ].slice(-200)
          : nextLog.slice(-200);
      setReactionsLog(updatedLog);

      const looksSummary = res.looks.slice(0, 10).map((l) => ({
        title: l.title,
        totalPrice: l.totalPrice,
        loved: l.loved,
        itemIds: Object.values(l.items)
          .filter((it): it is ProductRecord => Boolean(it))
          .map((it) => it.id),
      }));

      let savedId = sessionIdOverride;
      if (!savedId) {
        try {
          const ref = await addDoc(collection(db, 'sessions'), {
            storeId: currentUser.storeId,
            staffUid: currentUser.uid,
            staffEmail: currentUser.email,
            occasion: nextReq.occasion.slice(0, 80),
            budget: nextReq.budget,
            styleWords: nextReq.styleWords.slice(0, 30),
            useColors: nextReq.useColors.slice(0, 30),
            avoidColors: nextReq.avoidColors.slice(0, 30),
            owned: nextReq.owned,
            excludedShownCount: nextSignals.excludedShownIds.size,
            looksBuiltCount: res.looks.length,
            failureReason: (res.failureReason || '').slice(0, 600),
            looksSummary,
            reactions: updatedLog,
            lastReaction: reactionEvent.slice(0, 64),
            outcome: 'pending',
            billAmount: null,
            outcomeReason: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          savedId = ref.id;
          setActiveSessionId(ref.id);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'sessions');
        }
      } else {
        try {
          await updateDoc(doc(db, 'sessions', savedId), {
            excludedShownCount: nextSignals.excludedShownIds.size,
            looksBuiltCount: res.looks.length,
            failureReason: (res.failureReason || '').slice(0, 600),
            looksSummary,
            reactions: updatedLog,
            lastReaction: reactionEvent.slice(0, 64),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `sessions/${savedId}`);
        }
      }
      await loadStoreData(currentUser.storeId);
      return savedId;
    },
    [currentUser, loadStoreData],
  );

  /* ==================== SCREEN 1 HANDLERS ==================== */
  const handleResetRequest = () => {
    setRequestState({
      occasion: 'Mehendi',
      budget: 75000,
      styleWords: [],
      useColors: [],
      avoidColors: [],
      owned: { outfit: false, jewellery: false, footwear: false, bag: false },
      ownedNote: '',
    });
    setSignals(createEmptySignals());
    setActiveSessionId(null);
    setReactionsLog([]);
    showToast('Started fresh client brief');
  };

  const handleSubmitRequest = async () => {
    const safeBudget = Math.max(5000, Math.min(1000000, requestState.budget || 75000));
    const nextReq: RequestState = {
      ...requestState,
      budget: safeBudget,
      ownedNote: requestState.ownedNote.trim(),
    };
    const nextSignals = createEmptySignals();
    const freshLog: ReactionLogEntry[] = [
      { type: 'brief_submitted', at: new Date().toISOString() },
    ];

    setRequestState(nextReq);
    setSignals(nextSignals);
    setActiveSessionId(null);
    setSubmittingBrief(true);

    const res = rebuildLooks(
      catalog,
      nextReq,
      nextSignals,
      lovedLooks,
      'Built with fixed rules from your client brief',
    );
    try {
      await persistSession(
        'brief_submitted',
        res,
        nextReq,
        nextSignals,
        freshLog,
        null,
      );
      setActiveScreen('looks');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast('Failed to save session: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSubmittingBrief(false);
    }
  };

  /* ==================== SCREEN 2 & 3 HANDLERS ==================== */
  const handleLoveIt = async (lookId: string) => {
    const target = curationResult.looks.find((l) => l.id === lookId);
    if (!target) return;

    const nowLoved = !target.loved;
    const nextSignals: SessionSignals = {
      ...signals,
      boostedIds: new Set(signals.boostedIds),
    };
    let nextLoved = [...lovedLooks];

    if (nowLoved) {
      Object.values(target.items).forEach((it) => {
        if (it?.id) nextSignals.boostedIds.add(it.id);
      });
      if (!nextLoved.some((l) => l.signature === target.signature)) {
        nextLoved = [{ ...target, loved: true, occasion: requestState.occasion }, ...nextLoved];
      }
      showToast(`Saved Look ${target.lookNumber} ♥`);
    } else {
      nextLoved = nextLoved.filter((l) => l.signature !== target.signature);
    }

    const nextResult: CurationResult = {
      ...curationResult,
      looks: curationResult.looks.map((l) =>
        l.id === lookId ? { ...l, loved: nowLoved } : l,
      ),
    };

    setSignals(nextSignals);
    setLovedLooks(nextLoved);
    setCurationResult(nextResult);

    try {
      await persistSession(
        'love_it',
        nextResult,
        requestState,
        nextSignals,
        reactionsLog,
        activeSessionId,
        { lookTitle: target.title, totalPrice: target.totalPrice },
      );
    } catch {
      // already logged
    }
  };

  const handleShowMore = async () => {
    const nextExcluded = new Set(signals.excludedShownIds);
    curationResult.looks.forEach((l) => {
      Object.values(l.items).forEach((it) => {
        if (it?.id) nextExcluded.add(it.id);
      });
    });
    const nextSignals: SessionSignals = { ...signals, excludedShownIds: nextExcluded };
    setSignals(nextSignals);
    const res = rebuildLooks(
      catalog,
      requestState,
      nextSignals,
      lovedLooks,
      `Excluded ${nextExcluded.size} already-shown item(s)`,
    );
    try {
      await persistSession(
        'show_more',
        res,
        requestState,
        nextSignals,
        reactionsLog,
        activeSessionId,
        { excludedShownCount: nextExcluded.size },
      );
    } catch {
      // already logged
    }
  };

  const handleResetExclusions = async () => {
    const nextSignals = createEmptySignals();
    setSignals(nextSignals);
    const res = rebuildLooks(
      catalog,
      requestState,
      nextSignals,
      lovedLooks,
      'Reset shown & feedback exclusions',
    );
    try {
      await persistSession(
        'reset_exclusions',
        res,
        requestState,
        nextSignals,
        reactionsLog,
        activeSessionId,
      );
    } catch {
      // already logged
    }
  };

  const handleApplyFeedback = async (reasons: FeedbackKey[], note: string) => {
    const targets = feedbackTargetLookId
      ? curationResult.looks.filter((l) => l.id === feedbackTargetLookId)
      : curationResult.looks;

    const nextSignals: SessionSignals = {
      excludedShownIds: new Set(signals.excludedShownIds),
      excludedFeedbackIds: new Set(signals.excludedFeedbackIds),
      boostedIds: new Set(signals.boostedIds),
      avoidMoreColors: new Set(signals.avoidMoreColors),
      avoidStyleTags: new Set(signals.avoidStyleTags),
      maxPriceCeiling: signals.maxPriceCeiling,
      budgetMultiplier: signals.budgetMultiplier,
    };

    targets.forEach((t) => {
      Object.values(t.items).forEach((it) => {
        if (it?.id) nextSignals.excludedFeedbackIds.add(it.id);
      });
    });

    const changes: string[] = [];
    if (reasons.includes('price') && curationResult.looks.length > 0) {
      const minShownTotal = Math.min(...curationResult.looks.map((l) => l.totalPrice));
      const eightyPct = Math.floor(requestState.budget * nextSignals.budgetMultiplier * 0.8);
      const strictLower = Math.max(5000, Math.min(eightyPct, minShownTotal - 1));
      nextSignals.maxPriceCeiling = strictLower;
      changes.push(`Price capped at ${formatINR(strictLower)}`);
    }

    if (reasons.includes('colour')) {
      targets.forEach((t) => {
        if (t.items.outfit) nextSignals.avoidMoreColors.add(t.items.outfit.color);
        else {
          Object.values(t.items).forEach((it) => {
            if (it) nextSignals.avoidMoreColors.add(it.color);
          });
        }
      });
      changes.push(
        `Excluded colour(s): ${Array.from(nextSignals.avoidMoreColors).join(', ')}`,
      );
    }

    if (reasons.includes('style')) {
      targets.forEach((t) => {
        if (
          t.items.outfit &&
          Array.isArray(t.items.outfit.styles) &&
          t.items.outfit.styles.length > 0
        ) {
          nextSignals.avoidStyleTags.add(t.items.outfit.styles[0].toLowerCase());
        }
      });
      changes.push('Shifted away from rejected style');
    }

    setFeedbackOpen(false);
    setSignals(nextSignals);
    const res = rebuildLooks(
      catalog,
      requestState,
      nextSignals,
      lovedLooks,
      `Changed result (${changes.join(' • ')})`,
    );

    try {
      await persistSession(
        'not_what_i_meant',
        res,
        requestState,
        nextSignals,
        reactionsLog,
        activeSessionId,
        { reasons, note, changes },
      );
    } catch {
      // already logged
    }
  };

  /* ==================== OUTCOME RECORDING ==================== */
  const openOutcomeFor = (sessionId: string | null) => {
    const targetId = sessionId || activeSessionId;
    if (!targetId) {
      showToast('Submit a request brief first to create a session');
      return;
    }
    setOutcomeSessionId(targetId);
    setOutcomeOpen(true);
  };

  const handleSaveOutcome = async (payload: {
    sessionId: string;
    outcome: OutcomeChoice;
    billAmount: number;
    customerName: string;
    outcomeReason: string;
  }) => {
    if (!currentUser) return;
    try {
      try {
        await updateDoc(doc(db, 'sessions', payload.sessionId), {
          outcome: payload.outcome,
          billAmount: payload.outcome === 'bought' ? payload.billAmount : 0,
          outcomeReason: payload.outcomeReason.slice(0, 300),
          customerName: payload.customerName.slice(0, 120),
          outcomeRecordedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sessions/${payload.sessionId}`);
      }

      if (payload.outcome === 'bought') {
        const chosenLook = lovedLooks[0] || curationResult.looks[0];
        const itemsSold = chosenLook
          ? Object.values(chosenLook.items)
              .filter((it): it is ProductRecord => Boolean(it))
              .map((it) => ({
                productId: it.id,
                name: it.name,
                category: it.category,
                price: it.price,
              }))
              .slice(0, 20)
          : [];
        const subtotal = Math.round(payload.billAmount / 1.12);
        const gstAmount = payload.billAmount - subtotal;

        let saleId = '';
        try {
          const saleRef = await addDoc(collection(db, 'sales'), {
            storeId: currentUser.storeId,
            sessionId: payload.sessionId,
            staffUid: currentUser.uid,
            customerName: payload.customerName.slice(0, 120),
            lookTitle: (chosenLook?.title || 'In-Store Purchase').slice(0, 160),
            items: itemsSold,
            totalAmount: payload.billAmount,
            reason: payload.outcomeReason.slice(0, 300),
            createdAt: serverTimestamp(),
          });
          saleId = saleRef.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'sales');
        }

        try {
          await addDoc(collection(db, 'invoices'), {
            storeId: currentUser.storeId,
            saleId,
            invoiceNumber: 'INV-' + Date.now().toString().slice(-6),
            customerName: payload.customerName.slice(0, 120),
            subtotal,
            gstAmount,
            totalAmount: payload.billAmount,
            status: 'issued',
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'invoices');
        }
      }

      setOutcomeOpen(false);
      await loadStoreData(currentUser.storeId);
      showToast(
        `Saved session outcome: ${payload.outcome === 'bought' ? 'Bought' : 'Did Not Buy'}`,
      );
    } catch (err) {
      showToast(
        'Failed to save outcome: ' + (err instanceof Error ? err.message : String(err)),
      );
    }
  };

  /* ==================== CATALOG HANDLERS ==================== */
  const handleSeedSampleProducts = async () => {
    if (!currentUser) return;
    setSeedingProducts(true);
    try {
      const existingSkus = new Set(
        catalog.map((p) => (p.sku || '').toLowerCase()).filter(Boolean),
      );
      const toCreate = SAMPLE_PRODUCTS.filter(
        (p) => !existingSkus.has(p.sku.toLowerCase()),
      );
      if (toCreate.length === 0) {
        showToast('All sample products are already in your catalog');
        return;
      }

      const batch = writeBatch(db);
      for (const p of toCreate) {
        const ref = doc(collection(db, 'products'));
        batch.set(ref, {
          ...p,
          storeId: currentUser.storeId,
          createdAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'products');
      }

      const updatedCatalog = await loadStoreData(currentUser.storeId);
      rebuildLooks(
        updatedCatalog,
        requestState,
        signals,
        lovedLooks,
        'Sample products seeded to Firestore',
      );
      showToast(`Seeded ${toCreate.length} sample products into Firestore!`);
    } catch (err) {
      showToast(
        'Error seeding products: ' + (err instanceof Error ? err.message : String(err)),
      );
    } finally {
      setSeedingProducts(false);
    }
  };

  const handleToggleAvailable = async (item: ProductRecord) => {
    if (!currentUser) return;
    try {
      try {
        await updateDoc(doc(db, 'products', item.id), {
          available: !(item.available === true),
          stockCheckedAt: todayISODate(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `products/${item.id}`);
      }
      const updated = await loadStoreData(currentUser.storeId);
      rebuildLooks(
        updated,
        requestState,
        signals,
        lovedLooks,
        'Catalog availability updated',
      );
      showToast(`${item.name} updated & stock checked today`);
    } catch (err) {
      showToast('Update failed: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleMarkStockCheckedToday = async (item: ProductRecord) => {
    if (!currentUser) return;
    try {
      try {
        await updateDoc(doc(db, 'products', item.id), {
          stockCheckedAt: todayISODate(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `products/${item.id}`);
      }
      await loadStoreData(currentUser.storeId);
      showToast('Stock check date updated to today');
    } catch (err) {
      showToast('Update failed: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleDeleteProduct = async (item: ProductRecord) => {
    if (!currentUser) return;
    try {
      try {
        await deleteDoc(doc(db, 'products', item.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `products/${item.id}`);
      }
      const updated = await loadStoreData(currentUser.storeId);
      rebuildLooks(updated, requestState, signals, lovedLooks, 'Catalog updated');
      showToast('Product deleted');
    } catch (err) {
      showToast('Delete failed: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleSaveCatalogItem = async (payload: {
    editId: string | null;
    name: string;
    category: CategoryKey;
    price: number;
    color: string;
    rack: string;
    subtype: string;
    sku: string;
    stockCheckedAt: string;
    occasions: string[];
    styles: string[];
    photoDataUrl?: string;
  }) => {
    if (!currentUser) return;
    try {
      const baseData: Record<string, unknown> = {
        storeId: currentUser.storeId,
        sku: payload.sku,
        name: payload.name,
        category: payload.category,
        price: payload.price,
        color: payload.color,
        rack: payload.rack,
        subtype: payload.subtype,
        occasions: payload.occasions,
        styles: payload.styles,
        stockCheckedAt: payload.stockCheckedAt,
      };
      if (payload.photoDataUrl) baseData.photoDataUrl = payload.photoDataUrl;

      if (payload.editId) {
        try {
          await updateDoc(doc(db, 'products', payload.editId), {
            ...baseData,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `products/${payload.editId}`);
        }
      } else {
        try {
          await addDoc(collection(db, 'products'), {
            ...baseData,
            available: true,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'products');
        }
      }

      setCatalogModalOpen(false);
      const updated = await loadStoreData(currentUser.storeId);
      rebuildLooks(updated, requestState, signals, lovedLooks, 'Catalog updated');
      showToast('Saved to Firestore products');
    } catch (err) {
      showToast('Save failed: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleImportCsvRows = async (rows: CsvProductRow[]) => {
    if (!currentUser || rows.length === 0) return;
    try {
      let created = 0;
      let updated = 0;
      const batch = writeBatch(db);
      for (const row of rows) {
        const existing = catalog.find(
          (p) => p.sku && p.sku.toLowerCase() === row.sku.toLowerCase(),
        );
        if (existing) {
          batch.update(doc(db, 'products', existing.id), {
            ...row,
            storeId: currentUser.storeId,
            updatedAt: serverTimestamp(),
          });
          updated++;
        } else {
          batch.set(doc(collection(db, 'products')), {
            ...row,
            storeId: currentUser.storeId,
            createdAt: serverTimestamp(),
          });
          created++;
        }
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'products');
      }

      setCsvOpen(false);
      const nextCatalog = await loadStoreData(currentUser.storeId);
      rebuildLooks(
        nextCatalog,
        requestState,
        signals,
        lovedLooks,
        'Catalog updated from CSV',
      );
      showToast(`CSV imported: ${created} added, ${updated} updated`);
    } catch (err) {
      showToast(
        'CSV import failed: ' + (err instanceof Error ? err.message : String(err)),
      );
    }
  };

  /* ==================== OPS HANDLERS ==================== */
  const handleInviteEmail = async (
    rawEmail: string,
    role: 'staff' | 'owner',
  ): Promise<boolean> => {
    if (!currentStore) return false;
    const email = rawEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      showToast('Enter a valid Google email');
      return false;
    }
    const nextInvitedEmails = Array.from(
      new Set([...(currentStore.invitedEmails || []), email]),
    ).slice(0, 100);
    const nextInvites: Record<string, 'owner' | 'staff'> = {
      ...(currentStore.invites || {}),
      [email]: role,
    };

    try {
      try {
        await updateDoc(doc(db, 'stores', currentStore.id), {
          invitedEmails: nextInvitedEmails,
          invites: nextInvites,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stores/${currentStore.id}`);
      }
      setCurrentStore({
        ...currentStore,
        invitedEmails: nextInvitedEmails,
        invites: nextInvites,
      });
      showToast(`Invited ${email} as ${role}`);
      return true;
    } catch (err) {
      showToast('Invite failed: ' + (err instanceof Error ? err.message : String(err)));
      return false;
    }
  };

  const handleAdminRecordBilling = async (plan: string, amountInr: number) => {
    if (!currentUser) return;
    const safePlan = (plan.trim() || 'Atelier Pro').slice(0, 80);
    const safeAmount = Math.max(1, Number(amountInr) || 9999);
    try {
      let subId = '';
      try {
        const subRef = await addDoc(collection(db, 'subscriptions'), {
          storeId: currentUser.storeId,
          plan: safePlan,
          status: 'active',
          amountInr: safeAmount,
          updatedAt: serverTimestamp(),
        });
        subId = subRef.id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'subscriptions');
      }
      try {
        await addDoc(collection(db, 'payments'), {
          storeId: currentUser.storeId,
          subscriptionId: subId,
          amountInr: safeAmount,
          method: 'Razorpay / Admin',
          status: 'captured',
          paidAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'payments');
      }
      await loadStoreData(currentUser.storeId);
      showToast('Subscription & payment written by Admin');
    } catch (err) {
      showToast(
        'Blocked by rules (Admin/Server only): ' +
          (err instanceof Error ? err.message : String(err)),
      );
    }
  };

  const outcomeSession = useMemo(
    () => storeSessions.find((s) => s.id === outcomeSessionId) || null,
    [storeSessions, outcomeSessionId],
  );
  const defaultBill = lovedLooks[0]?.totalPrice || curationResult.looks[0]?.totalPrice || 0;

  // Keep effective budget accessible when debugging
  void getEffectiveBudget;

  if (!currentUser || !currentStore) {
    return (
      <>
        <AuthGate
          loading={authLoading}
          signingIn={signingIn}
          deniedEmail={deniedEmail}
          deniedMessage={deniedMessage}
          needsAdminBootstrap={needsAdminBootstrap}
          bootstrapEmail={firebaseUser?.email || null}
          bootstrapping={bootstrapping}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onBootstrapStore={handleBootstrapStore}
        />
        <div className={`toast ${toastVisible ? 'show' : ''}`}>{toastMsg}</div>
      </>
    );
  }

  return (
    <div>
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark">S</div>
          <div>
            <h1 className="brand-title">SENSEL</h1>
            <div className="brand-sub">
              {currentStore.name || currentStore.id} • {currentStore.city || 'Boutique'}
            </div>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary screens">
          {(
            [
              { key: 'request', label: '1. Client Request' },
              { key: 'looks', label: '2. Curated Looks' },
              { key: 'catalog', label: '3. Catalog' },
              { key: 'ops', label: '4. Store & Billing' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`nav-tab ${activeScreen === tab.key ? 'active' : ''}`}
              onClick={() => {
                setActiveScreen(tab.key);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShortlistOpen(true)}
          >
            ♥ Loved <span className="badge">{lovedLooks.length}</span>
          </button>
          <div className="user-pill">
            <span>{currentUser.displayName || currentUser.email}</span>
            <span className="role-tag">{currentUser.role.toUpperCase()}</span>
          </div>
          <button type="button" className="btn btn-soft" onClick={handleSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="sensel-container">
        {activeScreen === 'request' && (
          <RequestScreen
            requestState={requestState}
            customStyleOptions={customStyleOptions}
            submitting={submittingBrief}
            onSelectOccasion={(occ) =>
              setRequestState((prev) => ({ ...prev, occasion: occ }))
            }
            onSetBudget={(val) =>
              setRequestState((prev) => ({
                ...prev,
                budget: Math.max(5000, Math.min(1000000, val)),
              }))
            }
            onToggleStyleWord={(word) =>
              setRequestState((prev) => ({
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
              setRequestState((prev) => ({
                ...prev,
                styleWords: prev.styleWords.includes(word)
                  ? prev.styleWords
                  : [...prev.styleWords, word],
              }));
            }}
            onToggleColor={(mode, colorName) =>
              setRequestState((prev) => {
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
            onToggleOwned={(catKey) =>
              setRequestState((prev) => ({
                ...prev,
                owned: { ...prev.owned, [catKey]: !prev.owned[catKey] },
              }))
            }
            onSetOwnedNote={(ownedNote) =>
              setRequestState((prev) => ({ ...prev, ownedNote }))
            }
            onReset={handleResetRequest}
            onSubmit={handleSubmitRequest}
          />
        )}

        {activeScreen === 'looks' && (
          <LooksScreen
            requestState={requestState}
            signals={signals}
            curationResult={curationResult}
            contextMsg={contextMsg}
            onEditBrief={() => setActiveScreen('request')}
            onOpenCatalog={() => setActiveScreen('catalog')}
            onOpenOutcome={() => openOutcomeFor(null)}
            onLoveIt={handleLoveIt}
            onShowMore={handleShowMore}
            onResetExclusions={handleResetExclusions}
            onOpenFeedback={(lookId) => {
              setFeedbackTargetLookId(lookId);
              setFeedbackOpen(true);
            }}
          />
        )}

        {activeScreen === 'catalog' && (
          <CatalogScreen
            catalog={catalog}
            seeding={seedingProducts}
            onSeedSampleProducts={handleSeedSampleProducts}
            onOpenCsvModal={() => setCsvOpen(true)}
            onOpenCatalogModal={(editId) => {
              setEditProduct(
                editId ? catalog.find((p) => p.id === editId) || null : null,
              );
              setCatalogModalOpen(true);
            }}
            onToggleAvailable={handleToggleAvailable}
            onMarkStockCheckedToday={handleMarkStockCheckedToday}
            onDeleteItem={handleDeleteProduct}
          />
        )}

        {activeScreen === 'ops' && (
          <OpsScreen
            currentUser={currentUser}
            currentStore={currentStore}
            sessions={storeSessions}
            sales={storeSales}
            invoices={storeInvoices}
            team={storeTeam}
            subscriptions={storeSubscriptions}
            payments={storePayments}
            onOpenOutcome={(sid) => openOutcomeFor(sid)}
            onInviteEmail={handleInviteEmail}
            onAdminRecordBilling={handleAdminRecordBilling}
          />
        )}
      </main>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        onApply={handleApplyFeedback}
        onWarn={showToast}
      />

      <OutcomeModal
        open={outcomeOpen}
        session={outcomeSession}
        defaultBill={defaultBill}
        onClose={() => setOutcomeOpen(false)}
        onSave={handleSaveOutcome}
        onWarn={showToast}
      />

      <CsvModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImport={handleImportCsvRows}
      />

      <CatalogItemModal
        open={catalogModalOpen}
        editItem={editProduct}
        onClose={() => setCatalogModalOpen(false)}
        onSave={handleSaveCatalogItem}
        onWarn={showToast}
      />

      <ShortlistModal
        open={shortlistOpen}
        lovedLooks={lovedLooks}
        onClose={() => setShortlistOpen(false)}
        onRemove={(signature) => {
          setLovedLooks((prev) => prev.filter((l) => l.signature !== signature));
          setCurationResult((prev) => ({
            ...prev,
            looks: prev.looks.map((l) =>
              l.signature === signature ? { ...l, loved: false } : l,
            ),
          }));
        }}
        onRecordBought={() => openOutcomeFor(null)}
      />

      <div className={`toast ${toastVisible ? 'show' : ''}`}>{toastMsg}</div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SenselApp />
    </ErrorBoundary>
  );
}
