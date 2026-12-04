//à ne pas commité il faut le garder pour que l'application marche dans leserveur !!!!!!!!!!!!!!!!!!!!!
import { getSessionToken } from './session';

const API_URL =
  typeof window !== 'undefined'
    ? `${window.location.origin.replace(/\/$/, '')}/api`
    : process.env.REACT_APP_API_URL || 'http://localhost:4000/api';
const ASSET_URL = API_URL.replace(/\/api$/, '');

const clearSessionAndRedirect = () => {
  try {
    localStorage.removeItem('gm_token');
    localStorage.removeItem('gm_user');
  } catch (error) {
    // ignore storage errors
  }

  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.replace('/login');
  }
};

const buildHeaders = (token, isFormData) => {
  const headers = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${getSessionToken(token)}`;
  }
  return headers;
};

const request = async (path, { method = 'GET', body, token, isFormData = false } = {}) => {
  const options = { method, headers: buildHeaders(token, isFormData) };
  if (body) {
    options.body = isFormData ? body : JSON.stringify(body);
  }

  const response = await fetch(`${API_URL}${path}`, options);
  if (!response.ok) {
    const errorText = await response.text();
    let message = 'Erreur serveur';

    try {
      const parsed = JSON.parse(errorText);
      message = parsed.message || message;
    } catch (error) {
      if (errorText) {
        message = errorText;
      }
    }

    if (response.status === 401) {
      clearSessionAndRedirect();
    }

    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  if (response.status === 204) {
    return null;
  }

  const dataText = await response.text();
  return dataText ? JSON.parse(dataText) : null;
};

export { API_URL, ASSET_URL, request };
