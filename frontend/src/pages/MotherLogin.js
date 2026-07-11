import { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { loginMother } from '../services/api_mother';
import './MotherLogin.css';

export default function MotherLogin() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [device, setDevice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const filledCount = [phone.trim(), device.trim()].filter(Boolean).length;
  const stripState = useMemo(() => {
    if (error) return 'error';
    if (filledCount === 0) return 'empty';
    if (filledCount < 2) return 'partial';
    return 'ready';
  }, [filledCount, error]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!phone.trim() || !device.trim() || isLoading) return;
    setError('');
    setIsLoading(true);
    try {
      const digits = phone.trim().replace(/^0/, '');
      const email = '+254' + digits;
      const password = 'MTL-' + device.trim().toUpperCase();
      const response = await loginMother(email, password);
      const token = response?.data?.token;
      if (!token) throw new Error('No token returned.');
      localStorage.setItem('mamatoto_mother_token', token);
      navigate('/mother/portal');
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err.message ||
        "Couldn't sign you in. Check your phone number and device ID."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mother-login">
      <div className="mother-login__brand">
        <div className="mother-login__brand-content">
          <p className="mother-login__wordmark">MamaToto Link</p>
          <p className="mother-login__tagline">
            Your health, your baby — monitored and connected every step of the way.
          </p>
          <div className="mother-vitals-line" role="presentation">
            <svg viewBox="0 0 400 80" preserveAspectRatio="none">
              <path
                className="mother-vitals-line__path"
                d="M0,40 L60,40 L80,40 L95,10 L110,70 L125,20 L140,40 L400,40"
                fill="none"
              />
            </svg>
          </div>
        </div>
        <p className="mother-login__footer">Maternal health monitoring for mothers.</p>
      </div>

      <div className="mother-login__panel">
        <form
          className={`mother-card mother-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="mother-card__strip" />
          <div className="mother-card__body">
            <h1 className="mother-card__title">Welcome back</h1>
            <p className="mother-card__subtitle">
              Sign in to view your health readings and connect your watch.
            </p>

            <label className="ml-field" htmlFor="phone">
              <span className="ml-field__label">Phone Number</span>
              <div className="ml-field__prefixed">
                <span className="ml-field__prefix">+254</span>
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="712 345 678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  disabled={isLoading}
                  maxLength={9}
                />
              </div>
            </label>

            <label className="ml-field" htmlFor="device">
              <span className="ml-field__label">Device ID</span>
              <div className="ml-field__prefixed">
                <span className="ml-field__prefix">MTL-</span>
                <input
                  id="device"
                  type="text"
                  placeholder="NS-3"
                  value={device}
                  onChange={(e) => setDevice(e.target.value)}
                  disabled={isLoading}
                />
              </div>
              <span className="ml-field__hint">Your MamaToto Link device identifier</span>
            </label>

            {error && <p className="mother-card__error" role="alert">{error}</p>}

            <button
              type="submit"
              className="mother-card__submit"
              disabled={isLoading || !phone.trim() || !device.trim()}
            >
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>

            <div className="mother-card__footer">
              <p>
                New here?{' '}
                <Link to="/mother/register" className="mother-card__link">Create your account</Link>
              </p>
              <p style={{ marginTop: 8 }}>
                <Link to="/login" className="mother-card__link mother-card__link--muted">
                  Staff portal →
                </Link>
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
