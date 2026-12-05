import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';

const ADMIN_EMAIL = 'sousaentony@gmail.com';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  firestoreConnected: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function bootstrapUserRecords(user: User): Promise<void> {
  if (!user.emailVerified) return;

  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: (user.displayName || user.email?.split('@')[0] || 'Operador').slice(0, 120),
        role: 'trader',
        photoURL: (user.photoURL || '').slice(0, 512),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  const prefRef = doc(db, 'user_preferences', user.uid);
  try {
    const prefSnap = await getDoc(prefRef);
    if (!prefSnap.exists()) {
      await setDoc(prefRef, {
        userId: user.uid,
        language: 'pt-BR',
        defaultTimeframe: '15m',
        defaultMarket: 'CRYPTO',
        notificationsEnabled: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `user_preferences/${user.uid}`);
  }

  const riskRef = doc(db, 'risk_settings', user.uid);
  try {
    const riskSnap = await getDoc(riskRef);
    if (!riskSnap.exists()) {
      await setDoc(riskRef, {
        userId: user.uid,
        riskPerTradePct: 1,
        maxDailyLossPct: 3,
        maxWeeklyLossPct: 7,
        maxDrawdownPct: 12,
        maxDailyTrades: 10,
        maxConsecutiveLosses: 3,
        maxMarketExposurePct: 40,
        maxOpenPositions: 4,
        maxLeverage: 2,
        killSwitchActive: false,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `risk_settings/${user.uid}`);
  }

  const accountRef = doc(db, 'paper_accounts', `paper_${user.uid}`);
  try {
    const accSnap = await getDoc(accountRef);
    if (!accSnap.exists()) {
      await setDoc(accountRef, {
        userId: user.uid,
        currency: 'USDT',
        initialCapital: 10000,
        balance: 10000,
        equity: 10000,
        simulated: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paper_accounts/paper_${user.uid}`);
  }

  const portfolioRef = doc(db, 'portfolios', `port_${user.uid}`);
  try {
    const portSnap = await getDoc(portfolioRef);
    if (!portSnap.exists()) {
      await setDoc(portfolioRef, {
        userId: user.uid,
        name: 'Portfólio Simulado Principal',
        environment: 'PAPER',
        totalEquity: 10000,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `portfolios/port_${user.uid}`);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(true);

  useEffect(() => {
    testFirestoreConnection().then(setFirestoreConnected);

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await bootstrapUserRecords(nextUser);
        } catch (err) {
          console.error('Bootstrap error:', err);
        }
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const isAdmin = Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified);

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
    }
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        firestoreConnected,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerification,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
