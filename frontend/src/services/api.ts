import axios from 'axios';

/**
 * Pre-configured Axios instance.
 * During development, Vite proxies /api → http://localhost:4000
 * so we don't need to hardcode the backend URL here.
 */
const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

// Attach the JWT token from localStorage to every request if available
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('psms_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Global response error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid — clear storage (login redirect handled per page)
      localStorage.removeItem('psms_token');
    }
    return Promise.reject(error);
  }
);

export default api;
