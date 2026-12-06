import { useEffect, useMemo, useRef, useState } from "react";
import {
  APPAREL_SIZE_ORDER,
  createBlankDetailRow,
  getProductDetailConfig,
} from "@/lib/product-config";
import type { DetailRow } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

type SortOption = "default" | "name" | "size" | "status";
type StatusFilter = "Semua Status" | "Sudah Selesai" | "Belum Selesai";

export function DetailsEditor({
  rows,
  onChange,
  total,
  product,
  showSummary = true,
  onAiPaste,
  showCompletion = false,
  onSyncQuantity,
  syncQuantityLabel,
}: {
  rows: DetailRow[];
  onChange: (rows: DetailRow[]) => void;
  total: number;
  product?: string;
  showSummary?: boolean;
  onAiPaste?: () => void;
  showCompletion?: boolean;
  onSyncQuantity?: (nextQty: number) => void;
  syncQuantityLabel?: string;
}) {
  const cfg = useMemo(() => getProductDetailConfig(product), [product]);
  const [deleteRow, setDeleteRow] = useState<DetailRow | null>(null);
  const [query, setQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState(cfg.sizeFilterAll);
  const [sleeveFilter, setSleeveFilter] = useState("Semua Lengan");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Semua Status");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const lastClickedRef = useRef<number | null>(null);

  useEffect(() => {
    setSizeFilter(cfg.sizeFilterAll);
    setSleeveFilter("Semua Lengan");
  }, [cfg.sizeFilterAll, product]);

  const update = (id: string, key: keyof DetailRow, value: string) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, [key]: value, uncertain: false } : row)));

  const add = () => onChange([...rows, createBlankDetailRow(product)]);

  const fillMissingRows = () => {
    const missing = Math.max(0, total - rows.length);
    if (missing <= 0 || missing > 50) return;
    const extraRows = Array.from({ length: missing }, () => createBlankDetailRow(product));
    onChange([...rows, ...extraRows]);
  };

  const sizes = rows.reduce<Record<string, number>>((acc, row) => {
    if (row.size) acc[row.size] = (acc[row.size] || 0) + 1;
    return acc;
  }, {});

  const availableSizes = useMemo(() => {
    const found = new Set(rows.map((row) => row.size).filter(Boolean));
    const ordered = cfg.sizeOptions.filter((size) => found.has(size));
    const extras = [...found].filter((size) => !cfg.sizeOptions.includes(size));
    return [...ordered, ...extras];
  }, [rows, cfg.sizeOptions]);

  const completedCount = rows.filter((row) => row.completed).length;

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => {
        if (keyword) {
          const haystack = `${row.name} ${row.nameTag} ${row.notes} ${row.size}`.toLowerCase();
          if (!haystack.includes(keyword)) return false;
        }
        if (sizeFilter !== cfg.sizeFilterAll && row.size !== sizeFilter) return false;
        if (cfg.hasSleeve && sleeveFilter !== "Semua Lengan" && row.sleeve !== sleeveFilter) {
          return false;
        }
        if (statusFilter === "Sudah Selesai" && !row.completed) return false;
        if (statusFilter === "Belum Selesai" && row.completed) return false;
        return true;
      });

    if (sortBy === "name") {
      filtered.sort((a, b) => a.row.name.localeCompare(b.row.name, "id", { sensitivity: "base" }));
    } else if (sortBy === "size") {
      filtered.sort((a, b) => {
        const order = cfg.hasApparelSize ? APPAREL_SIZE_ORDER : cfg.sizeOptions;
        const ai = order.indexOf(a.row.size);
        const bi = order.indexOf(b.row.size);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.index - b.index;
      });
    } else if (sortBy === "status") {
      filtered.sort((a, b) => Number(Boolean(a.row.completed)) - Number(Boolean(b.row.completed)));
    }
    return filtered;
  }, [rows, query, sizeFilter, sleeveFilter, statusFilter, sortBy, cfg]);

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
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const isOverflow = safeTotal > 0 && rows.length > safeTotal;
  const isPartial = safeTotal > 0 && rows.length > 0 && rows.length < safeTotal;
  const showEmptyGarmentNotice = safeTotal > 0 && rows.length === 0 && cfg.hasApparelSize;

  return (
    <div className="details-editor">
      {showSummary && (
        <>
          <div className="detail-tools">
            <div>
              <b>
                {rows.length} dari {safeTotal} item terisi
                {showCompletion && rows.length > 0 && ` · ${completedCount} selesai`}
              </b>
              <span>{cfg.sectionSubtitle}</span>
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

          {isOverflow && (
            <div className="detail-count-warning is-error" role="alert">
              <Icon name="bell" />
              <span>
                <b>Jumlah rincian melebihi jumlah pesanan ({rows.length} &gt; {safeTotal} pcs)</b>
                Rincian tidak boleh lebih banyak dari total pesanan. Kurangi {rows.length - safeTotal}{" "}
                baris atau samakan jumlah pesanan menjadi {rows.length} pcs.
              </span>
              {onSyncQuantity && (
                <button
                  type="button"
                  className="secondary-btn detail-sync-btn"
                  onClick={() => onSyncQuantity(rows.length)}
                >
                  {syncQuantityLabel || `Samakan jumlah jadi ${rows.length} pcs`}
                </button>
              )}
            </div>
          )}

          {isPartial && (
            <div className="detail-count-warning">
              <Icon name="bell" />
              <span>
                <b>Jumlah rincian belum sesuai jumlah pesanan</b>
                Saat ini baru {rows.length} dari {safeTotal} pcs terisi ({safeTotal - rows.length}{" "}
                pcs belum dirinci).
              </span>
              <div className="detail-warning-actions">
                {safeTotal - rows.length <= 50 && (
                  <button
                    type="button"
                    className="secondary-btn detail-sync-btn"
                    onClick={fillMissingRows}
                  >
                    + Lengkapi {safeTotal - rows.length} baris
                  </button>
                )}
                {onSyncQuantity && (
                  <button
                    type="button"
                    className="secondary-btn detail-sync-btn"
                    onClick={() => onSyncQuantity(rows.length)}
                  >
                    {syncQuantityLabel || `Samakan jadi ${rows.length} pcs`}
                  </button>
                )}
              </div>
            </div>
          )}

          {showEmptyGarmentNotice && (
            <div className="detail-count-warning is-info">
              <Icon name="bell" />
              <span>
                <b>Rincian per orang belum diisi</b>
                Pesanan berjumlah {safeTotal} pcs. Anda dapat mengisi rincian sekarang atau nanti
                di halaman detail pesanan.
              </span>
            </div>
          )}

          {!!rows.length && (
            <div className="size-summary">
              <span>{cfg.summaryLabel}</span>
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
          placeholder={`Cari ${cfg.nameLabel.toLowerCase()} / ${cfg.nameTagLabel.toLowerCase()}...`}
          aria-label="Cari rincian"
        />
        <select
          value={sizeFilter}
          onChange={(e) => setSizeFilter(e.target.value)}
          aria-label={`Filter ${cfg.sizeLabel.toLowerCase()}`}
        >
          <option>{cfg.sizeFilterAll}</option>
          {availableSizes.map((size) => (
            <option key={size}>{size}</option>
          ))}
        </select>
        {cfg.hasSleeve && (
          <select
            value={sleeveFilter}
            onChange={(e) => setSleeveFilter(e.target.value)}
            aria-label="Filter lengan"
          >
            <option>Semua Lengan</option>
            <option>Pendek</option>
            <option>Panjang</option>
          </select>
        )}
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
          <option value="size">{cfg.sizeLabel}</option>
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
              <th>{cfg.nameLabel}</th>
              <th>{cfg.sizeLabel}</th>
              {cfg.hasSleeve && <th>Lengan</th>}
              <th>{cfg.nameTagLabel}</th>
              {cfg.hasLogoPosition && <th>{cfg.logoLabel}</th>}
              <th>{cfg.extraLabel}</th>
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
            {visible.map(({ row, index }, position) => {
              const rowSizeOptions = cfg.sizeOptions.includes(row.size)
                ? cfg.sizeOptions
                : [row.size, ...cfg.sizeOptions].filter(Boolean);
              const rowLogoOptions = cfg.logoOptions.includes(row.logo)
                ? cfg.logoOptions
                : [row.logo, ...cfg.logoOptions].filter(Boolean);

              return (
                <tr
                  key={row.id}
                  className={`${row.uncertain ? "uncertain-row" : ""} ${
                    row.completed ? "completed-row" : ""
                  }`}
                >
                  <td>{index + 1}</td>
                  <td>
                    <input
                      aria-label={`${cfg.nameLabel} baris ${index + 1}`}
                      value={row.name}
                      onChange={(e) => update(row.id, "name", e.target.value)}
                      placeholder={cfg.namePlaceholder}
                    />
                    {row.uncertain && <span className="inline-check">Perlu dicek</span>}
                  </td>
                  <td>
                    <select
                      value={row.size}
                      onChange={(e) => update(row.id, "size", e.target.value)}
                    >
                      {rowSizeOptions.map((size) => (
                        <option key={size}>{size}</option>
                      ))}
                    </select>
                  </td>
                  {cfg.hasSleeve && (
                    <td>
                      <select
                        value={row.sleeve}
                        onChange={(e) => update(row.id, "sleeve", e.target.value)}
                      >
                        <option>Pendek</option>
                        <option>Panjang</option>
                      </select>
                    </td>
                  )}
                  <td>
                    <input
                      value={row.nameTag}
                      onChange={(e) => update(row.id, "nameTag", e.target.value)}
                      placeholder={cfg.nameTagPlaceholder}
                    />
                  </td>
                  {cfg.hasLogoPosition && (
                    <td>
                      <select
                        value={row.logo}
                        onChange={(e) => update(row.id, "logo", e.target.value)}
                      >
                        {rowLogoOptions.map((logo) => (
                          <option key={logo}>{logo}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td>
                    <input
                      value={row.extra}
                      onChange={(e) => update(row.id, "extra", e.target.value)}
                      placeholder={cfg.extraPlaceholder}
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
              );
            })}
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
                setSizeFilter(cfg.sizeFilterAll);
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
            <p>{cfg.emptyText}</p>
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
