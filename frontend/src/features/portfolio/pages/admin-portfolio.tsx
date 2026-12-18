import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  createPortfolioItem,
  deletePortfolioItem,
  fetchAdminPortfolio,
  resolveImageUrl,
  updatePortfolioItem,
  uploadPortfolioImage,
  type PortfolioCategory,
  type PortfolioItem,
  type PortfolioSection,
} from "../api/portfolio.api";
import { Icon } from "@/components/ui/icon";
import { useApp } from "@/components/app-provider";

const SECTION_LABELS: Record<PortfolioSection, string> = {
  PRODUCT: "Produk Kami",
  GALLERY: "Hasil Produksi",
};

const CATEGORY_LABELS: Record<PortfolioCategory, string> = {
  KEMEJA: "Kemeja",
  JAKET: "Jaket",
  KAOS: "Kaos",
  ATRIBUT: "Atribut",
};

export default function AdminPortfolioPage() {
  const { notify } = useApp();

  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sectionFilter, setSectionFilter] = useState<"ALL" | "GALLERY">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<PortfolioCategory>("KEMEJA");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function loadItems() {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAdminPortfolio();
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data portofolio");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItems();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const galleryItems = useMemo(
    () => items.filter((i) => i.section === "GALLERY"),
    [items],
  );

  const stats = useMemo(() => {
    const total = galleryItems.length;
    const activeCount = galleryItems.filter((i) => i.isActive).length;
    return { total, activeCount };
  }, [galleryItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return galleryItems
      .filter((item) => {
        const matchSection = sectionFilter === "ALL" || item.section === sectionFilter;
        const matchQuery =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          CATEGORY_LABELS[item.category].toLowerCase().includes(q);
        return matchSection && matchQuery;
      })
      .sort((a, b) => {
        const aTime = "createdAt" in a && a.createdAt ? Date.parse(String(a.createdAt)) : 0;
        const bTime = "createdAt" in b && b.createdAt ? Date.parse(String(b.createdAt)) : 0;
        return bTime - aTime;
      });
  }, [galleryItems, sectionFilter, searchQuery]);

  function resetForm() {
    setEditingId(null);
    setCategory("KEMEJA");
    setName("");
    setDescription("");
    setIsActive(true);
    setImageUrl(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  function handleEdit(item: PortfolioItem) {
    setEditingId(item.id);
    setCategory(item.category);
    setName(item.name);
    setDescription(item.description);
    setIsActive(item.isActive);
    setImageUrl(item.imageUrl);
    setSelectedFile(null);
    setPreviewUrl(resolveImageUrl(item.imageUrl));
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      setError("Judul dan deskripsi wajib diisi.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      let finalImageUrl = imageUrl;
      if (selectedFile) {
        finalImageUrl = await uploadPortfolioImage(selectedFile);
      }

      const existingItem = editingId ? items.find((i) => i.id === editingId) : undefined;
      const payload = {
        section: "GALLERY" as PortfolioSection,
        category,
        name: name.trim(),
        description: description.trim(),
        imageUrl: finalImageUrl,
        sortOrder: existingItem?.sortOrder ?? 0,
        isActive,
      };

      if (editingId) {
        await updatePortfolioItem(editingId, payload);
        notify("Item hasil produksi berhasil diperbarui.");
      } else {
        await createPortfolioItem(payload);
        notify("Item hasil produksi berhasil ditambahkan.");
      }

      resetForm();
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data portofolio");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: PortfolioItem) {
    try {
      await updatePortfolioItem(item.id, { isActive: !item.isActive });
      notify(!item.isActive ? "Item ditampilkan di landing page." : "Item disembunyikan.");
      await loadItems();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengubah status item.", "error");
    }
  }

  async function handleDelete(item: PortfolioItem) {
    if (!window.confirm(`Hapus "${item.name}" dari portofolio?`)) return;
    try {
      await deletePortfolioItem(item.id);
      if (editingId === item.id) resetForm();
      notify("Item portofolio berhasil dihapus.");
      await loadItems();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus item.", "error");
    }
  }

  return (
    <div className="pf-admin">
      <div className="page-title">
        <div>
          <h1>Portofolio Landing Page</h1>
          <p>Kelola galeri Hasil Produksi yang tampil di halaman utama.</p>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="secondary-btn"
        >
          <Icon name="external" size={16} />
          <span>Lihat Landing Page</span>
        </a>
      </div>

      <div className="pf-stats">
        <div className="card pf-stat-card">
          <div className="pf-stat-label">Total Hasil Produksi</div>
          <div className="pf-stat-value">{stats.total}</div>
        </div>
        <div className="card pf-stat-card">
          <div className="pf-stat-label">Aktif di Publik</div>
          <div className="pf-stat-value accent">{stats.activeCount}</div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card pf-panel">
        <div className="pf-panel-head">
          <h2 className="pf-panel-title">
            {editingId ? "Edit Hasil Produksi" : "Tambah Hasil Produksi"}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="pf-link-btn">
              Batal Edit
            </button>
          )}
        </div>

        {error && (
          <div className="error-banner">
            <div className="error-banner-icon">!</div>
            <div className="error-banner-body">
              <b>Validasi Gagal</b>
              <p>{error}</p>
            </div>
          </div>
        )}

        <label className="field">
          <span>Kategori</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PortfolioCategory)}
          >
            <option value="KEMEJA">Kemeja</option>
            <option value="JAKET">Jaket</option>
            <option value="KAOS">Kaos</option>
            <option value="ATRIBUT">Atribut</option>
          </select>
        </label>

        <label className="field" style={{ marginTop: 14 }}>
          <span>Judul Hasil Produksi</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Kemeja PDH Organisasi"
          />
        </label>

        <label className="field" style={{ marginTop: 14 }}>
          <span>Deskripsi</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Bahan, detail bordir, atau catatan produksi singkat..."
          />
        </label>

        <div className="pf-row-2" style={{ marginTop: 14, alignItems: "end" }}>
          <label className="field">
            <span>Foto (JPG, PNG, WebP)</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
            />
          </label>

          <label className="pf-check">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Tampilkan di landing page</span>
          </label>
        </div>

        {previewUrl && (
          <div className="pf-preview" style={{ marginTop: 14 }}>
            <img src={previewUrl} alt="Preview" />
            <div>
              <b style={{ fontSize: 12, color: "#0f2942" }}>Preview Gambar</b>
              <p style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                {selectedFile ? selectedFile.name : "Gambar tersimpan saat ini"}
              </p>
            </div>
          </div>
        )}

        <div className="pf-actions">
          {editingId && (
            <button type="button" onClick={resetForm} className="secondary-btn">
              Batal
            </button>
          )}
          <button type="submit" disabled={saving} className="primary-btn">
            <Icon name={editingId ? "check" : "plus"} size={16} />
            <span>{saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Tambah Item"}</span>
          </button>
        </div>
      </form>

      <div className="card pf-panel">
        <div className="pf-toolbar">
          <div className="pf-tabs">
            {(
              [
                ["ALL", "Semua"],
                ["GALLERY", "Hasil Produksi"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSectionFilter(key)}
                className={`pf-tab ${sectionFilter === key ? "active" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="search-box" style={{ width: 260 }}>
            <Icon name="search" size={16} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, kategori, deskripsi..."
            />
          </div>
        </div>

        {loading ? (
          <div className="pf-empty">Memuat data portofolio...</div>
        ) : filteredItems.length === 0 ? (
          <div className="pf-empty">
            Belum ada item yang cocok. Tambahkan item baru lewat form di atas.
          </div>
        ) : (
          <div className="pf-cards">
            {filteredItems.map((item) => {
              const imgSrc = resolveImageUrl(item.imageUrl);
              return (
                <article key={item.id} className="card pf-card">
                  <div className="pf-thumb">
                    {imgSrc ? (
                      <img src={imgSrc} alt={item.name} />
                    ) : (
                      <div
                        style={{
                          height: "100%",
                          display: "grid",
                          placeItems: "center",
                          color: "#94a3b8",
                        }}
                      >
                        <Icon name="image" size={28} />
                      </div>
                    )}
                    <span className={`pf-badge ${item.isActive ? "active" : "inactive"}`}>
                      {item.isActive ? "Aktif" : "Tersembunyi"}
                    </span>
                  </div>

                  <div className="pf-card-body">
                    <div className="pf-meta">
                      <span>{SECTION_LABELS[item.section]}</span>
                      <span className="pf-chip">{CATEGORY_LABELS[item.category]}</span>
                    </div>

                    <h3 className="pf-card-title">{item.name}</h3>
                    <p className="pf-card-desc">{item.description}</p>

                    <div className="pf-card-footer">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(item)}
                        className="pf-link-btn"
                      >
                        {item.isActive ? "Sembunyikan" : "Aktifkan"}
                      </button>
                      <div style={{ display: "flex", gap: 12 }}>
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="pf-link-btn primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          className="pf-link-btn danger"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}