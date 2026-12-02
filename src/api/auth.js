import { request } from './http';

export const login = (credentials) =>
  request('/auth/login', { method: 'POST', body: credentials });

export const refreshSession = (token) =>
  request('/auth/refresh', { method: 'POST', token });
