import {
  ChevronDown,
  Lock,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CircleAlert,
} from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuthConfig } from '@/api/platform';

import './login.css';
import '../landing/metal.css';
import { mountMetal } from '../landing/hero-metal';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { GithubIcon } from '@/components/icons/GithubIcon';
import { GoogleIcon } from '@/components/icons/GoogleIcon';
import { useAuthStore } from '@/stores/auth-store';
import { apiClient } from '@/lib/api-client';
import { captureReferralFromUrl, getStoredReferral } from '@/lib/referral';

function mountGitHubFinish(button: HTMLButtonElement | null) {
  if (button)
    return mountMetal(button, matchMedia('(prefers-reduced-motion: reduce)'));
}

const mobileScreen = window.matchMedia('(max-width: 800px)');
function subscribeMobile(update: () => void) {
  mobileScreen.addEventListener('change', update);
  return () => mobileScreen.removeEventListener('change', update);
}

export function LoginPage() {
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => mobileScreen.matches,
  );
  const status = useAuthStore((s) => s.status);
  const { data: config, isFetching, error, refetch } = useAuthConfig();
  const [searchParams, setSearchParams] = useSearchParams();
  const loginError = searchParams.get('error');
  const target = searchParams.get('returnTo') ?? '';
  const returnTo = /^\/(?![\/\\])/.test(target) && !/[\r\n\t]/.test(target) ? target : '/dashboard';

  useEffect(() => {
    if (!loginError) return;
    const timer = window.setTimeout(() => {
      searchParams.delete('error');
      setSearchParams(searchParams, { replace: true });
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [loginError, searchParams, setSearchParams]);

  // A referral code may arrive as ?ref= on the login URL itself; remember it before leaving for OAuth.
  useEffect(() => {
    captureReferralFromUrl();
  }, []);

  if (status === 'authenticated') return <Navigate to={returnTo} replace />;

  const refParam = () => {
    const ref = getStoredReferral();
    return ref ? `&ref=${encodeURIComponent(ref)}` : '';
  };

  const startLogin = () => {
    window.location.assign(
      `${apiClient.baseUrl}/api/v1/auth/github/authorize?returnTo=${encodeURIComponent(returnTo)}${refParam()}`,
    );
  };

  const startGoogleLogin = () => {
    window.location.assign(
      `${apiClient.baseUrl}/api/v1/auth/google/authorize?returnTo=${encodeURIComponent(returnTo)}${refParam()}`,
    );
  };

  return (
    <main className="dl-login">
      <header className="login-mobile-bar">
        <a href="/" aria-label="DeployLane home">
          <img src="/landing/lane/logo-dark.svg" alt="DeployLane" />
          <img src="/landing/lane/logo-light.svg" alt="DeployLane" />
        </a>
        <ThemeToggle className="lane-theme size-11" />
      </header>
      {mobile ? (
        <div className="key-stage" aria-hidden="true">
          <LoginGlyphs />
          <div className="key-art">
            <div className="key-cap" />
          </div>
        </div>
      ) : (
        <Poster />
      )}
      <section className="access" aria-labelledby="welcome">
        {!mobile && <LoginGlyphs access />}
        <header>
          <a href="/" aria-label="DeployLane home">
            <ArrowLeft /> Back to home
          </a>
          <ThemeToggle className="lane-theme size-11" />
        </header>
        <div className="access-body">
          <div className="prompt-line">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 5 7 7-7 7" />
              <path className="cursor-line" d="M13 19h8" />
            </svg>
          </div>
          <h1 id="welcome">Welcome back.</h1>
          <p>Sign in to your DeployLane workspace.</p>
          {loginError && <p role="alert">{loginError}</p>}
          <div className="providers">
            {(!config || config.githubOauthEnabled) && (
              <button
                disabled={!config}
                className="provider github metal-fill"
                ref={mountGitHubFinish}
                onClick={startLogin}
              >
                <canvas aria-hidden="true" />
                <GithubIcon /> Continue with GitHub <ArrowRight />
              </button>
            )}
            {(!config || config.googleOauthEnabled) && (
              <button
                disabled={!config}
                className="provider"
                onClick={startGoogleLogin}
              >
                <GoogleIcon /> Continue with Google <ArrowRight />
              </button>
            )}
            {config &&
              !config.githubOauthEnabled &&
              !config.googleOauthEnabled && (
                <p role="alert">
                  Sign-in is disabled. Ask your administrator to enable GitHub
                  or Google.
                </p>
              )}
            {!config && (
              <div role="status" className={error && !isFetching ? "auth-warning" : undefined}>
                {isFetching ? (
                  'Checking sign-in options…'
                ) : error ? (
                  <>
                    <CircleAlert size={16} aria-hidden="true" /> Sign-in service unavailable.{' '}
                    <button
                      className="underline"
                      onClick={() => void refetch()}
                    >
                      Retry
                    </button>
                  </>
                ) : null}
              </div>
            )}
          </div>
          <details>
            <summary>
              <Lock size={17} aria-hidden="true" />What access does DeployLane need?
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            Google signs you in without connecting a repository. To deploy
            private repositories, connect GitHub and authorize the{' '}
            <code>repo</code> scope.
          </details>
        </div>
        <footer>
          {mobile ? (
            <>
              <a href="/">
                <ArrowLeft size={16} /> Back to home
              </a>
              <a href="/docs">
                Docs <ArrowUpRight size={16} />
              </a>
            </>
          ) : (
            <a href="/#how">
              How it works <ArrowUpRight />
            </a>
          )}
        </footer>
      </section>
    </main>
  );
}

const slides = [
  ['Push to GitHub.', 'Ship in seconds.'],
  ['Build and test.', 'Track every step.'],
  ['Go live.', 'Deliver globally.'],
];

function LoginGlyphs({ poster = false, access = false }) {
  const variant = poster ? 'poster-glyph' : access ? 'access-glyph' : 'login-key-glyph';
  return <span className={`login-glyphs ${variant}`} aria-hidden="true" />;
}

function Poster() {
  const [index, setIndex] = useState(0);
  const playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = useRef(0);
  const select = (i: number) => {
    setIndex((i + slides.length) % slides.length);
  };
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % slides.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [playing, index]);

  return (
    <section
      className="login-poster"
      aria-label="Deployment stages"
      aria-roledescription="carousel"
      data-slide={index}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const delta = touch.current - e.changedTouches[0].clientX;
        if (Math.abs(delta) > 55) select(index + Math.sign(delta));
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') select(index + 1);
        if (e.key === 'ArrowLeft') select(index - 1);
      }}
    >
      <LoginGlyphs poster />
      <a href="/">
        <img src="/landing/lane/logo-light.svg" alt="DeployLane home" />
      </a>
      <div className="poster-stage" aria-hidden="true">
        <div className="poster-object" key={index} />
      </div>
      <p aria-live={playing ? 'off' : 'polite'}>
        {slides[index][0]}
        <br />
        {slides[index][1]}
      </p>
      <div className="poster-controls">
        {slides.map(([name], i) => (
          <button
            key={name}
            className="pager"
            aria-label={name}
            aria-current={index === i}
            onClick={() => select(i)}
          />
        ))}
        <button
          className="step"
          aria-label="Previous slide"
          onClick={() => select(index - 1)}
        >
          <ArrowLeft />
        </button>
        <button
          className="step"
          aria-label="Next slide"
          onClick={() => select(index + 1)}
        >
          <ArrowRight />
        </button>
      </div>
    </section>
  );
}
