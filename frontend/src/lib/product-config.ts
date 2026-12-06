import type { DetailRow } from "@/lib/types";

export type ProductDetailCategory = "apparel" | "sleeveless_apparel" | "non_apparel";

export type ProductDetailConfig = {
  category: ProductDetailCategory;
  hasApparelSize: boolean;
  hasSleeve: boolean;
  hasLogoPosition: boolean;
  sectionTitle: string;
  sectionSubtitle: string;
  emptyText: string;
  nameLabel: string;
  namePlaceholder: string;
  sizeLabel: string;
  sizeFilterAll: string;
  summaryLabel: string;
  nameTagLabel: string;
  nameTagPlaceholder: string;
  logoLabel: string;
  logoOptions: string[];
  extraLabel: string;
  extraPlaceholder: string;
  sizeOptions: string[];
  defaultSize: string;
  defaultSleeve: "Pendek" | "Panjang";
  defaultLogo: string;
  pasteExample: string;
  pasteHint: string;
};

export const APPAREL_SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const SLEEVED_LOGO_OPTIONS = ["Dada kiri", "Dada kanan", "Lengan", "Punggung", "Tanpa logo"];
const SLEEVELESS_LOGO_OPTIONS = ["Dada kiri", "Dada kanan", "Punggung", "Tanpa logo"];

export function getProductDetailConfig(productName?: string | null): ProductDetailConfig {
  const normalized = (productName ?? "").trim().toLowerCase();

  if (normalized === "vest" || normalized.includes("rompi")) {
    return {
      category: "sleeveless_apparel",
      hasApparelSize: true,
      hasSleeve: false,
      hasLogoPosition: true,
      sectionTitle: "Rincian per Orang (Vest)",
      sectionSubtitle: "Daftar ukuran, name tag, dan bordir vest (tanpa pilihan lengan).",
      emptyText: "Rincian ukuran vest per orang belum diisi. Anda dapat melengkapinya nanti.",
      nameLabel: "Nama",
      namePlaceholder: "Nama lengkap",
      sizeLabel: "Ukuran",
      sizeFilterAll: "Semua Ukuran",
      summaryLabel: "Rekap ukuran",
      nameTagLabel: "Nama di Vest / Name Tag",
      nameTagPlaceholder: "Opsional",
      logoLabel: "Logo / Bordir",
      logoOptions: SLEEVELESS_LOGO_OPTIONS,
      extraLabel: "Tambahan",
      extraPlaceholder: "Saku, resleting...",
      sizeOptions: APPAREL_SIZE_ORDER,
      defaultSize: "M",
      defaultSleeve: "Pendek",
      defaultLogo: "Dada kiri",
      pasteExample:
        "Contoh:\n1. Lia Prameswari M\n2. Ira Anindita XL, name tag IRA\n3. Dimas Pratama L",
      pasteHint: "Tempel daftar nama & ukuran vest (S/M/L/XL) dari WhatsApp atau Excel.",
    };
  }

  if (normalized === "id card" || normalized.includes("id card")) {
    return {
      category: "non_apparel",
      hasApparelSize: false,
      hasSleeve: false,
      hasLogoPosition: false,
      sectionTitle: "Rincian Personalisasi ID Card",
      sectionSubtitle:
        "Produk non-baju (tidak menggunakan ukuran S/M/L). Isi daftar nama/jabatan bila dicetak personal per kartu.",
      emptyText:
        "Rincian personalisasi per kartu belum diisi. Opsional jika seluruh ID Card memakai desain seragam.",
      nameLabel: "Nama di Kartu",
      namePlaceholder: "Nama pemegang kartu",
      sizeLabel: "Jenis / Ukuran",
      sizeFilterAll: "Semua Jenis",
      summaryLabel: "Rekap jenis",
      nameTagLabel: "Jabatan / Divisi",
      nameTagPlaceholder: "Contoh: Ketua Panitia",
      logoLabel: "Logo",
      logoOptions: ["Tanpa logo"],
      extraLabel: "Tambahan",
      extraPlaceholder: "Holder, tali lanyard...",
      sizeOptions: ["Standar (PVC)", "B2", "B3", "B4", "Akrilik"],
      defaultSize: "Standar (PVC)",
      defaultSleeve: "Pendek",
      defaultLogo: "Tanpa logo",
      pasteExample:
        "Contoh:\n1. Lia Prameswari - Ketua Panitia\n2. Ira Anindita - Sekretaris\n3. Dimas Pratama - Divisi Acara",
      pasteHint: "Tempel daftar nama & jabatan/divisi untuk cetak ID Card (tanpa ukuran baju).",
    };
  }

  if (normalized === "lanyard" || normalized.includes("lanyard")) {
    return {
      category: "non_apparel",
      hasApparelSize: false,
      hasSleeve: false,
      hasLogoPosition: false,
      sectionTitle: "Rincian Varian Lanyard",
      sectionSubtitle:
        "Produk non-baju (tidak menggunakan ukuran S/M/L). Opsional untuk mencatat varian lebar atau nama cetak per item.",
      emptyText:
        "Rincian per item belum diisi. Opsional bila seluruh lanyard menggunakan spesifikasi seragam.",
      nameLabel: "Nama / Label",
      namePlaceholder: "Nama penerima / divisi",
      sizeLabel: "Lebar / Varian",
      sizeFilterAll: "Semua Varian",
      summaryLabel: "Rekap varian",
      nameTagLabel: "Teks Cetak",
      nameTagPlaceholder: "Teks khusus (opsional)",
      logoLabel: "Logo",
      logoOptions: ["Tanpa logo"],
      extraLabel: "Aksesoris",
      extraPlaceholder: "Stopper, kait besi...",
      sizeOptions: ["Standar", "2 cm", "2.5 cm", "1.5 cm"],
      defaultSize: "Standar",
      defaultSleeve: "Pendek",
      defaultLogo: "Tanpa logo",
      pasteExample:
        "Contoh:\n1. Lia Prameswari - Divisi Humas\n2. Ira Anindita - Divisi Acara\n3. Dimas Pratama - Logistik",
      pasteHint: "Tempel daftar nama / divisi untuk personalisasi lanyard (tanpa ukuran baju).",
    };
  }

  if (normalized === "plakat" || normalized.includes("plakat")) {
    return {
      category: "non_apparel",
      hasApparelSize: false,
      hasSleeve: false,
      hasLogoPosition: false,
      sectionTitle: "Rincian Penerima Plakat",
      sectionSubtitle:
        "Produk non-baju (tidak menggunakan ukuran S/M/L). Isi daftar nama penerima dan teks/gelar yang dicetak di plakat.",
      emptyText: "Rincian penerima plakat belum diisi. Anda dapat melengkapinya nanti.",
      nameLabel: "Nama Penerima",
      namePlaceholder: "Nama pembicara / instansi",
      sizeLabel: "Model / Bahan",
      sizeFilterAll: "Semua Model",
      summaryLabel: "Rekap model",
      nameTagLabel: "Teks / Gelar",
      nameTagPlaceholder: "Contoh: Pembicara Utama",
      logoLabel: "Logo",
      logoOptions: ["Tanpa logo"],
      extraLabel: "Kelengkapan",
      extraPlaceholder: "Box bludru, pita...",
      sizeOptions: ["Akrilik Standar", "Akrilik Besar", "Kayu", "Kristal"],
      defaultSize: "Akrilik Standar",
      defaultSleeve: "Pendek",
      defaultLogo: "Tanpa logo",
      pasteExample:
        "Contoh:\n1. Dr. Budi Santoso - Pembicara Utama\n2. Sari Dewi, M.Kom - Moderator",
      pasteHint: "Tempel daftar nama penerima & keterangan/gelar untuk cetak plakat.",
    };
  }

  if (normalized === "pin" || normalized.includes("pin")) {
    return {
      category: "non_apparel",
      hasApparelSize: false,
      hasSleeve: false,
      hasLogoPosition: false,
      sectionTitle: "Rincian Varian Pin",
      sectionSubtitle:
        "Produk non-baju (tidak menggunakan ukuran S/M/L). Opsional untuk mencatat diameter atau teks khusus per item.",
      emptyText:
        "Rincian per item belum diisi. Opsional bila seluruh pin menggunakan desain seragam.",
      nameLabel: "Nama / Varian",
      namePlaceholder: "Nama / kode desain",
      sizeLabel: "Diameter / Varian",
      sizeFilterAll: "Semua Diameter",
      summaryLabel: "Rekap diameter",
      nameTagLabel: "Teks / Label",
      nameTagPlaceholder: "Opsional",
      logoLabel: "Logo",
      logoOptions: ["Tanpa logo"],
      extraLabel: "Finishing",
      extraPlaceholder: "Peniti, magnet, ganci...",
      sizeOptions: ["44 mm", "58 mm", "32 mm", "Standar"],
      defaultSize: "44 mm",
      defaultSleeve: "Pendek",
      defaultLogo: "Tanpa logo",
      pasteExample:
        "Contoh:\n1. Desain Logo Utama - 58 mm\n2. Desain Maskot - 44 mm",
      pasteHint: "Tempel daftar nama / varian pin (tanpa ukuran baju).",
    };
  }

  const isJacket = normalized.includes("jaket");
  return {
    category: "apparel",
    hasApparelSize: true,
    hasSleeve: true,
    hasLogoPosition: true,
    sectionTitle: "Rincian per Orang",
    sectionSubtitle: "Daftar ukuran baju, jenis lengan, dan bordir untuk tim potong, jahit, dan bordir.",
    emptyText: "Rincian per orang belum diisi. Anda dapat melengkapinya nanti.",
    nameLabel: "Nama",
    namePlaceholder: "Nama lengkap",
    sizeLabel: "Ukuran",
    sizeFilterAll: "Semua Ukuran",
    summaryLabel: "Rekap ukuran",
    nameTagLabel: "Nama di Baju / Name Tag",
    nameTagPlaceholder: "Opsional",
    logoLabel: "Logo / Bordir",
    logoOptions: SLEEVED_LOGO_OPTIONS,
    extraLabel: "Tambahan",
    extraPlaceholder: "Pin, lanyard...",
    sizeOptions: APPAREL_SIZE_ORDER,
    defaultSize: "M",
    defaultSleeve: isJacket ? "Panjang" : "Pendek",
    defaultLogo: "Dada kiri",
    pasteExample:
      "Contoh:\n1. Lia Prameswari M pendek\n2. Ira Anindita XL panjang\n3. Dimas Pratama L pendek, name tag DIMAS",
    pasteHint: "Salin daftar mentah nama, ukuran (S/M/L/XL), dan lengan dari WhatsApp atau Excel.",
  };
}

export function createBlankDetailRow(productName?: string | null): DetailRow {
  const cfg = getProductDetailConfig(productName);
  return {
    id: `detail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    size: cfg.defaultSize,
    sleeve: cfg.defaultSleeve,
    nameTag: "",
    logo: cfg.defaultLogo,
    extra: "",
    notes: "",
    completed: false,
  };
}

export function normalizeRowsForProduct(rows: DetailRow[], productName?: string | null): DetailRow[] {
  const cfg = getProductDetailConfig(productName);
  return rows.map((row) => {
    const trimmedSize = (row.size || "").trim();
    const isApparelSizeVal = APPAREL_SIZE_ORDER.includes(trimmedSize.toUpperCase());
    let nextSize = trimmedSize || cfg.defaultSize;

    if (!cfg.hasApparelSize && isApparelSizeVal) {
      nextSize = cfg.defaultSize;
    } else if (cfg.hasApparelSize && !isApparelSizeVal) {
      nextSize = cfg.defaultSize;
    } else if (cfg.hasApparelSize) {
      nextSize = trimmedSize.toUpperCase();
    }

    const nextLogo = cfg.hasLogoPosition
      ? cfg.logoOptions.includes(row.logo)
        ? row.logo
        : cfg.defaultLogo
      : "Tanpa logo";

    return {
      ...row,
      size: nextSize,
      sleeve: cfg.hasSleeve ? row.sleeve : "Pendek",
      logo: nextLogo,
    };
  });
}
