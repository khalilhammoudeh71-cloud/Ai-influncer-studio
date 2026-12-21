import {PolicyLinks} from '../components/PolicyLinks';
import {ProfileFields,TermsConsent} from '../components/SignupProfile';
import {signupProfile} from '../utils/signupProfile';
import { SocialAuth } from '../components/SocialAuth';
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pause, Play, Image as ImageIcon, Target, Mic, ArrowRight, CheckCircle2, KeyRound, MailCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import toast from 'react-hot-toast';

interface LandingViewProps {
  onGetStarted: () => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot';

function getAuthRedirectUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

const SHOWCASE_IMAGES = [
  '/examples/influencer1.png',
  '/examples/influencer2.png',
  '/examples/influencer3.png',
  '/examples/influencer4.png',
];

const SHOWCASE_CAPTIONS = [
  { name: 'Sophia Laurent', niche: 'Fashion & Luxury', desc: 'Rooftop editorial, golden hour' },
  { name: 'Marcus Vega', niche: 'Lifestyle & Culture', desc: 'Candid café moment, London' },
  { name: 'Elena Moreau', niche: 'Travel & Elegance', desc: 'Parisian suite, Eiffel Tower view' },
  { name: 'Jake Carter', niche: 'Fitness & Wellness', desc: 'Training session, neon gym' },
];

export default function LandingView({ onGetStarted }: LandingViewProps) {
  const [activeShowcase, setActiveShowcase] = useState(0);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation,setConfirmation]=useState('');
  const [checkedConfirmation,setCheckedConfirmation]=useState(false);
  const mismatch=authMode==='signup' && password!==confirmation;
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialBusy,setSocialBusy]=useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySent, setRecoverySent] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError('');
    if(mismatch){
      setCheckedConfirmation(true);
      document.getElementById('auth-confirm-password')?.focus();
      return;
    }
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();

      if (authMode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
        toast.success('Signed in successfully!');
        setShowAuthModal(false);
        onGetStarted();
      } else if (authMode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: getAuthRedirectUrl(),
        });
        if (error) throw error;
        setRecoveryEmail(normalizedEmail);
        setRecoverySent(true);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data:signupProfile(new FormData(e.currentTarget)),
            emailRedirectTo: getAuthRedirectUrl(),
          },
        });
        if (error) throw error;
        if (data.session) {
          toast.success('Account created successfully!');
          setShowAuthModal(false);
          onGetStarted();
        } else {
          setConfirmationEmail(normalizedEmail);
        }
      }
    } catch (error: unknown) {
      setAuthError(getErrorMessage(error, 'Authentication failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!confirmationEmail) return;
    setResendLoading(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: confirmationEmail,
      options: { emailRedirectTo: getAuthRedirectUrl() },
    });
    setResendLoading(false);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success('A new confirmation link is on its way.');
    }
  };

  const openAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setEmail('');
    setShowPassword(false);
    setAuthError('');
    setPassword('');
    setConfirmation('');
    setCheckedConfirmation(false);
    setConfirmationEmail('');
    setRecoveryEmail('');
    setRecoverySent(false);
    setShowAuthModal(true);
  };

  const switchAuthMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthError('');
    setShowPassword(false);
    setPassword('');
    setConfirmation('');
    setCheckedConfirmation(false);
    setConfirmationEmail('');
    setRecoveryEmail('');
    setRecoverySent(false);
  };

  const [paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    if(paused||showAuthModal)return;
    const timer=window.setInterval(()=>{
      if(!document.hidden)setActiveShowcase(i=>(i+1)%SHOWCASE_IMAGES.length);
    },5000);
    return ()=>window.clearInterval(timer);
  },[paused,showAuthModal]);

  return (
    <div className="studio-public-theme min-h-screen w-screen overflow-x-hidden bg-[var(--bg-base)] text-[var(--text-primary)] flex flex-col relative selection:bg-[var(--accent-primary)] selection:text-[#161108]">

      <nav className="welcome-nav" aria-label="Welcome navigation">
        <a href="#" className="welcome-brand"><img src="/logo.png" alt="" /><span>AI Influencer Studio</span></a>
        <div className="welcome-nav-actions">
          <button onClick={() => openAuth('signup')} className="welcome-signup">Sign up</button>
          <button onClick={() => openAuth('signin')} className="btn-gold-secondary px-5 py-2.5">Sign in</button>
        </div>
      </nav>
      <main className="welcome-main">
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <div className="welcome-intro">
            <h1 id="welcome-title">An influencer.<br />A world of possibilities.</h1>
            <p className="welcome-description">Create a digital character with a look and personality of their own. Then bring them to life in photos, videos, and voice.</p>
            <div className="welcome-actions">
              <button onClick={() => openAuth('signup')} className="btn-gold-primary px-7 py-3.5">Create your account <ArrowRight size={17} /></button>
              <span className="welcome-return">Have an account? <button onClick={() => openAuth('signin')}>Sign in</button></span>
            </div>
            <p className="welcome-note">Start with one character. Build at your own pace.</p>
            <div className="welcome-formats" aria-label="What you can create">
              <span><ImageIcon size={17} /> Photos</span><span><Target size={17} /> Content plans</span><span><Mic size={17} /> Voiceovers</span>
            </div>
          </div>
          <div className="welcome-showcase">
            <figure className="welcome-portrait">
              {SHOWCASE_IMAGES.map((src,i)=><img key={src} src={src} alt={SHOWCASE_CAPTIONS[i].name+', an example AI influencer'}
                aria-hidden={i!==activeShowcase} fetchPriority={i===0?'high':'low'}/>)}
              <button type="button" className="welcome-play" aria-label={paused?'Play slideshow':'Pause slideshow'} onClick={()=>setPaused(v=>!v)}>
                {paused?<Play size={16}/>:<Pause size={16}/>}
              </button>
              <span className="welcome-example-label">AI-generated example</span>
              <figcaption><strong>{SHOWCASE_CAPTIONS[activeShowcase].name}</strong><span>{SHOWCASE_CAPTIONS[activeShowcase].niche}</span></figcaption>
            </figure>
            <div className="welcome-photo-selector" aria-label="Choose an example influencer">
              {SHOWCASE_IMAGES.map((src, i) => <button key={src} type="button" aria-label={`Show ${SHOWCASE_CAPTIONS[i].name}`} aria-pressed={activeShowcase === i} onClick={() => {setActiveShowcase(i);setPaused(true)}}><img src={src} alt="" /></button>)}
            </div>
          </div>
        </section>
        <section id="features-anchor" className="welcome-workflow" aria-labelledby="workflow-title">
          <div className="welcome-section-heading"><h2 id="workflow-title">From first idea to finished content.</h2><p>Three places to start. Everything stays together in your studio.</p></div>
          <ol className="welcome-steps">
            {[
              {title: 'Meet your influencer', description: 'Choose their appearance, give them a name, and shape their personality. We call this their persona.', image: '/examples/feature_identity.png'},
              {title: 'Make something together', description: 'Describe a photo, write a video idea, or turn a script into a voiceover. Guided controls help you get started.', image: '/examples/feature_voice.png'},
              {title: 'Build your next post', description: 'Find your creations in the Library and organize upcoming content in the Planner.', image: '/examples/feature_planner.png'},
            ].map((step, i) => <li key={step.title}><img src={step.image} alt="" loading="lazy" /><div><span className="welcome-step-number">{i + 1}</span><h3>{step.title}</h3><p>{step.description}</p></div></li>)}
          </ol>
        </section>
        <section className="welcome-closing"><div><h2>Your first character starts here.</h2><p>Give your idea a name, a face, and a voice.</p></div><button onClick={() => openAuth('signup')} className="btn-gold-primary px-7 py-3.5">Create your account <ArrowRight size={17} /></button></section>
      </main>
      <footer className="welcome-footer"><PolicyLinks/><span>© {new Date().getFullYear()}</span></footer>

      {/* Auth Modal overlay */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
            onClick={() => setShowAuthModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="auth-dialog-title"
              className="w-full max-w-md bg-[var(--bg-modal)]/95 border border-[var(--border-default)] rounded-3xl p-5 overflow-x-hidden shadow-2xl relative max-h-[calc(100dvh-2rem)] overflow-y-auto backdrop-blur-xl"
            >
              {/* Glow Orbs inside Modal */}
              <div className="absolute -top-10 -left-10 w-24 h-24 bg-[var(--accent-primary)]/10 blur-xl rounded-full" />
              <div className="pointer-events-none absolute bottom-0 right-0 w-24 h-24 bg-[var(--accent-secondary)]/10 blur-xl rounded-full" />
              
              <div className="flex items-center justify-between mb-3 relative z-10">
                <h3 id="auth-dialog-title" className="text-2xl font-black text-white">
                  {confirmationEmail
                    ? 'Check Your Email'
                    : recoverySent
                      ? 'Reset Link Sent'
                      : authMode === 'signin'
                        ? 'Welcome Back'
                        : authMode === 'signup'
                          ? 'Create Account'
                          : 'Reset Password'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  aria-label="Close authentication dialog"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white bg-white/5 hover:bg-white/10 transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {confirmationEmail ? (
                <div className="relative z-10 text-center">
                  <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 mb-5">
                    <MailCheck size={30} />
                  </div>
                  <p className="text-sm text-white/65 leading-relaxed">
                    We sent a confirmation link to <span className="text-white font-bold break-all">{confirmationEmail}</span>.
                  </p>
                  <p className="text-xs text-white/40 leading-relaxed mt-3 mb-6">
                    Open the email and select the confirmation link. You will return here signed in and ready to create.
                  </p>
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={resendLoading}
                    className="btn-gold-primary w-full py-3.5 text-sm active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {resendLoading ? 'Sending...' : 'Resend Confirmation Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signin')}
                    className="w-full mt-3 py-2.5 text-white/50 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : recoverySent ? (
                <div className="relative z-10 text-center">
                  <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/25 text-[var(--accent-primary)] mb-5">
                    <CheckCircle2 size={30} />
                  </div>
                  <p className="text-sm text-white/65 leading-relaxed">
                    If an account exists for <span className="text-white font-bold break-all">{recoveryEmail}</span>, a secure reset link is on its way.
                  </p>
                  <p className="text-xs text-white/40 leading-relaxed mt-3 mb-6">
                    Check your inbox and spam folder. The link will bring you back to create a new password.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signin')}
                    className="btn-gold-secondary w-full py-3.5 text-sm cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <>
                  {authMode !== 'forgot' && (
                    <>
                      <SocialAuth disabled={loading || socialBusy} onBusy={setSocialBusy} onStart={onGetStarted}/>

                      <div className="relative z-10 flex items-center gap-3 my-3" aria-hidden="true">
                        <div className="h-px flex-1 bg-white/10" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">or use email</span>
                        <div className="h-px flex-1 bg-white/10" />
                      </div>
                    </>
                  )}

                  {authMode === 'forgot' && (
                    <div className="relative z-10 flex items-start gap-3 rounded-2xl border border-[var(--accent-primary)]/20 bg-[var(--accent-primary)]/[0.07] p-4 mb-5">
                      <KeyRound size={18} className="text-[var(--accent-primary)] mt-0.5 shrink-0" />
                      <p className="text-xs text-white/55 leading-relaxed">Enter your account email and we will send you a secure password-reset link.</p>
                    </div>
                  )}

                  <form onSubmit={handleAuthSubmit} className="space-y-2 relative z-10">
                    {authMode==='signup' && <ProfileFields/>}
                    {authError && <p role="alert" className="rounded-xl border border-red-400/50 bg-red-500/10 p-3 text-sm text-red-400">{authError}</p>}
                    <div>
                      <label htmlFor="auth-email" className="text-[10px] font-bold text-[var(--accent-primary)] uppercase tracking-wider block mb-1.5">Email Address</label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="name@example.com"
                        value={email}
                        onChange={event => setEmail(event.target.value)}
                        className="luxury-input w-full px-4 py-2.5 text-sm"
                      />
                    </div>

                    {authMode !== 'forgot' && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="auth-password" className="text-[10px] font-bold text-[var(--accent-primary)] uppercase tracking-wider">Password</label>
                          {authMode === 'signin' && (
                            <button
                              type="button"
                              onClick={() => switchAuthMode('forgot')}
                              className="text-[10px] font-bold text-[var(--accent-primary)] hover:text-[var(--accent-secondary)] hover:underline cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <input
                          id="auth-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                          required
                          minLength={authMode === 'signup' ? 8 : undefined}
                          placeholder="••••••••"
                          value={password}
                          onChange={event => setPassword(event.target.value)}
                          className="luxury-input w-full px-4 py-2.5 text-sm"
                        />
                        <div className="flex items-center justify-between gap-2">
                          {authMode==='signup' && <span className="text-xs text-white/65">At least 8 characters</span>}
                          <button type="button" onClick={() => setShowPassword(value => !value)} aria-pressed={showPassword} className="min-h-9 text-xs text-[#E7C477]">
                            {showPassword?'Hide':'Show'} {authMode==='signup'?'passwords':'password'}
                          </button>
                        </div>
                        {authMode==='signup' && <>
                          <label htmlFor="auth-confirm-password" className="block mb-1.5 text-[10px] font-bold text-[var(--accent-primary)] uppercase tracking-wider">Confirm password</label>
                          <input id="auth-confirm-password" required autoComplete="new-password"
                            type={showPassword?'text':'password'} value={confirmation}
                            onChange={event=>{
                              const value=event.target.value;
                              setConfirmation(value);
                              if(password && value.length>=password.length)setCheckedConfirmation(true);
                            }}
                            aria-invalid={checkedConfirmation&&mismatch}
                            aria-describedby={checkedConfirmation&&mismatch?'password-match-error':undefined}
                            className="luxury-input w-full px-4 py-2.5 text-sm"/>
                          {checkedConfirmation&&mismatch&&<p role="alert" id="password-match-error" className="mt-1.5 text-sm text-red-400">Passwords don’t match. Please re-enter your password.</p>}
                        </>}
                      </div>
                    )}

                    {authMode==='signup' && <TermsConsent/>}
                    <button
                      type="submit"
                      disabled={loading || socialBusy}
                      className="btn-gold-primary w-full py-3.5 text-sm active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                    >
                      {loading
                        ? 'Processing...'
                        : authMode === 'signin'
                          ? 'Sign In'
                          : authMode === 'signup'
                            ? 'Sign Up'
                            : 'Send Reset Link'}
                    </button>
                  </form>

                  <div className="mt-3 text-center text-xs text-white/60 relative z-10">
                    {authMode === 'signin' ? (
                      <p>
                        Don't have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchAuthMode('signup')}
                          className="text-[var(--accent-primary)] font-bold hover:text-[var(--accent-secondary)] hover:underline cursor-pointer bg-transparent border-0"
                        >
                          Sign Up
                        </button>
                      </p>
                    ) : (
                      <p>
                        {authMode === 'signup' ? 'Already have an account?' : 'Remember your password?'}{' '}
                        <button
                          type="button"
                          onClick={() => switchAuthMode('signin')}
                          className="text-[var(--accent-primary)] font-bold hover:text-[var(--accent-secondary)] hover:underline cursor-pointer bg-transparent border-0"
                        >
                          Sign In
                        </button>
                      </p>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
