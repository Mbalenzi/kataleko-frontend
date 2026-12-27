import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-paper p-6">
          <div className="w-full max-w-lg rounded-2xl bg-surface p-6 shadow-2xl ring-1 ring-rot-600/30">
            <p className="font-display text-2xl font-extrabold text-rot-600">🌽 Kataleko hit a snag</p>
            <p className="mt-2 text-sm text-ink-soft">
              The interface crashed while rendering. The exact cause is below — reload to retry.
            </p>
            <pre className="mt-4 max-h-48 overflow-auto rounded-xl bg-forest-950 p-3 text-xs text-maize-300">
              {String(this.state.error?.message ?? this.state.error)}
            </pre>
            <button
              onClick={() => location.reload()}
              className="mt-4 w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]"
            >
              Reload Kataleko
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}