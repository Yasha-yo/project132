import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        friendly = `Database operation (${parsed.operationType || 'request'} on ${
          parsed.path || 'collection'
        }) could not be completed: ${parsed.error}`;
      }
    } catch {
      // plain text error message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#2D1027] p-6 text-[#F7ECEF]">
          <div className="w-full max-w-lg rounded-2xl border border-[#F7ECEF]/15 bg-[#36132E] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#F2798F]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="text-lg font-bold text-[#F7ECEF]">
                Something went wrong
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#EAD7DF]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#D9384A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reload Page</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
