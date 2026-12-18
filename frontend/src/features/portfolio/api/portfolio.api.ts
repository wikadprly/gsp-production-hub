import { apiClient } from "@/lib/api-client";

export type PortfolioSection = "PRODUCT" | "GALLERY";
export type PortfolioCategory = "KEMEJA" | "JAKET" | "KAOS" | "ATRIBUT";

export type PortfolioItem = {
  id: string;
  section: PortfolioSection;
  category: PortfolioCategory;
  name: string;
  description: string;
  tone: string;
  cropPosition: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PortfolioPayload = {
  section: PortfolioSection;
  category: PortfolioCategory;
  name: string;
  description: string;
  tone?: string;
  cropPosition?: string;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/api\/v1\/?$/, "");

export function resolveImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (!API_ORIGIN || API_ORIGIN.startsWith("/")) return url;
  return `${API_ORIGIN}${url}`;
}

export async function fetchPublicPortfolio(section?: PortfolioSection): Promise<PortfolioItem[]> {
  const { data } = await apiClient.get<{ items: PortfolioItem[] }>("/portfolio", {
    params: section ? { section } : undefined,
  });
  return data.items;
}

export async function fetchAdminPortfolio(): Promise<PortfolioItem[]> {
  const { data } = await apiClient.get<{ items: PortfolioItem[] }>("/portfolio/admin");
  return data.items;
}

export async function uploadPortfolioImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await apiClient.post<{ url: string }>("/portfolio/upload", formData, {
    headers: { "Content-Type": undefined },
  });
  return data.url;
}

export async function createPortfolioItem(payload: PortfolioPayload): Promise<PortfolioItem> {
  const { data } = await apiClient.post<{ item: PortfolioItem }>("/portfolio/admin", payload);
  return data.item;
}

export async function updatePortfolioItem(
  id: string,
  payload: Partial<PortfolioPayload>,
): Promise<PortfolioItem> {
  const { data } = await apiClient.patch<{ item: PortfolioItem }>(
    `/portfolio/admin/${encodeURIComponent(id)}`,
    payload,
  );
  return data.item;
}

export async function deletePortfolioItem(id: string): Promise<void> {
  await apiClient.delete(`/portfolio/admin/${encodeURIComponent(id)}`);
}