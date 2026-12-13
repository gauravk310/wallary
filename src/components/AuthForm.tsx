'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';

interface AuthFormProps {
  mode: 'login' | 'register';
}

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isRegister = mode === 'register';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isRegister ? { name, email, password } : { email, password }
        ),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        setLoading(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main className="auth-split">
      {/* Left Pastel Mint Panel */}
      <section className="auth-left" aria-hidden="true">
        <svg
          className="auth-illustration"
          viewBox="0 0 360 280"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Soft glow circle */}
          <circle cx="180" cy="140" r="108" fill="#ffffff" fillOpacity="0.65" />

          {/* Floating document & folder outlines */}
          <rect
            x="68"
            y="84"
            width="64"
            height="82"
            rx="6"
            transform="rotate(-8 68 84)"
            fill="#ffffff"
            stroke="#374151"
            strokeWidth="1.6"
          />
          <line x1="80" y1="104" x2="116" y2="99" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" />
          <line x1="82" y1="116" x2="118" y2="111" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" />
          <line x1="84" y1="128" x2="110" y2="124" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" />

          <rect
            x="114"
            y="96"
            width="72"
            height="92"
            rx="6"
            fill="#ffffff"
            stroke="#374151"
            strokeWidth="1.6"
          />
          <line x1="126" y1="114" x2="172" y2="114" stroke="#6b9e78" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="126" y1="128" x2="172" y2="128" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
          <line x1="126" y1="140" x2="160" y2="140" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
          <line x1="126" y1="152" x2="168" y2="152" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />

          {/* Desk & laptop */}
          <rect x="150" y="168" width="136" height="8" rx="4" fill="#86efac" stroke="#374151" strokeWidth="1.5" />
          <line x1="172" y1="176" x2="172" y2="232" stroke="#374151" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="264" y1="176" x2="264" y2="232" stroke="#374151" strokeWidth="2.2" strokeLinecap="round" />

          {/* Person at desk */}
          <circle cx="218" cy="116" r="16" fill="#ffffff" stroke="#374151" strokeWidth="1.8" />
          <path d="M203 114C205 102 218 96 230 103C234 106 235 112 233 116" fill="#263238" />
          <path
            d="M196 168C196 149 205 138 218 138C231 138 240 149 240 168H196Z"
            fill="#bbf7d0"
            stroke="#374151"
            strokeWidth="1.8"
          />

          {/* Plant pot */}
          <path d="M74 208H96L93 232H77L74 208Z" fill="#374151" />
          <path d="M85 208V186" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="77" cy="192" rx="7" ry="4" transform="rotate(-25 77 192)" fill="#86efac" stroke="#374151" strokeWidth="1.2" />
          <ellipse cx="93" cy="190" rx="7" ry="4" transform="rotate(25 93 190)" fill="#86efac" stroke="#374151" strokeWidth="1.2" />

          {/* Floating badge */}
          <rect x="218" y="64" width="44" height="32" rx="6" fill="#ffffff" stroke="#86efac" strokeWidth="1.6" />
          <circle cx="234" cy="80" r="6" fill="#bbf7d0" stroke="#4ade80" strokeWidth="1.4" />
          <circle cx="248" cy="76" r="4" fill="#bbf7d0" stroke="#4ade80" strokeWidth="1.4" />
        </svg>

        <h2 className="auth-left-title">Wallary Workspace</h2>
        <p className="auth-left-subtitle">
          Organize, store, and access your files effortlessly in one clean workspace
        </p>

        <div className="auth-dots">
          <span className="auth-dot" />
          <span className="auth-dot active" />
          <span className="auth-dot" />
          <span className="auth-dot" />
        </div>
      </section>

      {/* Right White Form Panel */}
      <section className="auth-right">
        <div className="auth-form-wrap">
          <div className="auth-wordmark">
            <span>WALLARY</span>
            <span className="auth-wordmark-accent">HUB</span>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="name">Full Name</label>
                <input
                  id="name"
                  className="auth-input"
                  type="text"
                  required
                  placeholder="Gaurav Kadam"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                className="auth-input"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <div className="password-wrap">
                <input
                  id="password"
                  className="auth-input auth-input-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="auth-field">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  id="confirmPassword"
                  className="auth-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            )}

            <button className="auth-submit-btn" type="submit" disabled={loading}>
              {loading
                ? 'Please wait...'
                : isRegister
                ? 'Create Account'
                : 'Sign in'}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? (
              <>
                Already have an account? <Link href="/login">Sign in</Link>
              </>
            ) : (
              <>
                Are you new? <Link href="/register">Create an Account</Link>
              </>
            )}
          </p>
        </div>
      </section>
    </main>
  );
}
