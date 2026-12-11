import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error state rendered cleanly for user recovery
  }

  handleDownloadEmergencyBackup = () => {
    try {
      const raw = localStorage.getItem('beikostzeit_leon_v1') || '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `beikostzeit-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Ignore if storage is inaccessible
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F7F8FA] text-[#161E29] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#161E29]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#5B6472] leading-relaxed">
              Your feeding history and plan are safely stored on this device. Reload the page to recover, or save a backup first.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 font-mono break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#161E29] hover:bg-[#243041] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleDownloadEmergencyBackup}
              className="min-h-[44px] px-4 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#161E29] text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Save Backup
            </button>
          </div>
        </div>
      </div>
    );
  }
}
