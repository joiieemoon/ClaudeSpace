import { useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Lock, Server } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';

interface LoginFormProps {
  compact?: boolean;
  onSuccess?: () => void;
}

export function LoginForm({ compact = false, onSuccess }: LoginFormProps) {
  const { isLoading, error, apiBaseUrl, login, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState(apiBaseUrl);
  const [showServerConfig, setShowServerConfig] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const ok = await login(email, password, serverUrl);
    if (ok && onSuccess) {
      onSuccess();
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`flex flex-col gap-3 ${compact ? '' : 'rounded-xl border border-[var(--cw-border)] bg-[var(--cw-surface)] p-4'}`}
    >
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-[var(--cw-accent-soft)] text-[var(--cw-accent)] flex items-center justify-center shrink-0">
          <Lock size={14} />
        </div>
        <div>
          <h2 className="text-xs font-semibold">Sign in to Workspace</h2>
          <p className="text-[11px] text-[var(--cw-text-muted)]">
            Use your team account credentials
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700"
        >
          <AlertCircle size={13} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label
          htmlFor="cw-login-email"
          className="text-[11px] font-medium text-[var(--cw-text-muted)]"
        >
          Work Email
        </label>
        <input
          id="cw-login-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => {
            if (error) clearError();
            setEmail(e.target.value);
          }}
          placeholder="you@company.com"
          className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="cw-login-password"
          className="text-[11px] font-medium text-[var(--cw-text-muted)]"
        >
          Password
        </label>
        <input
          id="cw-login-password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            if (error) clearError();
            setPassword(e.target.value);
          }}
          placeholder="••••••••"
          className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
        />
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowServerConfig((v) => !v)}
          className="inline-flex items-center gap-1 text-[10px] text-[var(--cw-text-muted)] hover:text-[var(--cw-text)] cursor-pointer"
        >
          <Server size={10} />
          {showServerConfig ? 'Hide server URL' : 'Configure server URL'}
        </button>
        {showServerConfig && (
          <input
            type="url"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="https://claude-workspace-api.vercel.app"
            className="mt-1.5 w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-[11px] outline-none focus:border-[var(--cw-accent)]"
          />
        )}
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer"
      >
        {isLoading && <Loader2 size={13} className="animate-spin" />}
        {isLoading ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
