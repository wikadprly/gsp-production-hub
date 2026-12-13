import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import type { KnowledgeDocumentItem, VectorSearchStatus } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { ErrorBanner } from "@/components/ui/error-banner";

export function KnowledgeVectorPanel({
  notify,
}: {
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [query, setQuery] = useState("");
  const [vectorStatus, setVectorStatus] = useState<VectorSearchStatus | null>(null);
  const [items, setItems] = useState<KnowledgeDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"PRODUK" | "FAQ" | "SOP" | "RIWAYAT_PESANAN">("FAQ");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  const loadKnowledge = useCallback(async (searchQuery = "") => {
    setLoading(true);
    setError(null);
    try {
      const res = await aiApi.searchKnowledge({ q: searchQuery || undefined, limit: 15 });
      setVectorStatus(res.vectorStatus);
      setItems(res.items);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat basis pengetahuan vector search."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKnowledge("");
  }, [loadKnowledge]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadKnowledge(query.trim());
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || content.trim().length < 10) {
      notify("Judul dan isi konten (minimal 10 karakter) wajib diisi.", "error");
      return;
    }
    setSaving(true);
    try {
      await aiApi.addKnowledge({ title: title.trim(), category, content: content.trim() });
      setTitle("");
      setContent("");
      notify("Dokumen pengetahuan berhasil ditambahkan & diindeks ke vector search.");
      void loadKnowledge(query.trim());
    } catch (err) {
      notify(extractApiError(err, "Gagal menambahkan dokumen pengetahuan."), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await aiApi.removeKnowledge(id);
      notify("Dokumen pengetahuan dihapus.");
      void loadKnowledge(query.trim());
    } catch (err) {
      notify(extractApiError(err, "Gagal menghapus dokumen."), "error");
    }
  };

  return (
    <div className="ai-subpanel-stack">
      <section className="card detail-card">
        <div className="card-heading">
          <div>
            <h2>Basis Pengetahuan &amp; Vector Search</h2>
          </div>
          {vectorStatus && (
            <span
              className={`ai-status-pill ${
                vectorStatus.engine === "pgvector_native" ? "status-saved" : "status-reviewed"
              }`}
            >
              {vectorStatus.engine === "pgvector_native"
                ? `pgvector · ${vectorStatus.documentCount} dok`
                : `Vector Cosine · ${vectorStatus.documentCount} dok`}
            </span>
          )}
        </div>

        <form onSubmit={handleSearch} className="wa-manual-reply-bar" style={{ marginTop: 14 }}>
          <input
            placeholder="Uji pencarian kemiripan (mis. 'apakah bisa kirim bertahap gratis ongkir jawa?')"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="primary-btn">
            <Icon name="search" size={16} />
            Cari Kemiripan
          </button>
          {query && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setQuery("");
                void loadKnowledge("");
              }}
            >
              Reset
            </button>
          )}
        </form>

        {error && (
          <div style={{ marginTop: 12 }}>
            <ErrorBanner title="Gagal memuat basis pengetahuan" message={error} onRetry={() => void loadKnowledge(query)} />
          </div>
        )}

        {loading && !items.length ? (
          <p style={{ color: "#64748b", padding: "14px 0" }}>Memuat dokumen basis pengetahuan...</p>
        ) : items.length ? (
          <div className="knowledge-grid">
            {items.map((doc) => (
              <article key={doc.id} className="knowledge-card">
                <div className="knowledge-card-head">
                  <div>
                    <span className="rag-chip">{doc.category}</span>
                    {typeof doc.similarity === "number" && (
                      <span className="similarity-badge">
                        Kemiripan {Math.round(doc.similarity * 100)}%
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="delete-icon"
                    aria-label={`Hapus ${doc.title}`}
                    onClick={() => void handleDelete(doc.id)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
                <h3>{doc.title}</h3>
                <p>{doc.content}</p>
              </article>
            ))}
          </div>
        ) : (
          <p style={{ color: "#64748b", padding: "14px 0" }}>
            Tidak ada dokumen yang cocok dengan pencarian tersebut.
          </p>
        )}
      </section>

      <section className="card detail-card">
        <div className="card-heading">
          <div>
            <h2>Tambah Pengetahuan</h2>
          </div>
        </div>
        <form onSubmit={handleAdd} style={{ marginTop: 12 }}>
          <div className="form-grid">
            <Field label="Judul Dokumen *">
              <input
                required
                placeholder="Contoh: Kebijakan DP & Pelunasan Organisasi"
                value={title}
                disabled={saving}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label="Kategori">
              <select
                value={category}
                disabled={saving}
                onChange={(e) =>
                  setCategory(e.target.value as "PRODUK" | "FAQ" | "SOP" | "RIWAYAT_PESANAN")
                }
              >
                <option value="PRODUK">Produk &amp; Harga</option>
                <option value="FAQ">FAQ Pelanggan</option>
                <option value="SOP">SOP Produksi &amp; Pengiriman</option>
                <option value="RIWAYAT_PESANAN">Catatan Riwayat Pesanan</option>
              </select>
            </Field>
            <div className="full">
              <Field label="Isi Pengetahuan *">
                <textarea
                  rows={3}
                  required
                  placeholder="Tuliskan informasi katalog, estimasi durasi, atau SOP agar AI Chatbot bisa menjawab akurat..."
                  value={content}
                  disabled={saving}
                  onChange={(e) => setContent(e.target.value)}
                />
              </Field>
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 12 }}>
            <button type="submit" className="primary-btn" disabled={saving}>
              <Icon name="plus" size={16} />
              {saving ? "Mengindeks..." : "Simpan & Indeks Vector"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
