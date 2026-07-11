import { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { registerMother } from '../services/api_mother';
import './MotherRegister.css';

export default function MotherRegister() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [device, setDevice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const filledCount = [name.trim(), phone.trim(), device.trim()].filter(Boolean).length;
  const stripState = useMemo(() => {
    if (error) return 'error';
    if (filledCount === 0) return 'empty';
    if (filledCount < 3) return 'partial';
    return 'ready';
  }, [filledCount, error]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !device.trim() || isLoading) return;
    if (phone.trim().length < 9) {
      setError('Enter 9 digits after +254 (e.g. 712 345 678)');
      return;
    }
    setError('');
    setIsLoading(true);
    try {
      const digits = phone.trim().replace(/^0/, '');
      const email = '+254' + digits;
      const password = 'MTL-' + device.trim().toUpperCase();
      const response = await registerMother(name.trim(), email, password);
      const token = response?.data?.token;
      if (!token) throw new Error('No token returned.');
      localStorage.setItem('mamatoto_mother_token', token);
      navigate('/mother/portal');
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err.message ||
        "Couldn't create your account. The phone number may already be registered."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mother-register">
      <div className="mother-register__brand">
        <div className="mother-register__brand-content">
          <p className="mother-register__wordmark">MamaToto Link</p>
          <p className="mother-register__tagline">
            Join the platform that keeps you and your care team connected throughout your pregnancy.
          </p>
          <div className="mr-vitals-line" role="presentation">
            <svg viewBox="0 0 400 80" preserveAspectRatio="none">
              <path
                className="mr-vitals-line__path"
                d="M0,40 L60,40 L80,40 L95,10 L110,70 L125,20 L140,40 L400,40"
                fill="none"
              />
            </svg>
          </div>
        </div>
        <p className="mother-register__footer">Maternal health monitoring for mothers.</p>
      </div>

      <div className="mother-register__panel">
        <form
          className={`mr-card mr-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="mr-card__strip" />
          <div className="mr-card__body">
            <h1 className="mr-card__title">Create Account</h1>
            <p className="mr-card__subtitle">
              Register with your name, phone number, and MamaToto Link device ID.
            </p>

            <label className="mr-field" htmlFor="name">
              <span className="mr-field__label">Full Name</span>
              <input
                id="name"
                type="text"
                className="mr-field__input"
                placeholder="Your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isLoading}
                autoComplete="name"
              />
            </label>

            <label className="mr-field" htmlFor="phone">
              <span className="mr-field__label">Phone Number</span>
              <div className="mr-field__prefixed">
                <span className="mr-field__prefix">+254</span>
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
              <span className="mr-field__hint">This will be your login ID</span>
            </label>

            <label className="mr-field" htmlFor="device">
              <span className="mr-field__label">MamaToto Link Device ID</span>
              <div className="mr-field__prefixed">
                <span className="mr-field__prefix">MTL-</span>
                <input
                  id="device"
                  type="text"
                  placeholder="NS-3"
                  value={device}
                  onChange={(e) => setDevice(e.target.value)}
                  disabled={isLoading}
                />
              </div>
              <span className="mr-field__hint">Found on the label of your device · This is your password</span>
            </label>

            {error && <p className="mr-card__error" role="alert">{error}</p>}

            <button
              type="submit"
              className="mr-card__submit"
              disabled={isLoading || !name.trim() || !phone.trim() || !device.trim()}
            >
              {isLoading ? 'Creating account…' : 'Create Account'}
            </button>

            <p className="mr-card__footer-text">
              Already registered?{' '}
              <Link to="/mother/login" className="mr-card__link">Sign in</Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
