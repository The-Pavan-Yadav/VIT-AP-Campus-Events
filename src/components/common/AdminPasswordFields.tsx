import { useState } from 'react';

export interface PasswordValidationResult {
  hasMinLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  score: number;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  isValid: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordValidationResult {
  const hasMinLength = password.length >= 12;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const checks = [hasMinLength, hasUpper, hasLower, hasNumber, hasSymbol];
  const score = checks.filter(Boolean).length;

  let label: PasswordValidationResult['label'] = 'Weak';
  if (score === 5) label = 'Strong';
  else if (score >= 4) label = 'Good';
  else if (score >= 3) label = 'Fair';

  return {
    hasMinLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSymbol,
    score,
    label,
    isValid: score === 5,
  };
}

export function generateStrongPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;

  const pick = (chars: string) => {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return chars[buf[0] % chars.length];
  };

  const result = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (result.length < length) {
    result.push(pick(all));
  }

  for (let i = result.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}

interface AdminPasswordFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (val: string) => void;
  onConfirmPasswordChange: (val: string) => void;
  passwordLabel?: string;
}

export function AdminPasswordFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
  passwordLabel = 'Create Password',
}: AdminPasswordFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const showMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleGenerate = () => {
    const generated = generateStrongPassword(16);
    onPasswordChange(generated);
    onConfirmPasswordChange(generated);
    setShowPassword(true);
    setShowConfirm(true);
  };

  const barColor =
    strength.score === 5
      ? 'bg-success'
      : strength.score >= 4
      ? 'bg-info'
      : strength.score >= 3
      ? 'bg-warning'
      : 'bg-light-error dark:bg-dark-error';

  return (
    <div className="flex flex-col gap-gutter-sm pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
          Password Security
        </span>
        <button
          type="button"
          onClick={handleGenerate}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-outline dark:hover:border-dark-outline font-label text-label-sm text-light-primary dark:text-dark-primary transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            key
          </span>
          Generate Strong Password
        </button>
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-label text-label-md">{passwordLabel} *</span>
        <div className="relative flex items-center">
          <input
            required
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            autoComplete="new-password"
            placeholder="Minimum 12 characters with mixed symbols"
            className="w-full pr-10 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showPassword ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
      </label>

      {/* Strength Meter */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <div className="flex-1 grid grid-cols-5 gap-1 mr-3">
            {[1, 2, 3, 4, 5].map((step) => (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors duration-state-change ${
                  password.length > 0 && strength.score >= step
                    ? barColor
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {password.length === 0 ? 'Required' : strength.label}
          </span>
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {[
            { ok: strength.hasMinLength, text: '12+ chars' },
            { ok: strength.hasUpper, text: 'Uppercase' },
            { ok: strength.hasLower, text: 'Lowercase' },
            { ok: strength.hasNumber, text: 'Number' },
            { ok: strength.hasSymbol, text: 'Symbol' },
          ].map((rule) => (
            <span
              key={rule.text}
              className={`inline-flex items-center gap-0.5 ${
                rule.ok
                  ? 'text-success dark:text-dark-on-success-container font-medium'
                  : ''
              }`}
            >
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                {rule.ok ? 'check_circle' : 'schedule'}
              </span>
              {rule.text}
            </span>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-label text-label-md">Confirm Password *</span>
        <div className="relative flex items-center">
          <input
            required
            type={showConfirm ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => onConfirmPasswordChange(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter password"
            className={`w-full pr-10 rounded bg-light-background dark:bg-dark-background border text-body-md font-mono ${
              showMismatch
                ? 'border-light-error dark:border-dark-error'
                : 'border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          />
          <button
            type="button"
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
            className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showConfirm ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
        {showMismatch && (
          <span className="font-body text-[12px] text-light-error dark:text-dark-error">
            Passwords do not match.
          </span>
        )}
        {passwordsMatch && strength.isValid && (
          <span className="font-body text-[12px] text-success dark:text-dark-on-success-container">
            Strong password verified and matched.
          </span>
        )}
      </label>
    </div>
  );
}
