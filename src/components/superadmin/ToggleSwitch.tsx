interface ToggleSwitchProps {
  id?: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (nextChecked: boolean) => void;
}

export function ToggleSwitch({
  id,
  checked,
  disabled = false,
  label,
  onChange,
}: ToggleSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary'
          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-transform duration-150 ease-out ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}
