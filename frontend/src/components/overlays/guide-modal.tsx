import { Icon } from "@/components/ui/icon";

export function GuideModal({ onClose }: { onClose: () => void }) {
  const steps = [
    [
      "plus",
      "Tambah pesanan",
      "Pilih menu Tambah Pesanan, lalu isi form manual atau tempel teks pesanan.",
    ],
    [
      "spark",
      "Tinjau hasil AI",
      "Periksa semua hasil, terutama bagian kuning bertanda “Perlu dicek”.",
    ],
    [
      "queue",
      "Baca antrean prioritas",
      "Dahulukan pesanan dengan badge risiko Tinggi dan tenggat terdekat.",
    ],
    [
      "check",
      "Ubah status",
      "Perbarui status langsung dari tabel setiap kali produksi berpindah tahap.",
    ],
  ];
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal guide-modal"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="guide-title">Panduan Penggunaan</h2>
            <p>Empat langkah mudah mengelola pesanan.</p>
          </div>
          <button onClick={onClose} aria-label="Tutup panduan">
            ×
          </button>
        </div>
        <div className="guide-list">
          {steps.map(([icon, title, body], i) => (
            <div key={title}>
              <span>{i + 1}</span>
              <i>
                <Icon name={icon} />
              </i>
              <p>
                <b>{title}</b>
                <small>{body}</small>
              </p>
            </div>
          ))}
        </div>
        <button className="primary-btn full-btn" onClick={onClose}>
          Saya Mengerti
        </button>
      </div>
    </div>
  );
}
