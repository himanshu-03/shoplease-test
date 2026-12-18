import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  AuthLockVaultScene,
  AuthMailWaitScene,
  AuthStorefrontScene,
} from '../components/Illustrations';
import { PrivacyPolicyModal } from '../components/PrivacyPolicyModal';
import appIconImg from '../assets/images/shoplease_icon.png';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { LanguageSegmentedSwitch, useI18n } from '../contexts/I18nContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../types';
import {
  APP_VERSION,
  isNativeCapacitorApp,
  signInWithNativeGoogle,
} from '../utils/nativeExport';
import { validateEmail, validatePersonName, validatePin } from '../utils/validation';

type AuthMode = 'login' | 'signup' | 'forgot';

function mapAuthError(code: string, fallback: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'No internet connection. Please reconnect and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). You can sign in immediately with Google below.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    default:
      return fallback || 'Authentication failed. Please try again.';
  }
}

export const AuthScreen: React.FC = () => {
  const {
    accessState,
    bootstrapError,
    retryAdminBootstrap,
    user,
    refreshUserVerification,
    logout,
  } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg('');
    setInfoMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const trimmedEmail = email.trim();
    const emailErr = validateEmail(trimmedEmail, true);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }

    if (mode === 'signup') {
      if (name.trim()) {
        const nameErr = validatePersonName(name, 'Full Name');
        if (nameErr) {
          setErrorMsg(nameErr);
          return;
        }
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoMsg('Password reset link sent. Check your inbox (and spam folder).');
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg('Account created. A verification email has been sent to your inbox.');
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = (err as { message?: string })?.message ?? '';
      setErrorMsg(mapAuthError(code, msg));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      if (isNativeCapacitorApp()) {
        const webClientId =
          (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim() ||
          firebaseConfig.oAuthClientId;
        const { idToken } = await signInWithNativeGoogle(webClientId);
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        const provider = new GoogleAuthProvider();
        await signInWithPopup(auth, provider);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = (err as { message?: string })?.message ?? '';
      setErrorMsg(mapAuthError(code, msg || 'Google Sign-In failed.'));
    } finally {
      setBusy(false);
    }
  };

  if (accessState === 'loading') {
    return (
      <div className="min-h-dvh p-safe-6 flex items-center justify-center bg-gradient-to-br from-indigo-950 via-indigo-800 to-rose-700">
        <div className="flex flex-col items-center gap-5 text-center">
          <div className="relative flex items-center justify-center">
            <div className="absolute h-20 w-20 rounded-3xl bg-rose-400/25 blur-xl animate-pulse" />
            <div className="relative h-16 w-16 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 p-1 shadow-xl">
              <div className="h-full w-full rounded-xl overflow-hidden bg-indigo-900 flex items-center justify-center">
                <img
                  src={appIconImg}
                  alt="ShopLease"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="absolute -inset-2.5 rounded-[22px] border-2 border-white/20 border-t-white border-r-rose-300 animate-spin" />
          </div>

          <div className="space-y-1">
            <p className="font-display font-bold text-xl tracking-tight text-white">
              {t('appName')}
            </p>
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-indigo-100">
              <span>{t('loadingWorkspace')}</span>
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-bounce [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-200 animate-bounce [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-rose-300 animate-bounce [animation-delay:300ms]" />
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'bootstrap_error' && user) {
    return (
      <div className="min-h-dvh p-safe-4 flex items-center justify-center app-backdrop">
        <div className="w-full max-w-md rounded-3xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl animate-modal-pop">
          <div className="h-2 bg-gradient-to-r from-indigo-600 to-rose-500" />
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-red-50 dark:bg-red-950/50 flex items-center justify-center text-red-700 dark:text-red-300">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('adminSetupIssue')}</h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
                </div>
              </div>
              <LanguageSegmentedSwitch compact />
            </div>
            <p className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3 break-words">
              {bootstrapError}
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={retryAdminBootstrap}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
              >
                <RefreshCw className="w-4 h-4" />
                {t('retryAdminSetup')}
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'unverified' && user) {
    return (
      <div className="min-h-dvh p-safe-4 flex items-center justify-center app-backdrop">
        <div className="w-full max-w-md rounded-3xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl animate-modal-pop">
          <div className="h-2 bg-gradient-to-r from-indigo-600 to-rose-500" />
          <div className="p-6 space-y-4">
            <div className="flex justify-end">
              <LanguageSegmentedSwitch compact />
            </div>
            <AuthMailWaitScene variant="verify" className="w-44 h-28 mx-auto" />
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('verifyEmailTitle')}</h1>
              <p className="text-sm text-indigo-600 dark:text-indigo-400 font-medium">{user.email}</p>
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 text-center">
              {t('verifyEmailBody')}
            </p>

            {errorMsg && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3">
                {errorMsg}
              </p>
            )}
            {infoMsg && (
              <p className="text-sm text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-xl p-3">
                {infoMsg}
              </p>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg('');
                  const ok = await refreshUserVerification();
                  if (!ok) {
                    setErrorMsg('Email is not verified yet. Please click the link in your inbox first.');
                  }
                  setBusy(false);
                }}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                <RefreshCw className="w-4 h-4" />
                {t('iveVerified')}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg('');
                  try {
                    await sendEmailVerification(user);
                    setInfoMsg('Verification email resent.');
                  } catch (err: unknown) {
                    setErrorMsg(mapAuthError((err as { code?: string })?.code ?? '', 'Could not resend email.'));
                  }
                  setBusy(false);
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {t('resendVerification')}
              </button>

              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl text-sm text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'pending' && user) {
    return (
      <div className="min-h-dvh p-safe-4 flex items-center justify-center app-backdrop">
        <div className="w-full max-w-md rounded-3xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl animate-modal-pop">
          <div className="h-2 bg-gradient-to-r from-indigo-600 to-rose-500" />
          <div className="p-6 space-y-4">
            <div className="flex justify-end">
              <LanguageSegmentedSwitch compact />
            </div>
            <AuthMailWaitScene variant="pending" className="w-44 h-28 mx-auto" />
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('waitingApprovalTitle')}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 text-center">
              Your account request has been sent to the Super Admin (<strong>{BOOTSTRAPPED_ADMIN_EMAIL}</strong>). Once approved and assigned to your properties, this workspace opens automatically.
            </p>

            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
              {t('signOut')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'rejected' && user) {
    return (
      <div className="min-h-dvh p-safe-4 flex items-center justify-center app-backdrop">
        <div className="w-full max-w-md rounded-3xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl animate-modal-pop">
          <div className="h-2 bg-gradient-to-r from-rose-600 to-indigo-600" />
          <div className="p-6 space-y-4">
            <div className="flex justify-end">
              <LanguageSegmentedSwitch compact />
            </div>
            <AuthMailWaitScene variant="declined" className="w-44 h-28 mx-auto" />
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('accessDeclinedTitle')}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 text-center">
              {t('accessDeclinedBody')}
            </p>

            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
              {t('signOut')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const heading =
    mode === 'login'
      ? t('welcomeBack')
      : mode === 'signup'
      ? t('getStarted')
      : t('resetPassword');

  const subheading =
    mode === 'login'
      ? t('loginSub')
      : mode === 'signup'
      ? t('signupSub')
      : t('forgotSub');

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-br from-indigo-950 via-indigo-700 to-rose-600 md:bg-none md:app-backdrop md:items-center md:justify-center md:p-6">
      <div className="w-full flex-1 flex flex-col md:flex-none md:max-w-4xl md:grid md:grid-cols-12 md:rounded-3xl md:overflow-hidden md:bg-white md:dark:bg-slate-900 md:shadow-2xl md:border md:border-indigo-100/80 md:dark:border-slate-800 animate-modal-pop">
        {/* Top Gradient Hero (Mobile) / Left Showcase Panel (Tablet & Desktop) */}
        <section className="relative overflow-hidden md:col-span-5 bg-gradient-to-br from-indigo-950 via-indigo-700 to-rose-600 text-white auth-hero-pad flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-rose-400/20 blur-2xl pointer-events-none animate-float-slow"
          />
          <div
            aria-hidden="true"
            className="absolute -left-14 -bottom-14 w-52 h-52 rounded-full bg-indigo-400/20 blur-2xl pointer-events-none animate-float-slow"
            style={{ animationDelay: '2.5s' }}
          />

          {/* Top Bar */}
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/25 shadow-sm shrink-0 bg-indigo-900">
                <img
                  src={appIconImg}
                  alt="ShopLease"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <span className="font-display font-bold text-base tracking-tight block leading-none truncate">
                  {t('appName')}
                </span>
                <span className="text-[11px] text-indigo-100/90 block mt-0.5 truncate">
                  {t('appTagline')}
                </span>
              </div>
            </div>

            <LanguageSegmentedSwitch darkSurface compact />
          </div>

          {/* Center Human Character Storefront Illustration */}
          <div className="relative my-3 md:my-5 flex flex-col items-center">
            <AuthStorefrontScene mode={mode} className="w-full max-w-[290px] h-32 md:h-48" />
          </div>

          {/* Desktop Value Summary */}
          <div className="relative hidden md:block space-y-2.5">
            <h2 className="font-display text-xl font-bold leading-snug">
              {t('authHeroHeadline')}
            </h2>
            <p className="text-xs text-indigo-100/90 leading-relaxed">
              {t('authHeroSub')}
            </p>
          </div>
        </section>

        {/* Curved Overlapping Form Sheet (Mobile) / Right Form Panel (Tablet & Desktop) */}
        <section className="flex-1 md:flex-none md:col-span-7 bg-white dark:bg-slate-900 rounded-t-[30px] md:rounded-none -mt-4 md:mt-0 relative z-10 px-6 pt-7 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:px-8 sm:py-8 md:p-10 flex flex-col justify-center shadow-[0_-10px_32px_rgba(30,27,75,0.18)] md:shadow-none">
          <div key={mode} className="w-full max-w-md mx-auto space-y-5 animate-page-enter">
            {/* Form Heading + Mode Switch */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {heading}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {subheading}
                </p>
              </div>
              {mode !== 'forgot' && (
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="hidden md:inline-flex shrink-0 min-h-[36px] items-center rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 transition-colors"
                >
                  {mode === 'login' ? t('getStarted') : t('signIn')}
                </button>
              )}
            </div>

            {/* Clean Segmented Toggle */}
            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-indigo-50/80 dark:bg-slate-800/90 border border-indigo-100/70 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    mode === 'login'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t('createAccount')}
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'signup' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t('fullName')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-10 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('emailAddress')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-10 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t('password')}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline py-0.5"
                      >
                        {t('forgotPassword')}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-10 pr-12 py-2 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="text-xs sm:text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3 animate-shake">
                  {errorMsg}
                </p>
              )}
              {infoMsg && (
                <p className="text-xs sm:text-sm text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-xl p-3 animate-banner-in">
                  {infoMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-95 disabled:opacity-60 transition-opacity btn-press"
              >
                <span>
                  {busy
                    ? t('pleaseWait')
                    : mode === 'forgot'
                    ? t('sendResetLink')
                    : mode === 'signup'
                    ? t('createAccount')
                    : t('signIn')}
                </span>
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {t('backToSignIn')}
                </button>
              )}
            </form>

            {mode !== 'forgot' && (
              <>
                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="mx-3 text-xs font-medium text-slate-400">{t('orContinueWith')}</span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-indigo-50/50 dark:hover:bg-slate-700 transition-colors btn-press"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  {t('continueWithGoogle')}
                </button>
              </>
            )}

            <div className="space-y-1.5 text-center">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t('authFooterNote')}
              </p>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Privacy Policy &amp; App Info · v{APP_VERSION}
              </button>
            </div>
          </div>
        </section>
      </div>
      {showPrivacyModal && <PrivacyPolicyModal onClose={() => setShowPrivacyModal(false)} />}
    </div>
  );
};

export const PinLockScreen: React.FC = () => {
  const { unlockWithPin, logout } = useAuth();
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const pinErr = validatePin(pin);
    if (pinErr) {
      setError(pinErr);
      return;
    }
    if (!unlockWithPin(pin)) {
      setError('Incorrect PIN. Try again or sign out to re-authenticate.');
      setPin('');
    }
  };

  return (
    <div className="min-h-dvh p-safe-4 flex items-center justify-center app-backdrop">
      <div className="w-full max-w-sm rounded-3xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl animate-modal-pop">
        <div className="h-2 bg-gradient-to-r from-indigo-600 to-rose-500" />
        <div className="p-6 space-y-4">
          <div className="flex justify-end">
            <LanguageSegmentedSwitch compact />
          </div>
          <AuthLockVaultScene className="w-40 h-28 mx-auto" />
          <div className="text-center space-y-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('appLocked')}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('enterPinSub')}</p>
          </div>

          <form onSubmit={handleUnlock} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="unlock-pin" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('pinCode')}
              </label>
              <input
                id="unlock-pin"
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                  setError('');
                }}
                placeholder="••••"
                className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 px-3.5 py-2 text-center text-lg tracking-widest font-mono-num text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              {error && <p className="text-xs text-red-600 dark:text-red-400 animate-shake">{error}</p>}
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 btn-press"
            >
              <KeyRound className="w-4 h-4" />
              {t('unlock')}
            </button>
          </form>

          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[44px] text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            {t('forgotPinSignOut')}
          </button>
        </div>
      </div>
    </div>
  );
};
