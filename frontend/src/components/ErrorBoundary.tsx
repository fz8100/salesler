'use client';
import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode; fallback?: ReactNode; }
interface State { hasError: boolean; }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-8">
          <div className="text-center">
            <h1 className="mb-4 text-2xl font-bold text-slate-900">Something went wrong</h1>
            <p className="mb-6 text-slate-500">Please refresh the page to try again.</p>
            <button onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}
              className="rounded-lg bg-accent-600 px-6 py-2 text-white">Refresh Page</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
