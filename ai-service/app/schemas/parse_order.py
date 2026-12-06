"""Skema request/response untuk POST /parse-order.

`HasilParsing` sekaligus dipakai sebagai `response_schema` Gemini, jadi deskripsi
setiap field ikut terkirim ke model sebagai instruksi. Tulis deskripsi dengan jelas.
"""

from datetime import date
from enum import Enum
from typing import Literal, Optional

from pydantic import AliasChoices, BaseModel, Field, field_validator


class Intent(str, Enum):
    pesanan_baru = "pesanan_baru"
    pertanyaan_produk = "pertanyaan_produk"
    keluhan = "keluhan"
    lainnya = "lainnya"


class Barang(str, Enum):
    kaos = "Kaos"
    kemeja_pdh = "Kemeja PDH Organisasi"
    jaket_angkatan = "Jaket Angkatan"
    lanyard = "Lanyard"
    id_card = "ID Card"
    vest = "Vest"
    plakat = "Plakat"
    pin = "Pin"


class Pembayaran(str, Enum):
    lunas = "Lunas"
    dp = "DP"


class HasilParsing(BaseModel):
    intent: Intent = Field(
        description=(
            "Maksud utama pesan. 'pesanan_baru' jika pelanggan ingin memesan/mencatat pesanan "
            "(menyebut barang beserta jumlah, deadline, atau nama pemesan). 'pertanyaan_produk' jika "
            "hanya bertanya harga, bahan, minimal order, atau estimasi tanpa memesan. 'keluhan' jika "
            "mengeluhkan hasil, keterlambatan, salah ukuran/bordir, atau meminta revisi/retur. "
            "'lainnya' untuk sapaan atau percakapan umum."
        )
    )
    tugas: Optional[str] = Field(
        default=None,
        description=(
            "Nama pemesan (orang, organisasi, kepanitiaan, atau instansi), misalnya 'HMJ Manajemen' "
            "atau 'BEM FEB Undip'. Hapus kode angka/ID pesanan, nomor telepon, dan sapaan seperti "
            "'Kak'/'Pak'. Contoh: 'GSP-0012 Panitia Dies Natalis' -> 'Panitia Dies Natalis'. "
            "null jika tidak disebutkan."
        ),
    )
    barang: Optional[Barang] = Field(
        default=None,
        description=(
            "Jenis barang, wajib salah satu nilai enum. Normalisasi sinonim: kaus/kaos/t-shirt -> Kaos; "
            "rompi -> Vest; kartu ID/kartu panitia/id card -> ID Card; tali lanyard/tali ID -> Lanyard; "
            "jaket/jaket angkatan/varsity -> Jaket Angkatan; kemeja PDH/PDH/kemeja organisasi -> "
            "Kemeja PDH Organisasi; plakat/vandel -> Plakat; pin/bros -> Pin. Jika ada beberapa barang, "
            "pilih barang utama dan sebutkan sisanya di catatan. null jika tidak disebutkan atau tidak "
            "cocok dengan enum."
        ),
    )
    jumlah: Optional[int] = Field(
        default=None,
        description=(
            "Jumlah barang dalam satuan pcs, berupa bilangan bulat. Ubah kata menjadi angka "
            "('empat puluh' -> 40, 'seratus dua puluh' -> 120). 1 lusin = 12 pcs "
            "('3 lusin' -> 36, 'setengah lusin' -> 6). Jika hanya ada daftar nama/ukuran, "
            "jumlahkan barisnya. null jika tidak disebutkan."
        ),
    )
    deadline: Optional[str] = Field(
        default=None,
        description=(
            "Tanggal pesanan harus selesai, format YYYY-MM-DD. Hitung tanggal relatif ('minggu depan', "
            "'2 minggu lagi', 'akhir bulan') dari tanggal pesan. Jika tahun tidak disebut, pakai "
            "tahun terdekat yang tidak lebih awal dari tanggal pesan. null jika tidak disebutkan."
        ),
    )
    harga: Optional[int] = Field(
        default=None,
        description=(
            "Harga satuan per pcs dalam rupiah, bilangan bulat tanpa titik/koma "
            "('85rb' -> 85000, 'Rp 1,2 jt' -> 1200000). Jika yang disebut harga total, bagi dengan "
            "jumlah dan tandai 'harga' sebagai tidak yakin. null jika tidak disebutkan."
        ),
    )
    pembayaran: Optional[Pembayaran] = Field(
        default=None,
        description=(
            "Status pembayaran: 'Lunas' jika sudah dibayar penuh, 'DP' jika baru uang muka/"
            "down payment/panjar. null jika tidak disebutkan."
        ),
    )
    catatan: Optional[str] = Field(
        default=None,
        description=(
            "Detail produksi penting yang tidak masuk field lain: warna, bahan, ukuran, posisi bordir/"
            "sablon, desain menyusul, barang tambahan. Ringkas dalam 1-3 kalimat. null jika tidak ada."
        ),
    )
    field_tidak_yakin: list[str] = Field(
        default_factory=list,
        description=(
            "Nama field (tugas, barang, jumlah, deadline, harga, pembayaran) yang nilainya ambigu, "
            "hasil tebakan, atau bertentangan di dalam pesan. Kosongkan jika semua jelas."
        ),
    )

    @field_validator("deadline")
    @classmethod
    def _deadline_iso(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        return date.fromisoformat(v.strip()).isoformat()

    @field_validator("jumlah", "harga")
    @classmethod
    def _non_negative(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and v < 0:
            raise ValueError("tidak boleh negatif")
        return v

    @field_validator("tugas", "catatan")
    @classmethod
    def _blank_to_none(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        return v or None


class ParseOrderRequest(BaseModel):
    teks: str = Field(
        min_length=3,
        max_length=5000,
        # `text` diterima juga karena backend Express saat ini mengirim {"text": ...}
        validation_alias=AliasChoices("teks", "text"),
        description="Teks chat WhatsApp atau baris Excel yang akan diparsing.",
        examples=[
            "Sore kak, mau pesan kaus 3 lusin atas nama HMJ Manajemen, deadline 20 Desember. DP dulu ya."
        ],
    )
    sumber: Literal["whatsapp", "excel"] = "whatsapp"
    tanggal_pesan: Optional[date] = Field(
        default=None,
        description="Tanggal pesan diterima. Default hari ini. Dipakai untuk menghitung deadline relatif.",
    )


class ParseOrderResponse(BaseModel):
    berhasil: bool
    data: Optional[HasilParsing] = None
    model_ai: str
    versi_prompt: str
    latency_ms: int
    pesan_error: Optional[str] = None
