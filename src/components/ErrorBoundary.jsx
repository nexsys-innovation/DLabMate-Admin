// Catches render errors in its children and shows `fallback` (or a default recovery card), so one
// broken part of a screen can't blank the whole app. No router dependency: safe to use anywhere.
import React from 'react';

const RELOAD_KEY = 'dlm-admin-chunk-reload-at';

export const isChunkLoadError = (error) =>
  /ChunkLoadError|Loading( CSS)? chunk [\w-]+ failed|dynamically imported module/i.test(`${error?.name || ''} ${error?.message || ''}`);

// Reload at most once a minute, so a real outage can't cause a reload loop.
const reloadOnceForNewVersion = () => {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60000) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false; // storage blocked (private mode): show the card instead of risking a loop
  }
  window.location.reload();
  return true;
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.reset = this.reset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('Screen error caught:', error, info?.componentStack);
    if (this.props.reloadOnChunkError && isChunkLoadError(error)) reloadOnceForNewVersion();
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.reset();
  }

  reset() {
    this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (typeof this.props.fallback === 'function') return this.props.fallback({ error, reset: this.reset });
    if (this.props.fallback !== undefined) return this.props.fallback; // null = show nothing

    const newVersion = isChunkLoadError(error);
    return (
      <div role="alert" style={{ maxWidth: 520, margin: '64px auto', padding: 28, background: '#fff', border: '1px solid #e0eaeb', borderRadius: 16, boxShadow: '0 8px 30px rgba(12,45,50,0.08)', textAlign: 'center', fontFamily: 'inherit' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 20, color: '#0c2d32' }}>
          {newVersion ? 'DLabMate has been updated' : 'Something went wrong on this page'}
        </h2>
        <p style={{ margin: '0 0 20px', fontSize: 14, color: '#5b6b70', lineHeight: 1.6 }}>
          {newVersion
            ? 'Reload the page to get the latest version.'
            : 'Your data is safe. Try again, or reload the page. If it keeps happening, contact support@dlabmate.com.'}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {!newVersion && (
            <button type="button" onClick={this.reset} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #e0eaeb', background: '#fff', color: '#0c2d32', fontWeight: 700, cursor: 'pointer' }}>
              Try Again
            </button>
          )}
          <button type="button" onClick={() => window.location.reload()} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: '#0e7c86', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
            Reload Page
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
