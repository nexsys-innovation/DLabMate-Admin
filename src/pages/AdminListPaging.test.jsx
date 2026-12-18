import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import VerificationQueuePage from './VerificationQueuePage';
import DirectoryPage from './DirectoryPage';
import BillingOrdersQueuePage from './BillingOrdersQueuePage';
import { apiRequest } from '../api';

// Like the other admin tests: the router is mocked (this Jest setup cannot load react-router v7).
jest.mock('react-router-dom', () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }), { virtual: true });
jest.mock('../api', () => ({
  apiRequest: jest.fn(),
  API_BASE_URL: 'http://api.test',
}));

const pageOf = (url) => new URL(url, 'http://x').searchParams.get('page');

describe('admin lists page through all results', () => {
  beforeEach(() => { jest.clearAllMocks(); });

  test('verification requests: Next loads page 2, changing the type goes back to page 1', async () => {
    apiRequest.mockImplementation(async (url) => {
      const page = Number(pageOf(url));
      return { success: true, queue: [{ id: `s${page}`, ownerName: `Lab on page ${page}`, ownerType: 'Lab', submittedAt: '2026-12-01' }], pagination: { page, totalPages: 2, totalItems: 21 } };
    });
    render(<VerificationQueuePage />);
    expect(await screen.findByText('Lab on page 1')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 · 21 waiting')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Lab on page 2')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Account type'), { target: { value: 'Clinic' } });
    await waitFor(() => expect(pageOf(apiRequest.mock.calls.at(-1)[0])).toBe('1'));
    expect(apiRequest.mock.calls.at(-1)[0]).toContain('ownerType=Clinic');
  });

  test('labs directory: page control appears and requests the next page', async () => {
    apiRequest.mockImplementation(async (url) => {
      const page = Number(pageOf(url));
      return { success: true, labs: [{ _id: `l${page}`, labName: `Lab ${page}` }], pagination: { page, totalPages: 3, totalItems: 120 } };
    });
    render(<DirectoryPage type="lab" />);
    expect(await screen.findByText('Lab 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Lab 2')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 3 · 120 labs')).toBeInTheDocument();
  });

  test('a single page shows no page control', async () => {
    apiRequest.mockResolvedValue({ success: true, clinics: [{ _id: 'c1', clinicName: 'Only clinic' }], pagination: { page: 1, totalPages: 1, totalItems: 1 } });
    render(<DirectoryPage type="clinic" />);
    expect(await screen.findByText('Only clinic')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
  });

  test('billing orders: Next asks the server for page 2', async () => {
    global.fetch = jest.fn(async (url) => {
      const page = Number(pageOf(url));
      return { json: async () => ({ success: true, orders: [{ _id: `o${page}`, orderNumber: `ORD-${page}`, status: 'paid', labId: { labName: 'Lab' } }], pagination: { page, totalPages: 2, totalItems: 25 } }) };
    });
    render(<BillingOrdersQueuePage />);
    expect(await screen.findByText('Page 1 of 2 · 25 orders')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Page 2 of 2 · 25 orders')).toBeInTheDocument();
    expect(global.fetch.mock.calls.at(-1)[0]).toContain('page=2');
  });
});
