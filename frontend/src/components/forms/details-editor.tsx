import { useEffect, useMemo, useRef, useState } from "react";
import type { DetailRow } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

type SortOption = "default" | "name" | "size" | "status";
type StatusFilter = "Semua Status" | "Sudah Selesai" | "Belum Selesai";

export function DetailsEditor({
  rows,
  onChange,
  total,
  showSummary = true,
  onAiPaste,
  showCompletion = false,
}: {
  rows: DetailRow[];
  onChange: (rows: DetailRow[]) => void;
  total: number;
  showSummary?: boolean;
  onAiPaste?: () => void;
  showCompletion?: boolean;
}) {
  const [deleteRow, setDeleteRow] = useState<DetailRow | null>(null);
  const [query, setQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState("Semua Ukuran");
  const [sleeveFilter, setSleeveFilter] = useState("Semua Lengan");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Semua Status");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const lastClickedRef = useRef<number | null>(null);

  const update = (id: string, key: keyof DetailRow, value: string) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, [key]: value, uncertain: false } : row)));
  const add = () =>
    onChange([
      ...rows,
      {
        id: `detail-${Date.now()}`,
        name: "",
        size: "M",
        sleeve: "Pendek",
        nameTag: "",
        logo: "Tanpa logo",
        extra: "",
        notes: "",
        completed: false,
      },
    ]);

  const sizes = rows.reduce<Record<string, number>>((acc, row) => {
    if (row.size) acc[row.size] = (acc[row.size] || 0) + 1;
    return acc;
  }, {});

  const availableSizes = useMemo(() => {
    const found = new Set(rows.map((row) => row.size).filter(Boolean));
    return SIZE_ORDER.filter((size) => found.has(size)).concat(
      [...found].filter((size) => !SIZE_ORDER.includes(size)),
    );
  }, [rows]);

  const completedCount = rows.filter((row) => row.completed).length;

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => {
        if (keyword) {
          const haystack = `${row.name} ${row.nameTag} ${row.notes}`.toLowerCase();
          if (!haystack.includes(keyword)) return false;
        }
        if (sizeFilter !== "Semua Ukuran" && row.size !== sizeFilter) return false;
        if (sleeveFilter !== "Semua Lengan" && row.sleeve !== sleeveFilter) return false;
        if (statusFilter === "Sudah Selesai" && !row.completed) return false;
        if (statusFilter === "Belum Selesai" && row.completed) return false;
        return true;
      });

    if (sortBy === "name") {
      filtered.sort((a, b) => a.row.name.localeCompare(b.row.name, "id", { sensitivity: "base" }));
    } else if (sortBy === "size") {
      filtered.sort((a, b) => {
        const ai = SIZE_ORDER.indexOf(a.row.size);
        const bi = SIZE_ORDER.indexOf(b.row.size);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.index - b.index;
      });
    } else if (sortBy === "status") {
      filtered.sort((a, b) => Number(Boolean(a.row.completed)) - Number(Boolean(b.row.completed)));
    }
    return filtered;
  }, [rows, query, sizeFilter, sleeveFilter, statusFilter, sortBy]);

  useEffect(() => {
    lastClickedRef.current = null;
  }, [query, sizeFilter, sleeveFilter, statusFilter, sortBy]);

  const setCompletion = (predicate: (row: DetailRow) => boolean, completed: boolean) =>
    onChange(rows.map((row) => (predicate(row) ? { ...row, completed } : row)));

  const toggleCompletion = (position: number, shiftKey: boolean) => {
    const target = visible[position];
    if (!target) return;
    const nextCompleted = !target.row.completed;
    if (shiftKey && lastClickedRef.current !== null && lastClickedRef.current !== position) {
      const start = Math.min(lastClickedRef.current, position);
      const end = Math.max(lastClickedRef.current, position);
      const ids = new Set(visible.slice(start, end + 1).map((item) => item.row.id));
      onChange(
        rows.map((row) => (ids.has(row.id) ? { ...row, completed: nextCompleted } : row)),
      );
    } else {
      onChange(
        rows.map((row) => (row.id === target.row.id ? { ...row, completed: nextCompleted } : row)),
      );
    }
    lastClickedRef.current = position;
  };

  const allVisibleCompleted = visible.length > 0 && visible.every((item) => item.row.completed);
  const columnCount = showCompletion ? 10 : 9;

  return (
    <div className="details-editor">
      {showSummary && (
        <>
          <div className="detail-tools">
            <div>
              <b>
                {rows.length} dari {total || 0} item terisi
                {showCompletion && ` · ${completedCount} selesai`}
              </b>
              <span>Rincian nama, ukuran, dan kebutuhan produksi.</span>
            </div>
            <div>
              {onAiPaste && (
                <button type="button" className="secondary-btn" onClick={onAiPaste}>
                  <Icon name="spark" />
                  Tempel Daftar Nama
                </button>
              )}
              <button type="button" className="secondary-btn" onClick={add}>
                <Icon name="plus" />
                Tambah Baris
              </button>
            </div>
          </div>
          {rows.length !== total && (
            <div className="detail-count-warning">
              <Icon name="bell" />
              <span>
                <b>Jumlah rincian belum sesuai jumlah pesanan</b>
                Saat ini {rows.length} rincian dari total {total || 0} pcs.
              </span>
            </div>
          )}
          {!!rows.length && (
            <div className="size-summary">
              <span>Rekap ukuran</span>
              {Object.entries(sizes).map(([size, count]) => (
                <b key={size}>
                  {size}: {count}
                </b>
              ))}
            </div>
          )}
        </>
      )}

      <div className="detail-filters">
        <input
          type="search"
          className="detail-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama / name tag..."
          aria-label="Cari rincian"
        />
        <select
          value={sizeFilter}
          onChange={(e) => setSizeFilter(e.target.value)}
          aria-label="Filter ukuran"
        >
          <option>Semua Ukuran</option>
          {availableSizes.map((size) => (
            <option key={size}>{size}</option>
          ))}
        </select>
        <select
          value={sleeveFilter}
          onChange={(e) => setSleeveFilter(e.target.value)}
          aria-label="Filter lengan"
        >
          <option>Semua Lengan</option>
          <option>Pendek</option>
          <option>Panjang</option>
        </select>
        {showCompletion && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter status pengerjaan"
          >
            <option>Semua Status</option>
            <option>Belum Selesai</option>
            <option>Sudah Selesai</option>
          </select>
        )}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          aria-label="Urutkan rincian"
        >
          <option value="default">Urutan Asli</option>
          <option value="name">Nama A-Z</option>
          <option value="size">Ukuran</option>
          {showCompletion && <option value="status">Status Selesai</option>}
        </select>
        {showCompletion && (
          <div className="detail-filter-actions">
            <span className="completion-badge">
              {completedCount}/{rows.length} selesai
            </span>
            <button
              type="button"
              className="secondary-btn"
              disabled={!visible.length || allVisibleCompleted}
              onClick={() => setCompletion((row) => visible.some((v) => v.row.id === row.id), true)}
            >
              Tandai terlihat
            </button>
            <button
              type="button"
              className="secondary-btn"
              disabled={!visible.some((v) => v.row.completed)}
              onClick={() => setCompletion((row) => visible.some((v) => v.row.id === row.id), false)}
            >
              Batal terlihat
            </button>
          </div>
        )}
      </div>

      <div className="table-wrap detail-table-wrap">
        <table className="detail-items-table">
          <thead>
            <tr>
              <th>No</th>
              <th>Nama</th>
              <th>Ukuran</th>
              <th>Lengan</th>
              <th>Nama di Baju / Name Tag</th>
              <th>Logo / Bordir</th>
              <th>Tambahan</th>
              <th>Catatan</th>
              {showCompletion && (
                <th className="done-cell">
                  <label className="done-header">
                    <input
                      type="checkbox"
                      checked={allVisibleCompleted}
                      onChange={() => {
                        const ids = new Set(visible.map((item) => item.row.id));
                        setCompletion((row) => ids.has(row.id), !allVisibleCompleted);
                      }}
                      aria-label="Tandai semua yang terlihat selesai"
                    />
                    Selesai
                  </label>
                </th>
              )}
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ row, index }, position) => (
              <tr
                key={row.id}
                className={`${row.uncertain ? "uncertain-row" : ""} ${
                  row.completed ? "completed-row" : ""
                }`}
              >
                <td>{index + 1}</td>
                <td>
                  <input
                    aria-label={`Nama baris ${index + 1}`}
                    value={row.name}
                    onChange={(e) => update(row.id, "name", e.target.value)}
                    placeholder="Nama lengkap"
                  />
                  {row.uncertain && <span className="inline-check">Perlu dicek</span>}
                </td>
                <td>
                  <select value={row.size} onChange={(e) => update(row.id, "size", e.target.value)}>
                    {["XS", "S", "M", "L", "XL", "XXL", "XXXL"].map((size) => (
                      <option key={size}>{size}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    value={row.sleeve}
                    onChange={(e) => update(row.id, "sleeve", e.target.value)}
                  >
                    <option>Pendek</option>
                    <option>Panjang</option>
                  </select>
                </td>
                <td>
                  <input
                    value={row.nameTag}
                    onChange={(e) => update(row.id, "nameTag", e.target.value)}
                    placeholder="Opsional"
                  />
                </td>
                <td>
                  <select value={row.logo} onChange={(e) => update(row.id, "logo", e.target.value)}>
                    {["Dada kiri", "Dada kanan", "Lengan", "Punggung", "Tanpa logo"].map((logo) => (
                      <option key={logo}>{logo}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    value={row.extra}
                    onChange={(e) => update(row.id, "extra", e.target.value)}
                    placeholder="Pin, lanyard..."
                  />
                </td>
                <td>
                  <input
                    value={row.notes}
                    onChange={(e) => update(row.id, "notes", e.target.value)}
                    placeholder="Catatan"
                  />
                </td>
                {showCompletion && (
                  <td className="done-cell">
                    <label className="done-toggle">
                      <input
                        type="checkbox"
                        checked={Boolean(row.completed)}
                        onChange={(e) =>
                          toggleCompletion(position, (e.nativeEvent as MouseEvent).shiftKey)
                        }
                        aria-label={`Tandai ${row.name || `baris ${index + 1}`} selesai`}
                        title="Klik untuk toggle, Shift+klik untuk rentang"
                      />
                    </label>
                  </td>
                )}
                <td>
                  <button
                    type="button"
                    className="inline-delete"
                    onClick={() => setDeleteRow(row)}
                    aria-label={`Hapus rincian ${row.name}`}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 0 && visible.length === 0 && (
          <div className="details-empty">
            <p>Tidak ada rincian yang cocok dengan pencarian / filter.</p>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setQuery("");
                setSizeFilter("Semua Ukuran");
                setSleeveFilter("Semua Lengan");
                setStatusFilter("Semua Status");
                setSortBy("default");
              }}
            >
              Reset Filter
            </button>
          </div>
        )}
        {!rows.length && (
          <div className="details-empty">
            <p>Rincian per orang belum diisi. Anda dapat melengkapinya nanti.</p>
            <button type="button" className="secondary-btn" onClick={add}>
              <Icon name="plus" />
              Tambah Baris Pertama
            </button>
          </div>
        )}
      </div>
      {deleteRow && (
        <div className="modal-backdrop">
          <div className="modal confirm-modal" role="alertdialog" aria-modal="true">
            <span className="confirm-icon">
              <Icon name="trash" />
            </span>
            <h2>Hapus baris rincian?</h2>
            <p>Rincian {deleteRow.name || "tanpa nama"} akan dihapus dari pesanan.</p>
            <div>
              <button type="button" className="secondary-btn" onClick={() => setDeleteRow(null)}>
                Batal
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  onChange(rows.filter((r) => r.id !== deleteRow.id));
                  setDeleteRow(null);
                }}
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
      {showCompletion && (
        <p className="detail-hint">
          Tip: klik kotak "Selesai" untuk satu item, atau <b>Shift + klik</b> untuk menandai banyak
          sekaligus. Klik <b>Simpan Rincian</b> untuk menyimpan progres.
        </p>
      )}
    </div>
  );
}
