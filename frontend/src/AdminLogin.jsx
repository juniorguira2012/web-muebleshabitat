import { useState } from 'react';
import { LockKeyhole, UserRound } from 'lucide-react';
import { apiRequest } from './data/api';

export default function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onLogin(result.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <div className="admin-login-mark">h</div>
        <p className="admin-eyebrow">MUEBLES HÁBITAT</p>
        <h1 id="admin-login-title">Acceso a administración</h1>
        <p className="admin-login-description">Ingresa con tu usuario y contraseña para continuar.</p>
        <form className="admin-login-form" onSubmit={submit}>
          <label className="admin-field">
            Usuario
            <span className="admin-login-input">
              <UserRound size={17} aria-hidden="true" />
              <input
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={event => setUsername(event.target.value)}
              />
            </span>
          </label>
          <label className="admin-field">
            Contraseña
            <span className="admin-login-input">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                autoComplete="current-password"
                required
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
              />
            </span>
          </label>
          {error && <p className="admin-login-error" role="alert">{error}</p>}
          <button className="admin-button admin-button-primary" type="submit" disabled={submitting}>
            {submitting ? 'Verificando…' : 'Iniciar sesión'}
          </button>
        </form>
      </section>
    </main>
  );
}
