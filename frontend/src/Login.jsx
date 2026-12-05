import { useState } from 'react';
import './Login.css';
import hospitalBackground from './assets/hospital-reference.png';

export default function Login({ onLogin, loading, error }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    function handleSubmit(event) {
        event.preventDefault();
        onLogin(email.trim(), password);
    }

    return (
        <main className="login-page">
            <section className="login-story" style={{ '--hospital-background': `url(${hospitalBackground})` }} aria-labelledby="login-story-heading">
                <div className="login-brand">
                    <span className="login-brand-icon" aria-hidden="true">✦</span>
                    <span>CareGap</span>
                </div>
                <div className="login-story-content">
                    <p className="login-eyebrow">CARE COORDINATION PLATFORM</p>
                    <h1 id="login-story-heading">Every follow-up,<br />clearly owned.</h1>
                    <p className="login-story-description">
                        One secure workspace for teams coordinating follow-ups,<br className="login-desktop-break" />
                        referrals, and the work that keeps care moving.
                    </p>
                    <ul className="login-benefits" aria-label="Platform features">
                        <li><span aria-hidden="true">✓</span> Secure staff access</li>
                        <li><span aria-hidden="true">✓</span> Clear task ownership</li>
                        <li><span aria-hidden="true">✓</span> Referral visibility</li>
                    </ul>
                </div>
                <p className="login-story-footer">Operational coordination only · No clinical decisions</p>
            </section>

            <section className="login-form-panel" aria-labelledby="login-heading">
                <div className="login-card">
                    <p className="login-eyebrow">STAFF SIGN IN</p>
                    <h2 id="login-heading">Welcome back</h2>
                    <p className="login-description">Use your authorized CareGap staff account to continue.</p>

                    {error && <div className="login-error" role="alert">{error}</div>}

                    <form onSubmit={handleSubmit} aria-busy={loading}>
                        <div className="login-field">
                            <label htmlFor="login-email">Work email</label>
                            <input id="login-email" type="email" autoComplete="username"
                                value={email} onChange={(event) => setEmail(event.target.value)}
                                placeholder="you@hospital.org" required />
                        </div>
                        <div className="login-field">
                            <label htmlFor="login-password">Password</label>
                            <input id="login-password" type="password" autoComplete="current-password"
                                value={password} onChange={(event) => setPassword(event.target.value)}
                                placeholder="Enter your password" required />
                        </div>
                        <button className="login-submit" type="submit" disabled={loading}>
                            {loading ? 'Signing in…' : 'Sign in securely'}
                        </button>
                    </form>
                    <p className="login-footer"><span aria-hidden="true" />Authorized staff only</p>
                </div>
            </section>
        </main>
    );
}

