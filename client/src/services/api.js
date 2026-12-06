import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let inMemoryAccessToken = null;
let refreshPromise = null;
let onUnauthorizedCallback = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

async function executeSingleRefresh() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        const token = res.data?.data?.accessToken || null;
        setAccessToken(token);
        return res.data?.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password');

    if (status === 401 && !original?._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const refreshed = await executeSingleRefresh();
        if (refreshed?.accessToken) {
          original.headers.Authorization = `Bearer ${refreshed.accessToken}`;
          return api(original);
        }
      } catch {
        setAccessToken(null);
        if (onUnauthorizedCallback) onUnauthorizedCallback();
      }
    }

    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'An unexpected error occurred') {
  const errObj = error?.response?.data?.error;
  if (errObj?.details && Array.isArray(errObj.details) && errObj.details.length > 0) {
    return errObj.details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(' | ');
  }
  return errObj?.message || error?.message || fallback;
}

export function createIdempotencyKey(prefix = 'fs') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
