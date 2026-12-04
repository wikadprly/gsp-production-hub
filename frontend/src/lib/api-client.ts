import axios from "axios";

const TOKEN_STORAGE_KEY = "gsp_session_token";

const baseURL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

export function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // abaikan bila storage diblokir browser
  }
}

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractApiError(error: unknown, fallbackMessage: string): string {
  if (axios.isAxiosError(error)) {
    const serverMessage =
      typeof error.response?.data?.error === "string" ? error.response.data.error : null;
    if (serverMessage) return serverMessage;

    if (error.code === "ECONNABORTED") {
      return "Permintaan ke server melebihi batas waktu (timeout). Periksa koneksi dan coba lagi.";
    }
    if (!error.response) {
      return "Tidak dapat terhubung ke server API backend. Pastikan server aktif dan koneksi internet stabil.";
    }
    if (error.response.status === 401) {
      return "Sesi Anda telah berakhir. Silakan login kembali.";
    }
    if (error.response.status === 503) {
      return "Layanan backend atau database sedang tidak tersedia. Coba beberapa saat lagi.";
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallbackMessage;
}
