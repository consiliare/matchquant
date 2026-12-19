import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message ? String(error.message) : 'Unexpected rendering error' };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) console.error('MatchQuant ErrorBoundary:', error, info);
  }

  handleReset = () => this.setState({ hasError: false, errorMessage: '' });

  handleWipe = () => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('matchquant.')).forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-rose-500/40 p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3 text-rose-400">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-semibold">MatchQuant recovered from an error</h1>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            The safety boundary caught an unexpected state issue before the screen could go blank. Your slate is still saved locally.
          </p>
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 font-mono text-[11px] text-rose-300 break-words">
            {this.state.errorMessage}
          </div>
          <button type="button" onClick={this.handleReset}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition">
            <RotateCcw className="w-4 h-4" /> Reset view
          </button>
          <button type="button" onClick={this.handleWipe}
            className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition">
            Clear saved data and reload
          </button>
        </div>
      </div>
    );
  }
}
