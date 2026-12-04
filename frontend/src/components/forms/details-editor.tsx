import { useState } from "react";
import type { DetailRow } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function DetailsEditor({
  rows,
  onChange,
  total,
  showSummary = true,
  onAiPaste,
}: {
  rows: DetailRow[];
  onChange: (rows: DetailRow[]) => void;
  total: number;
  showSummary?: boolean;
  onAiPaste?: () => void;
}) {
  const [deleteRow, setDeleteRow] = useState<DetailRow | null>(null);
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
      },
    ]);
  const sizes = rows.reduce<Record<string, number>>((acc, row) => {
    if (row.size) acc[row.size] = (acc[row.size] || 0) + 1;
    return acc;
  }, {});
  return (
    <div className="details-editor">
      {showSummary && (
        <>
          <div className="detail-tools">
            <div>
              <b>
                {rows.length} dari {total || 0} item terisi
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
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id} className={row.uncertain ? "uncertain-row" : ""}>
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
    </div>
  );
}
