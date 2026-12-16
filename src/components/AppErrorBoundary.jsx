// The app-wide error boundary: clears itself when the route changes, and after a new deploy (an old
// tab asks for a JavaScript chunk that no longer exists) reloads the page once. See ErrorBoundary.jsx.
import React from 'react';
import { useLocation } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';

const AppErrorBoundary = ({ children }) => {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname} reloadOnChunkError>
      {children}
    </ErrorBoundary>
  );
};

export default AppErrorBoundary;
