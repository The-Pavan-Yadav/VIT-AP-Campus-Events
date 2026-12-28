import { Component, ErrorInfo, ReactNode } from 'react';
import { isChunkLoadError, triggerSingleChunkReload } from '../../lib/chunkRecovery';
import { BrandLogo } from './BrandLogo';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  reloading: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    error: null,
    reloading: false,
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, error, reloading: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info.componentStack);
    if (isChunkLoadError(error) && triggerSingleChunkReload()) {
      this.setState({ reloading: true });
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.state.reloading) {
      return (
        <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 px-4 bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <BrandLogo size="lg" rounded="rounded-lg" className="animate-pulse" />
          <span className="font-body text-[14px]">Updating to the latest version...</span>
        </div>
      );
    }

    const chunkError = isChunkLoadError(this.state.error);

    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 py-10 bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface">
        <div className="w-full max-w-sm rounded-[16px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center shadow-[0_2px_10px_rgba(24,24,27,0.05)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.34)] flex flex-col items-center gap-3">
          <BrandLogo size="md" rounded="rounded-lg" />
          <h1 className="font-title text-[17px] leading-[22px] font-semibold tracking-[-0.015em]">
            {chunkError ? 'New version available' : 'Something went wrong'}
          </h1>
          <p className="font-body text-[13.5px] leading-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {chunkError
              ? 'A newer update of VIT-AP Campus Events was published. Reload to load the latest version.'
              : 'This page hit an unexpected error while rendering. Please reload to try again.'}
          </p>
          {!chunkError && this.state.error?.message && (
            <p className="w-full rounded-[8px] bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 font-mono text-[11px] leading-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words text-left">
              {this.state.error.message}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-1 inline-flex items-center justify-center min-h-[42px] px-5 rounded-[10px] bg-[#7C1D2E] dark:bg-[#9E2A3F] text-white font-label text-[13px] font-semibold hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }
}
