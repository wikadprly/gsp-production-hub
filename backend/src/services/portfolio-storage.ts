import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env";

type PortfolioFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
};

function getStorageClient() {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error("SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi untuk upload gambar.");
  }
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function safeExtension(file: PortfolioFile): string {
  const fromName = file.originalname.includes(".")
    ? `.${file.originalname.split(".").pop()!.toLowerCase()}`
    : "";
  if ([".jpg", ".jpeg", ".png", ".webp"].includes(fromName)) return fromName;
  if (file.mimetype === "image/png") return ".png";
  if (file.mimetype === "image/webp") return ".webp";
  return ".jpg";
}

function storagePathFromUrl(url: string): string | null {
  if (url.startsWith("portfolio/")) return url;
  const marker = `/storage/v1/object/public/${env.supabaseStorageBucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const objectPath = decodeURIComponent(url.slice(index + marker.length).split("?")[0]);
  return objectPath.startsWith("portfolio/") ? objectPath : null;
}

export async function uploadPortfolioImage(file: PortfolioFile): Promise<string> {
  const client = getStorageClient();
  const objectPath = `portfolio/${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExtension(file)}`;
  const { error } = await client.storage
    .from(env.supabaseStorageBucket)
    .upload(objectPath, file.buffer, {
      contentType: file.mimetype,
      cacheControl: "3600",
      upsert: false,
    });
  if (error) throw new Error("Gagal mengunggah gambar ke Supabase Storage.");
  const { data } = client.storage.from(env.supabaseStorageBucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function deleteSupabasePortfolioImage(imageUrl?: string | null): Promise<void> {
  if (!imageUrl) return;
  const objectPath = storagePathFromUrl(imageUrl);
  if (!objectPath) return;
  const client = getStorageClient();
  const { error } = await client.storage.from(env.supabaseStorageBucket).remove([objectPath]);
  if (error) throw new Error("Gagal menghapus gambar dari Supabase Storage.");
}
