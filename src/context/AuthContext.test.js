import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { refreshSession } from '../api/auth';
import { getSessionToken } from '../api/session';
import { AuthProvider, useAuth } from './AuthContext';

jest.mock('../api/auth', () => ({ login: jest.fn(), refreshSession: jest.fn() }));

const Form = () => {
  const { token, logout } = useAuth();
  const [draft, setDraft] = useState('');
  return <>
    <span data-testid="token">{token}</span>
    <input aria-label="draft" value={draft} onChange={(event) => setDraft(event.target.value)} />
    <button onClick={logout}>Logout</button>
  </>;
};

beforeEach(() => {
  jest.useFakeTimers('modern');
  jest.setSystemTime(new Date('2026-12-02T08:00:00Z'));
  localStorage.clear();
  localStorage.setItem('gm_token', 'original');
  localStorage.setItem('gm_user', JSON.stringify({ id: 42, login: 'test', role: 'GESTIONNAIRE' }));
  refreshSession.mockReset();
  refreshSession.mockResolvedValue({ token: 'renewed' });
});
afterEach(() => { jest.useRealTimers(); localStorage.clear(); });

test('renewal uses the new token without changing the context token or ongoing input', async () => {
  render(<AuthProvider><Form /></AuthProvider>);
  fireEvent.change(screen.getByLabelText('draft'), { target: { value: 'Dossier en cours' } });
  await act(async () => {});
  expect(localStorage.getItem('gm_token')).toBe('renewed');
  expect(getSessionToken('original')).toBe('renewed');
  expect(getSessionToken(null)).toBeNull();
  expect(screen.getByTestId('token')).toHaveTextContent('original');
  expect(screen.getByLabelText('draft')).toHaveValue('Dossier en cours');
});

test('inactivity stops renewal and typing renews again after fifteen minutes', async () => {
  render(<AuthProvider><Form /></AuthProvider>);
  await act(async () => {});
  await act(async () => { jest.advanceTimersByTime(16 * 60 * 1000); });
  expect(refreshSession).toHaveBeenCalledTimes(1);
  await act(async () => { fireEvent.keyDown(screen.getByLabelText('draft'), { key: 'a' }); });
  expect(refreshSession).toHaveBeenCalledTimes(2);
  expect(refreshSession).toHaveBeenLastCalledWith('renewed');
});

test('pending renewal cannot restore a session after logout', async () => {
  let resolveRefresh;
  refreshSession.mockImplementation(() => new Promise((resolve) => { resolveRefresh = resolve; }));
  render(<AuthProvider><Form /></AuthProvider>);
  fireEvent.click(screen.getByText('Logout'));
  await act(async () => { resolveRefresh({ token: 'late-token' }); });
  expect(localStorage.getItem('gm_token')).toBeNull();
});

test('network errors are retried during activity', async () => {
  refreshSession.mockRejectedValueOnce(new Error('Network error'));
  render(<AuthProvider><Form /></AuthProvider>);
  await act(async () => {});
  await act(async () => { jest.advanceTimersByTime(60 * 1000); });
  expect(refreshSession).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('gm_token')).toBe('renewed');
});
