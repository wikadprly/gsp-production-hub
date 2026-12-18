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

const API_BASE = "http://localhost:4000/api/v1/portfolio";
export const FILE_ORIGIN = "http://localhost:4000";

export function resolveImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${FILE_ORIGIN}${url}`;
}

export async function fetchPublicPortfolio(section?: PortfolioSection): Promise<PortfolioItem[]> {
  const query = section ? `?section=${section}` : "";
  const res = await fetch(`${API_BASE}${query}`);
  if (!res.ok) throw new Error("Gagal memuat data portofolio");
  const data = await res.json();
  return data.items;
}

export async function fetchAdminPortfolio(): Promise<PortfolioItem[]> {
  const res = await fetch(`${API_BASE}/admin`);
  if (!res.ok) throw new Error("Gagal memuat daftar portofolio admin");
  const data = await res.json();
  return data.items;
}

export async function uploadPortfolioImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message || "Gagal mengunggah gambar");
  }

  const data = await res.json();
  return data.url as string;
}

export async function createPortfolioItem(payload: PortfolioPayload): Promise<PortfolioItem> {
  const res = await fetch(`${API_BASE}/admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Gagal menyimpan item portofolio");
  const data = await res.json();
  return data.item;
}

export async function updatePortfolioItem(
  id: string,
  payload: Partial<PortfolioPayload>
): Promise<PortfolioItem> {
  const res = await fetch(`${API_BASE}/admin/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Gagal memperbarui item portofolio");
  const data = await res.json();
  return data.item;
}

export async function deletePortfolioItem(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Gagal menghapus item portofolio");
}