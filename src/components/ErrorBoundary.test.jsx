import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ErrorBoundary, { isChunkLoadError } from './ErrorBoundary';

const Boom = () => {
  throw new Error('render failed');
};

let consoleError;
beforeEach(() => {
  // React logs caught render errors; keep the test output readable.
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => consoleError.mockRestore());

test('shows a recovery card instead of a blank screen', () => {
  render(<ErrorBoundary><Boom /></ErrorBoundary>);
  expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on this page');
  expect(screen.getByText('Try Again')).toBeInTheDocument();
  expect(screen.getByText('Reload Page')).toBeInTheDocument();
});

test('Try Again renders the screen again once the problem is gone', () => {
  const Flaky = ({ broken }) => {
    if (broken) throw new Error('render failed');
    return <p>Page works</p>;
  };
  const Harness = () => {
    const [broken, setBroken] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setBroken(false)}>fix</button>
        <ErrorBoundary><Flaky broken={broken} /></ErrorBoundary>
      </>
    );
  };
  render(<Harness />);
  fireEvent.click(screen.getByText('fix'));
  fireEvent.click(screen.getByText('Try Again'));
  expect(screen.getByText('Page works')).toBeInTheDocument();
});

test('a new resetKey (another page) clears the error', () => {
  const { rerender } = render(<ErrorBoundary resetKey="/broken"><Boom /></ErrorBoundary>);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  rerender(<ErrorBoundary resetKey="/ok"><p>Other page</p></ErrorBoundary>);
  expect(screen.getByText('Other page')).toBeInTheDocument();
});

test('a widget with fallback={null} disappears without breaking the page around it', () => {
  render(
    <div>
      <p>Main page</p>
      <ErrorBoundary fallback={null}><Boom /></ErrorBoundary>
    </div>,
  );
  expect(screen.getByText('Main page')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('recognises the errors an old tab gets after a new deploy', () => {
  expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 42 failed.' })).toBe(true);
  expect(isChunkLoadError(new Error('Loading CSS chunk 7 failed'))).toBe(true);
  expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /static/js/x.js'))).toBe(true);
  expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
});

test('after a new deploy it says so and offers only Reload', () => {
  const OldChunk = () => {
    const error = new Error('Loading chunk 12 failed.');
    error.name = 'ChunkLoadError';
    throw error;
  };
  render(<ErrorBoundary><OldChunk /></ErrorBoundary>);
  expect(screen.getByRole('alert')).toHaveTextContent('DLabMate has been updated');
  expect(screen.queryByText('Try Again')).not.toBeInTheDocument();
});
