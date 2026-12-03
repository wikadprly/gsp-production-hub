import type { DetailRow } from "@/lib/types";

export const FICTIONAL_NAMES = [
  "Lia Prameswari",
  "Ira Anindita",
  "Dimas Pratama",
  "Nadia Larasati",
  "Rafi Mahendra",
  "Salsa Kirana",
  "Bagas Wicaksono",
  "Tania Maharani",
  "Fikri Ramadhan",
  "Alya Puspita",
  "Reza Kurniawan",
  "Maya Safitri",
  "Arga Nugraha",
  "Nisa Azzahra",
  "Rio Saputra",
  "Vina Oktaviani",
  "Galih Prakoso",
  "Intan Permata",
  "Daffa Akbar",
  "Rara Amelia",
];

export const makeDetails = (count: number, prefix = "detail"): DetailRow[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    name: FICTIONAL_NAMES[i % FICTIONAL_NAMES.length],
    size: ["S", "M", "L", "L", "XL"][i % 5],
    sleeve: i % 3 === 0 ? "Panjang" : "Pendek",
    nameTag: i % 4 === 0 ? FICTIONAL_NAMES[i % FICTIONAL_NAMES.length].split(" ")[0] : "",
    logo: i % 6 === 0 ? "Dada kanan" : i % 3 === 0 ? "Lengan" : "Dada kiri",
    extra: i % 8 === 0 ? "Pin" : i % 5 === 0 ? "Name tag" : "",
    notes: i % 9 === 0 ? "Ukuran sudah dikonfirmasi" : "",
  }));
