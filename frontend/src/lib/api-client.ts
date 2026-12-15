import axios from "axios";

const baseURL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

export function extractApiError(error: unknown, fallbackMessage: string): string {
  if (axios.isAxiosError(error)) {
    const serverMessage =
      typeof error.response?.data?.error === "string" ? error.response.data.error : null;
    if (serverMessage) return serverMessage;

    if (error.code === "ECONNABORTED") {
      return "Permintaan melebihi batas waktu. Periksa koneksi internet Anda dan coba lagi.";
    }
    if (!error.response) {
      return "Tidak dapat terhubung ke layanan. Periksa koneksi internet Anda dan coba lagi.";
    }
    if (error.response.status === 401) {
      return "Sesi Anda telah berakhir. Silakan login kembali.";
    }
    if (error.response.status === 503) {
      return "Layanan sedang tidak tersedia sementara. Silakan coba beberapa saat lagi.";
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallbackMessage;
}
