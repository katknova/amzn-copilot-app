import { FormEvent, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { SortingHubIllustration } from './LogisticsIllustration';
import { AuthUser, signInUser, signUpUser } from '../utils/api';

interface LandingPageProps {
  onAuthenticated?: (token: string, user: AuthUser) => void;
  signIn?: typeof signInUser;
  signUp?: typeof signUpUser;
}

export function LandingPage({
  onAuthenticated,
  signIn = signInUser,
  signUp = signUpUser,
}: LandingPageProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openDialog = (
    triggerEl: HTMLButtonElement | null,
    initialTab: 'signin' | 'signup' = 'signin'
  ) => {
    openerRef.current = triggerEl;
    setAuthTab(initialTab);
    setErrorMsg('');
    setInfoMsg('');
    setIsOpen(true);
    const dlg = dialogRef.current;
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
    }
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 20);
  };

  const closeDialog = () => {
    const dlg = dialogRef.current;
    if (dlg && dlg.open) {
      dlg.close();
    }
    setIsOpen(false);
    openerRef.current?.focus();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Enter a valid work email address.');
      emailInputRef.current?.focus();
      return;
    }
    if (!password || (authTab === 'signup' && password.length < 8)) {
      setErrorMsg(
        authTab === 'signup'
          ? 'Password must be at least 8 characters.'
          : 'Enter your password.'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (authTab === 'signup') {
        const res = await signUp({
          email: trimmedEmail,
          password,
          fullName: fullName.trim(),
        });
        if (res.requiresEmailConfirmation) {
          setInfoMsg(
            res.message ||
              'Account created. Check your email to confirm your address before signing in.'
          );
          setPassword('');
          setAuthTab('signin');
          return;
        }
        if (res.token && res.user) {
          closeDialog();
          onAuthenticated?.(res.token, res.user);
        }
      } else {
        const res = await signIn({ email: trimmedEmail, password });
        closeDialog();
        onAuthenticated?.(res.token, res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-landing-fog text-ink">
      {/* Navy Masthead with Orange Rule */}
      <header className="bg-amazon-navy text-white border-b-4 border-amazon-orange">
        <div className="w-full max-w-[1280px] mx-auto px-4 lg:px-8 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-[16px] leading-[24px] font-semibold tracking-tight text-white whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Amazon Shipping
            </span>
            <span className="text-landing-rule/50" aria-hidden="true">
              /
            </span>
            <span
              className="text-[16px] leading-[24px] font-semibold text-amazon-orange whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Enterprise Opportunity Copilot
            </span>
          </div>

          <nav aria-label="Landing navigation" className="flex flex-wrap items-center gap-6">
            <a
              href="#workflow"
              className="inline-flex items-center min-h-[44px] text-[14px] font-semibold text-white/90 hover:text-amazon-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange focus-visible:ring-offset-2 focus-visible:ring-offset-amazon-navy rounded-[4px] whitespace-nowrap"
            >
              Assessment workflow
            </a>
            <button
              type="button"
              onClick={(e) => openDialog(e.currentTarget, 'signin')}
              className="inline-flex items-center min-h-[44px] px-4 rounded-[6px] border border-amazon-orange text-amazon-orange text-[14px] font-semibold hover:bg-amazon-orange hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange focus-visible:ring-offset-2 focus-visible:ring-offset-amazon-navy transition-colors duration-120 whitespace-nowrap"
            >
              Sign in
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="w-full max-w-[1280px] mx-auto px-4 lg:px-8 py-8 lg:py-10 flex flex-col gap-8">
          <div className="max-w-3xl mx-auto text-center flex flex-col items-center gap-4">
            <p className="text-[13px] leading-[18px] font-semibold text-deep-orange">
              Spain &amp; Portugal B2C Parcel Qualification
            </p>

            <h1
              className="text-[28px] sm:text-[32px] leading-[34px] sm:leading-[38px] font-semibold text-amazon-navy text-balance"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.5px' }}
            >
              Assess enterprise parcel deals with cited evidence before you quote.
            </h1>

            <p className="text-[14px] leading-[20px] text-landing-slate max-w-[60ch]">
              Upload customer RFQs, shipment tables, and discovery notes. The Copilot flags material data gaps, evaluates Mainland Spain and Balearics B2C service fit, models margin-checked pricing scenarios, and drafts a customer-ready proposal.
            </p>

            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={(e) => openDialog(e.currentTarget, 'signin')}
                className="inline-flex items-center justify-center gap-2 min-h-[56px] px-8 rounded-[6px] bg-amazon-orange text-ink text-[16px] font-semibold hover:bg-amazon-orange/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep-orange focus-visible:ring-offset-2 transition-colors duration-120"
              >
                <span>Sign in to workspace</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(e) => openDialog(e.currentTarget, 'signup')}
                className="inline-flex items-center justify-center min-h-[56px] px-6 rounded-[6px] bg-surface border border-control-border text-amazon-navy text-[15px] font-semibold hover:bg-landing-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep-orange focus-visible:ring-offset-2 transition-colors duration-120"
              >
                Create account
              </button>
            </div>

            <p className="text-[13px] leading-[18px] text-landing-slate max-w-[60ch]">
              Built for Amazon Shipping Enterprise Business Development teams assessing Spain and Portugal opportunities, with active challenge coverage across mainland Spain and the Balearic Islands.
            </p>
          </div>

          {/* Wide Framed Local Logistics Showcase */}
          <figure className="bg-surface border border-landing-rule rounded-[8px] overflow-hidden">
            <SortingHubIllustration />
            <figcaption className="bg-amazon-navy text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-t-4 border-amazon-orange">
              <span className="text-[13px] leading-[18px] text-white">
                Iberia B2C Hub · Mainland Spain &amp; Balearic Islands · 1–2 day transit
              </span>
              <span className="text-[13px] leading-[18px] font-semibold text-amazon-orange tabular-nums">
                ≤ 15 kg · 80 × 80 × 60 cm
              </span>
            </figcaption>
          </figure>
        </section>

        {/* Assessment Workflow Section */}
        <section id="workflow" className="bg-landing-wash border-t border-landing-rule py-10">
          <div className="w-full max-w-[1280px] mx-auto px-4 lg:px-8 flex flex-col gap-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <h2
                className="text-[20px] leading-[28px] font-bold text-amazon-navy"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Four-stage qualification workflow
              </h2>
              <p className="text-[14px] leading-[20px] text-landing-slate max-w-[54ch]">
                Every service-fit ruling, volume estimate, and quoted EUR rate links back to its cited source or documented assumption.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <li className="bg-surface border border-landing-rule rounded-[8px] p-6 flex flex-col gap-1.5">
                <h3 className="text-[14px] leading-[20px] font-semibold text-amazon-navy">
                  1. Intake and evidence extraction
                </h3>
                <p className="text-[14px] leading-[20px] text-landing-slate">
                  Upload PDFs, Word RFQs, Excel shipment tables, PowerPoint decks, or discovery notes with page, section, slide, and cell citations.
                </p>
              </li>

              <li className="bg-surface border border-landing-rule rounded-[8px] p-6 flex flex-col gap-1.5">
                <h3 className="text-[14px] leading-[20px] font-semibold text-amazon-navy">
                  2. Decision-first data review
                </h3>
                <p className="text-[14px] leading-[20px] text-landing-slate">
                  Inspect conflicting weight shares, delivery-attempt gaps, or unverified peak terms before recommendations appear. Pause to correct or continue with provisional tags.
                </p>
              </li>

              <li className="bg-surface border border-landing-rule rounded-[8px] p-6 flex flex-col gap-1.5">
                <h3 className="text-[14px] leading-[20px] font-semibold text-amazon-navy">
                  3. Internal opportunity report
                </h3>
                <p className="text-[14px] leading-[20px] text-landing-slate">
                  Review Pursue, Pursue with conditions, or Pass verdict, serviceable volume split, three margin-checked pricing tiers, historical comparables, and exportable report PDF.
                </p>
              </li>

              <li className="bg-surface border border-landing-rule rounded-[8px] p-6 flex flex-col gap-1.5">
                <h3 className="text-[14px] leading-[20px] font-semibold text-amazon-navy">
                  4. Customer proposal preview
                </h3>
                <p className="text-[14px] leading-[20px] text-landing-slate">
                  Generate a clean A4 customer proposal with rates omitted pending confirmation by default, or qualified indicative EUR rates for feasible scenarios.
                </p>
              </li>
            </ol>
          </div>
        </section>
      </main>

      {/* Sign-in / Sign-up Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby="auth-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeDialog();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md bg-surface border border-control-border rounded-[8px] shadow-xl p-0"
      >
        {isOpen && (
          <form onSubmit={handleSubmit} className="flex flex-col" noValidate>
            <header className="bg-amazon-navy text-white px-6 py-4 border-b-4 border-amazon-orange flex items-center justify-between gap-4">
              <h2
                id="auth-dialog-title"
                className="text-[16px] leading-[24px] font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {authTab === 'signin'
                  ? 'Sign in to Copilot workspace'
                  : 'Create Copilot account'}
              </h2>
              <button
                type="button"
                onClick={closeDialog}
                aria-label="Close authentication dialog"
                className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] text-white hover:text-amazon-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amazon-orange"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>

            <div className="p-6 bg-surface flex flex-col gap-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-landing-wash rounded-[6px]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setErrorMsg('');
                  }}
                  className={`min-h-[40px] rounded-[4px] text-[14px] font-semibold transition-colors ${
                    authTab === 'signin'
                      ? 'bg-surface text-amazon-navy shadow-sm'
                      : 'text-landing-slate hover:text-amazon-navy'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`min-h-[40px] rounded-[4px] text-[14px] font-semibold transition-colors ${
                    authTab === 'signup'
                      ? 'bg-surface text-amazon-navy shadow-sm'
                      : 'text-landing-slate hover:text-amazon-navy'
                  }`}
                >
                  Sign up
                </button>
              </div>

              {infoMsg && (
                <div
                  role="status"
                  className="p-3 rounded-[6px] bg-success text-on-success text-[13px] font-semibold"
                >
                  {infoMsg}
                </div>
              )}

              {authTab === 'signup' && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-full-name"
                    className="text-[14px] leading-[20px] font-semibold text-amazon-navy"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-full-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-deep-orange focus:ring-offset-2"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-[14px] leading-[20px] font-semibold text-amazon-navy"
                >
                  Work email
                </label>
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="name@company.com"
                  className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-deep-orange focus:ring-offset-2"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-password"
                  className="text-[14px] leading-[20px] font-semibold text-amazon-navy"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={
                    authTab === 'signup'
                      ? 'Minimum 8 characters'
                      : 'Enter your password'
                  }
                  className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-control-border text-ink text-[14px] focus:outline-none focus:ring-2 focus:ring-deep-orange focus:ring-offset-2"
                />
                {errorMsg && (
                  <p
                    role="alert"
                    className="text-[13px] leading-[18px] text-on-critical font-semibold mt-0.5"
                  >
                    {errorMsg}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[6px] bg-surface border border-control-border text-amazon-navy text-[14px] font-semibold hover:bg-landing-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep-orange focus-visible:ring-offset-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[6px] bg-amazon-orange text-ink text-[14px] font-semibold hover:bg-amazon-orange/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep-orange focus-visible:ring-offset-2"
                >
                  {submitting
                    ? authTab === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : authTab === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
