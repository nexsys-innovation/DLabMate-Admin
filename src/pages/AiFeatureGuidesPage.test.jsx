import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AiFeatureGuidesPage from './AiFeatureGuidesPage';
import { apiRequest } from '../api';

jest.mock('../api', () => ({ apiRequest: jest.fn() }));

const builtInGuide = {
  _id: 'g1', topicKey: 'repeat_remake_cases', title: 'Repeat Cases (our version)', category: 'cases', keywords: ['repeat'],
  navigationPath: 'Case Details', summary: 'Our lab notes', instructions: 'Ask the manager first.', isActive: true,
  isBuiltIn: true, editedByAdmin: true, builtInVersion: 1,
  builtInUpdate: { version: 2, title: 'Repeat & Remake Cases (First 3 Free)', summary: 'New summary', navigationPath: "Case Details -> 'Repeat' button", instructions: "Click 'Register Repeat Case'." },
};
const customGuide = { _id: 'g2', topicKey: 'lab_holidays', title: 'Lab Holidays', category: 'general', keywords: [], summary: 's', instructions: 'i', isActive: true, isBuiltIn: false, editedByAdmin: true, builtInUpdate: null };

beforeEach(() => {
  jest.clearAllMocks();
  apiRequest.mockImplementation(async (path) => (path.startsWith('/api/admin/feature-guides?') || path === '/api/admin/feature-guides'
    ? { success: true, data: [builtInGuide, customGuide] }
    : { success: true }));
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

test('an edited built-in guide shows the newer version, which the admin can view and use', async () => {
  render(<AiFeatureGuidesPage />);
  expect(await screen.findByText('Newer built-in version available')).toBeInTheDocument();
  expect(screen.getByText('Built-in, edited by admin')).toBeInTheDocument();
  expect(screen.getByText('Added by admin')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'View new version' }));
  expect(screen.getByText("Click 'Register Repeat Case'.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Use built-in version' }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/admin/feature-guides/g1/use-built-in', { method: 'POST' }));
});

test('deleting a built-in guide explains it will be switched off', async () => {
  render(<AiFeatureGuidesPage />);
  await screen.findByText('Repeat Cases (our version)');
  fireEvent.click(screen.getAllByRole('button', { name: /Delete/ })[0]);
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/built-in guide, so it will be switched off/));
});
