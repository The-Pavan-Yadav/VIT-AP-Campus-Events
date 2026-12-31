import { Modal } from '../common/Modal';

interface MaintenanceConfirmModalProps {
  open: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function MaintenanceConfirmModal({
  open,
  busy = false,
  onCancel,
  onConfirm,
}: MaintenanceConfirmModalProps) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title="Enable Full-Screen Maintenance?"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-gutter-md">
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
          The public website will be temporarily unavailable to visitors and students. Admin and
          Super Admin portals will remain accessible.
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-gutter-sm pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-9 px-4 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low font-label text-label-md transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="h-9 px-4 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-md inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
          >
            {busy && (
              <span
                className="material-symbols-outlined text-[16px] animate-spin"
                aria-hidden="true"
              >
                progress_activity
              </span>
            )}
            <span>{busy ? 'Enabling...' : 'Enable Maintenance'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
