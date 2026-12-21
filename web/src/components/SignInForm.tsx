import { useState, type FormEvent } from 'react';
import { ApiError, login } from '../api';
import { ErrorNotice } from '../components/Layout';
import { useApp } from '../context';
import { useI18n } from '../i18n';

interface SignInFormProps {
  onSuccess?: () => void;
  submitLabel?: string;
}

export function SignInForm({ onSuccess, submitLabel }: SignInFormProps) {
  const { refreshMe } = useApp();
  const { t } = useI18n();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id.trim() || !password) {
      setError(t.invalidCredentials);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(id.trim(), password);
      await refreshMe();
      setPassword('');
      onSuccess?.();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError(t.rateLimited(err.retryAfterSeconds));
        } else if (err.status === 401 || err.status === 400) {
          setError(t.invalidCredentials);
        } else if (err.status === 403) {
          setError(t.errForbidden);
        } else {
          setError(t.errServiceUnavailable);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
    >
      {error && <ErrorNotice message={error} />}
      <label className="field">
        {t.usernameLabel}
        <input
          type="text"
          autoComplete="username"
          value={id}
          onChange={(e) => setId(e.target.value)}
          disabled={submitting}
          required
        />
      </label>
      <label className="field">
        {t.passwordLabel}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          required
        />
      </label>
      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting ? t.signingIn : (submitLabel ?? t.signIn)}
      </button>
    </form>
  );
}
