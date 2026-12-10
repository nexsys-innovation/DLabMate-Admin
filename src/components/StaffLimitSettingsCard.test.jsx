import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StaffLimitSettingsCard from './StaffLimitSettingsCard';

const respond = (body, ok = true, status = 200) => Promise.resolve({ ok, status, json: async () => body });

describe('Staff limits outside paid plans (admin)', () => {
  beforeEach(() => localStorage.setItem('adminToken', 'admin'));
  afterEach(() => localStorage.clear());

  test('loads and saves the trial and top-up-only limits', async () => {
    global.fetch = jest.fn((url, options = {}) => (options.method === 'PUT'
      ? respond({ success: true, settings: JSON.parse(options.body) })
      : respond({ success: true, settings: { trialAllowedStaff: 2, topupOnlyAllowedStaff: 1 } })));
    render(<StaffLimitSettingsCard />);
    const trial = await screen.findByLabelText('Free trial');
    expect(trial).toHaveValue(2);
    await userEvent.clear(trial);
    await userEvent.type(trial, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Save Staff Limits' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved.'));
    const [, options] = global.fetch.mock.calls.find(([, o]) => o?.method === 'PUT');
    expect(JSON.parse(options.body)).toEqual({ trialAllowedStaff: 3, topupOnlyAllowedStaff: 1 });
  });

  test('shows the server refusal for admins who are not superadmins', async () => {
    global.fetch = jest.fn((url, options = {}) => (options.method === 'PUT'
      ? respond({ success: false, code: 'SUPERADMIN_REQUIRED', message: 'Only a superadmin can do this. Ask a superadmin on your team.' }, false, 403)
      : respond({ success: true, settings: { trialAllowedStaff: 2, topupOnlyAllowedStaff: 1 } })));
    render(<StaffLimitSettingsCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save Staff Limits' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only a superadmin can do this.');
  });
});
