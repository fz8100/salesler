'use client';
import { Component, type ReactNode } from 'react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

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
            {/* TODO: i18n — class component cannot use hooks */}
            <Typography variant="h1" as="h1" className="mb-4">Something went wrong</Typography>
            <Typography variant="bodyMd" className="mb-6">Please refresh the page to try again.</Typography>
            <Button onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}>
              Refresh Page
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
