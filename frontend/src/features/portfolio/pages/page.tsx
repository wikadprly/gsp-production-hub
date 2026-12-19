import { useEffect, useMemo, useState } from "react";
import "../styles/portfolio.css";
import portfolioHero from "../assets/gsp-portfolio-hero.png";
import { Icon } from "@/components/ui/icon";
import whatsappIcon from "../assets/whatsapp.svg";
import instagramIcon from "../assets/instagram.svg";
import mapIcon from "../assets/map.svg";
import whatsappBlueIcon from "../assets/whatsapp-blue.svg";
import instagramBlueIcon from "../assets/instagram-blue.svg";
import mapBlueIcon from "../assets/map-blue.svg";
import arrowRightIcon from "../assets/arrow.svg";
import closeIcon from "../assets/x.svg"; 
import {
  fetchPublicPortfolio,
  resolveImageUrl,
  type PortfolioCategory,
  type PortfolioItem,
} from "../api/portfolio.api";

const apparelPortfolio = "/portfolio/gsp-product-apparel.png";
const detailPortfolio = "/portfolio/gsp-product-details.png";

type CropPosition = "left" | "center" | "right";

type ProductEntry = {
  name: string;
  description: string;
  tone: string;
};

type GalleryEntry = {
  id: string;
  category: string;
  title: string;
  description: string;
  image: string;
  position: CropPosition;
};

const PRODUCT_TONES = ["sky", "navy", "slate", "cream", "aqua", "blue", "amber", "mint"] as const;
const CROP_POSITIONS: CropPosition[] = ["left", "center", "right"];

const CATEGORY_TO_LABEL: Record<PortfolioCategory, string> = {
  KEMEJA: "Kemeja",
  JAKET: "Jaket",
  KAOS: "Kaos",
  ATRIBUT: "Atribut",
};

function normalizeCropPosition(value: string | null | undefined, index: number): CropPosition {
  if (value === "left" || value === "center" || value === "right") return value;
  return CROP_POSITIONS[index % CROP_POSITIONS.length];
}

const FALLBACK_PRODUCTS: ProductEntry[] = [
  { name: "Kemeja PDH", description: "Seragam formal organisasi", tone: "sky" },
  { name: "Jaket Angkatan", description: "Jaket custom untuk identitas angkatan", tone: "navy" },
  { name: "Vest", description: "Outer praktis untuk tim dan komunitas", tone: "slate" },
  { name: "Kaos", description: "Kaos acara, komunitas, dan perusahaan", tone: "cream" },
  { name: "Lanyard", description: "Tali identitas dengan desain custom", tone: "aqua" },
  { name: "ID Card", description: "Kartu identitas untuk tim dan acara", tone: "blue" },
  { name: "Plakat", description: "Apresiasi dan kenang-kenangan acara", tone: "amber" },
  { name: "Pin", description: "Aksesori kecil untuk identitas komunitas", tone: "mint" },
];

const FALLBACK_GALLERY: GalleryEntry[] = [
  {
    id: "fallback-1",
    category: "Kemeja",
    title: "Kemeja PDH Organisasi",
    description: "Bordir identitas dan detail saku",
    image: apparelPortfolio,
    position: "left",
  },
  {
    id: "fallback-2",
    category: "Jaket",
    title: "Jaket Angkatan",
    description: "Kombinasi warna dan detail rib",
    image: apparelPortfolio,
    position: "center",
  },
  {
    id: "fallback-3",
    category: "Atribut",
    title: "Vest Lapangan",
    description: "Banyak saku untuk aktivitas tim",
    image: apparelPortfolio,
    position: "right",
  },
  {
    id: "fallback-4",
    category: "Kaos",
    title: "Kaos Acara",
    description: "Sablon custom untuk kebutuhan kegiatan",
    image: detailPortfolio,
    position: "left",
  },
  {
    id: "fallback-5",
    category: "Atribut",
    title: "Lanyard & ID Card",
    description: "Paket identitas untuk panitia",
    image: detailPortfolio,
    position: "center",
  },
  {
    id: "fallback-6",
    category: "Atribut",
    title: "Plakat & Pin Identitas",
    description: "Detail kecil yang memperkuat identitas",
    image: detailPortfolio,
    position: "right",
  },
];

export default function Portfolio({
  onAdmin,
  isAdmin = false,
}: {
  onAdmin: () => void;
  isAdmin?: boolean;
}) {
  const [portfolioFilter, setPortfolioFilter] = useState("Semua");
  const [menuOpen, setMenuOpen] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);
  const [productModal, setProductModal] = useState<ProductEntry | null>(null);
  const [lightboxItem, setLightboxItem] = useState<GalleryEntry | null>(null);
  const [openFaq, setOpenFaq] = useState(0);
  const [hoveredSocial, setHoveredSocial] = useState<"wa" | "ig" | "map" | null>(null);
  const [apiItems, setApiItems] = useState<PortfolioItem[] | null>(null);
  const [apiLoaded, setApiLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchPublicPortfolio();
        if (!active || !Array.isArray(data)) return;
        setApiItems(data.filter((item) => item.isActive));
        setApiLoaded(true);
      } catch {
        if (!active) return;
        setApiItems(null);
        setApiLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const products = useMemo<ProductEntry[]>(() => {
    const apiProducts = apiItems?.filter((item) => item.section === "PRODUCT") ?? [];
    if (!apiLoaded || apiProducts.length === 0) return FALLBACK_PRODUCTS;

    return [...apiProducts]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, index) => ({
        name: item.name,
        description: item.description,
        tone: item.tone || PRODUCT_TONES[index % PRODUCT_TONES.length],
      }));
  }, [apiItems, apiLoaded]);

  const portfolioItems = useMemo<GalleryEntry[]>(() => {
    if (!apiLoaded) return FALLBACK_GALLERY;
    if (apiItems === null) return [];

    const apiGallery = apiItems.filter((item) => item.section === "GALLERY");
    return [...apiGallery]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, index) => {
        const resolved = resolveImageUrl(item.imageUrl);
        return {
          id: item.id,
          category: CATEGORY_TO_LABEL[item.category] ?? item.category,
          title: item.name,
          description: item.description,
          image: resolved || detailPortfolio,
          position: normalizeCropPosition(item.cropPosition, index),
        };
      });
  }, [apiItems, apiLoaded]);

  const visiblePortfolio = useMemo(
    () =>
      portfolioItems.filter(
        (item) => portfolioFilter === "Semua" || item.category === portfolioFilter,
      ),
    [portfolioItems, portfolioFilter],
  );

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add("is-visible");
        }),
      { threshold: 0.12 },
    );
    document
      .querySelectorAll(".portfolio-page .reveal")
      .forEach((element) => observer.observe(element));
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [apiItems, portfolioFilter]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProductModal(null);
        setLightboxItem(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const moveLightbox = (direction: number) => {
    if (!lightboxItem || visiblePortfolio.length === 0) return;
    const current = visiblePortfolio.findIndex((item) => item.id === lightboxItem.id);
    const baseIndex = current >= 0 ? current : 0;
    const next = (baseIndex + direction + visiblePortfolio.length) % visiblePortfolio.length;
    setLightboxItem(visiblePortfolio[next]);
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="portfolio-page">
      <header className={`portfolio-nav ${navScrolled ? "scrolled" : ""}`}>
        <a className="portfolio-brand" href="#beranda" aria-label="GSP Apparel">
          <img src="/logo-gsp.jpg" alt="GSP Apparel Logo" className="brand-mark brand-logo-img" />
          <span>
            <b>GSP Apparel</b>
            <small>Konveksi Semarang</small>
          </span>
        </a>
        <nav className={menuOpen ? "open" : ""} aria-label="Navigasi portofolio">
          <a href="#tentang" onClick={closeMenu}>
            Tentang
          </a>
          <a href="#produk" onClick={closeMenu}>
            Produk
          </a>
          <a href="#portofolio" onClick={closeMenu}>
            Portofolio
          </a>
          <a href="#pesan" onClick={closeMenu}>
            Cara Pesan
          </a>
          <a href="#kontak" onClick={closeMenu}>
            Kontak
          </a>
        </nav>
        <div className="portfolio-nav-actions">
          <button className="admin-login-button" onClick={onAdmin}>
            <Icon name={isAdmin ? "external" : "logout"} size={17} />
            {isAdmin ? "Buka Admin" : "Masuk Admin"}
          </button>
          <button
            className={`portfolio-menu-button ${menuOpen ? "open" : ""}`}
            onClick={() => setMenuOpen((value) => !value)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <section className="portfolio-hero reveal is-visible" id="beranda">
        <div className="hero-copy">
          <span className="eyebrow">Konveksi lokal di Semarang</span>
          <h1>
            Your Apparel, <em>Made with Quality.</em>
          </h1>
          <p>
            GSP Apparel melayani kebutuhan apparel custom untuk organisasi, perusahaan, sekolah,
            dan komunitasâ€”dibuat sesuai desain dan spesifikasi Anda.
          </p>
          <div className="hero-actions">
            <a className="portfolio-primary" href="#produk">
              Lihat Produk{" "}
              <img
                src={arrowRightIcon}
                alt=""
                aria-hidden="true"
                className="btn-arrow-icon hero-arrow-down"
              />
            </a>
            <a className="portfolio-secondary" href="#kontak">
              Hubungi Kami
            </a>
          </div>
          <div className="hero-trust">
            <span className="hero-location">
              <Icon name="check" size={15} />
            </span>
            <p>
              <b>Berbasis di Gayamsari, Semarang</b>
              <small>Melayani pesanan apparel custom</small>
            </p>
          </div>
        </div>
        <div className="hero-visual">
          <img src={portfolioHero} alt="Mahasiswa mengenakan produk custom GSP Apparel" />
          <div className="hero-note">
            <span>
              <Icon name="check" size={16} />
            </span>
            <p>
              <b>Custom sesuai kebutuhan</b>
              <small>Bahan, warna, desain, dan ukuran</small>
            </p>
          </div>
        </div>
      </section>

      <section className="portfolio-about reveal" id="tentang">
        <div className="about-visual">
          <img src={apparelPortfolio} alt="Pilihan produk apparel custom GSP" />
          <span>
            <b>Â± 2 tahun</b> menjalankan usaha konveksi
          </span>
        </div>
        <div className="about-copy">
          <span className="eyebrow">Tentang GSP Apparel</span>
          <h2>We Bring Your Apparel Ideas to Life.</h2>
          <p>
            GSP Apparel adalah usaha konveksi yang berlokasi di Gayamsari, Semarang. Selama sekitar
            dua tahun, kami mengerjakan apparel custom untuk berbagai kegiatan dan kebutuhan identitas tim.
          </p>
          <p>
            Sebelum produksi, kami diskusikan dulu pilihan produk, bahan, warna, ukuran, dan detail
            desain yang dibutuhkan.
          </p>
          <div className="about-points">
            <span>
              <Icon name="check" size={14} /> Diskusi spesifikasi
            </span>
            <span>
              <Icon name="check" size={14} /> Pilihan produk beragam
            </span>
          </div>
        </div>
      </section>

      <section className="portfolio-section products-section reveal" id="produk">
        <div className="portfolio-section-head">
          <div>
            <span className="eyebrow">Produk Kami</span>
            <h2>Satu tempat untuk berbagai kebutuhan apparel.</h2>
          </div>
          <p>
            Klik jenis produk untuk melihat info singkat, lalu diskusikan bahan, warna, ukuran, dan
            detail desain bersama tim kami.
          </p>
        </div>
        <div className="product-grid">
          {products.map((product, index) => (
            <article
              className="product-card compact"
              key={`${product.name}-${index}`}
              role="button"
              tabIndex={0}
              onClick={() => setProductModal(product)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setProductModal(product);
                }
              }}
            >
              <div className={`product-icon ${product.tone}`}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <Icon name={index < 4 ? "box" : index < 6 ? "external" : "spark"} size={24} />
              </div>
              <div className="product-copy">
                <h3>{product.name}</h3>
                <p>{product.description}</p>
                <span>
                Detail produk <img src={arrowRightIcon} alt="" aria-hidden="true" className="btn-arrow-icon" />
              </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="portfolio-gallery-section reveal" id="portofolio">
        <div className="portfolio-section-head">
          <div>
            <span className="eyebrow">Hasil Produksi</span>
            <h2>Lihat detail dari setiap pengerjaan.</h2>
          </div>
          <p>Beberapa contoh produk dan detail pengerjaan apparel custom GSP Apparel.</p>
        </div>
        <div className="gallery-filters" aria-label="Filter portofolio">
          {["Semua", "Kemeja", "Jaket", "Kaos", "Atribut"].map((filter) => (
            <button
              key={filter}
              className={portfolioFilter === filter ? "active" : ""}
              onClick={() => setPortfolioFilter(filter)}
            >
              {filter}
            </button>
          ))}
        </div>

        {visiblePortfolio.length === 0 ? (
          <div className="gallery-empty-state">
            <b>
              {portfolioFilter === "Semua"
                ? "Belum ada produk"
                : `Belum ada produk di kategori ${portfolioFilter}`}
            </b>
            <p>
              {portfolioFilter === "Semua"
                ? "Hasil produksi yang aktif di admin akan tampil di sini."
                : "Coba pilih kategori lain atau tampilkan semua hasil produksi."}
            </p>
            {portfolioFilter !== "Semua" && (
              <button
                type="button"
                className="portfolio-secondary"
                onClick={() => setPortfolioFilter("Semua")}
              >
                Tampilkan Semua
              </button>
            )}
          </div>
        ) : (
          <div className="portfolio-gallery">
            {visiblePortfolio.map((item) => (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setLightboxItem(item)}
                onKeyDown={(event) => event.key === "Enter" && setLightboxItem(item)}
              >
                <img
                  className={`crop-${item.position}`}
                  src={item.image}
                  alt={`Contoh ${item.title}`}
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src !== detailPortfolio) {
                      target.src = detailPortfolio;
                    }
                  }}
                />
                <span className="gallery-zoom">
                  <Icon name="search" size={16} /> Perbesar
                </span>
                <div>
                  <small>{item.category}</small>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="why-section reveal">
        <div className="why-heading">
          <span className="eyebrow">Mengapa GSP Apparel?</span>
          <h2>Apparel custom untuk organisasi, tim, dan komunitas.</h2>
        </div>
        <div className="why-grid">
          {[
            [
              "spark",
              "Custom sesuai kebutuhan",
              "Spesifikasi produk disesuaikan dengan desain dan kebutuhan pelanggan.",
            ],
            [
              "box",
              "Pilihan produk beragam",
              "Mulai dari seragam hingga atribut pelengkap dalam satu tempat.",
            ],
            [
              "grid",
              "Untuk berbagai kebutuhan",
              "Melayani organisasi, perusahaan, sekolah, dan komunitas.",
            ],
            [
              "help",
              "Diskusi sebelum pesan",
              "Diskusikan bahan, warna, ukuran, jumlah, dan detail produk terlebih dahulu.",
            ],
          ].map(([number, title, body]) => (
            <div key={title}>
              <span>
                <Icon name={number} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="order-section reveal" id="pesan">
        <div className="order-intro">
          <span className="eyebrow">Cara Pemesanan</span>
          <h2>Lima langkah dari diskusi awal sampai pesanan diterima.</h2>
          <p>
            Anda tidak perlu menyiapkan semuanya sendiri. Tim GSP akan membantu mendiskusikan
            detail yang dibutuhkan.
          </p>
        </div>
        <div className="order-steps">
          {[
            ["01", "Contact Us", "Hubungi GSP Apparel melalui WhatsApp."],
            [
              "02",
              "Discuss Your Needs",
              "Diskusikan produk, bahan, warna, desain, ukuran, dan jumlah.",
            ],
            ["03", "Confirm Your Order", "Konfirmasi spesifikasi dan kesepakatan harga."],
            ["04", "Production Process", "Pesanan mulai masuk ke proses produksi."],
            ["05", "Receive Your Order", "Produk selesai dan dikirimkan kepada pelanggan."],
          ].map(([number, title, body]) => (
            <div key={number}>
              <span>{number}</span>
              <p>
                <b>{title}</b>
                <small>{body}</small>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="faq-section reveal" id="faq">
        <div className="faq-intro">
          <span className="eyebrow">Pertanyaan Umum</span>
          <h2>Sebelum mulai memesan.</h2>
          <p>Klik pertanyaan untuk melihat informasi singkat mengenai proses pemesanan.</p>
        </div>
        <div className="faq-list">
          {[
            [
              "Apakah desain bisa dibuat custom?",
              "Bisa. Desain, warna, penempatan identitas, dan detail produk dapat didiskusikan sebelum pesanan dikonfirmasi.",
            ],
            [
              "Apa saja yang perlu disiapkan?",
              "Siapkan jenis produk, perkiraan jumlah, referensi desain, pilihan warna, dan target waktu yang diinginkan.",
            ],
            [
              "Apakah bisa konsultasi bahan?",
              "Bisa. Tim GSP akan membantu mendiskusikan pilihan bahan sesuai kebutuhan penggunaan dan spesifikasi produk.",
            ],
            [
              "Bagaimana mengetahui progres pesanan?",
              "Admin GSP akan memberikan informasi perkembangan pesanan melalui jalur komunikasi yang telah disepakati.",
            ],
          ].map(([question, answer], index) => (
            <div className={openFaq === index ? "open" : ""} key={question}>
              <button
                onClick={() => setOpenFaq((current) => (current === index ? -1 : index))}
                aria-expanded={openFaq === index}
              >
                <span>{question}</span>
                <b>+</b>
              </button>
              <p>{answer}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="contact-section reveal" id="kontak">
        <div>
          <span className="eyebrow">Kontak</span>
          <h2>Ingin pesan apparel custom?</h2>
          <p>
            Ceritakan kebutuhan apparel Anda, kami bantu diskusikan spesifikasi dan detail pesanan.
          </p>
          <button className="portfolio-primary">
            Hubungi via WhatsApp <img src={arrowRightIcon} alt="" aria-hidden="true" className="btn-arrow-icon" />          
          </button>
        </div>
        <div className="contact-cards">
          <a href="https://www.instagram.com/gsp.apparell/" target="_blank" rel="noreferrer">
            <span>
              <Icon name="external" />
            </span>
            <p>
              <small>Instagram</small>
              <b>@gsp.apparell</b>
            </p>
          </a>
          <a href="https://maps.google.com/?q=Gayamsari+Semarang" target="_blank" rel="noreferrer">
            <span>
              <Icon name="grid" />
            </span>
            <p>
              <small>Lokasi</small>
              <b>Gayamsari, Semarang</b>
            </p>
          </a>
          <div>
            <span>
              <Icon name="clock" />
            </span>
            <p>
              <small>Jam konsultasi</small>
              <b>Hubungi admin untuk jadwal</b>
            </p>
          </div>
        </div>
      </section>

      <footer className="portfolio-footer">
        <div className="footer-main">
          <div className="footer-company">
            <div className="footer-brand">
              <img src="/logo-gsp.jpg" alt="GSP Apparel" className="brand-mark footer-logo-img" />
              <span>
                <b>GSP Apparel</b>
                <small>Konveksi Semarang</small>
              </span>
            </div>
            <p>
              Apparel custom untuk organisasi, perusahaan, sekolah, dan komunitas. Diskusikan
              kebutuhan produk Anda bersama tim GSP.
            </p>
            <div className="footer-socials" aria-label="Media sosial GSP Apparel">
              <a
                href="#kontak"
                aria-label="WhatsApp GSP"
                onMouseEnter={() => setHoveredSocial("wa")}
                onMouseLeave={() => setHoveredSocial(null)}
                onFocus={() => setHoveredSocial("wa")}
                onBlur={() => setHoveredSocial(null)}
              >
                <img
                  src={hoveredSocial === "wa" ? whatsappBlueIcon : whatsappIcon}
                  alt="WhatsApp"
                  className="footer-social-icon"
                />
              </a>
              <a
                href="https://www.instagram.com/gsp.apparell/"
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram GSP"
                onMouseEnter={() => setHoveredSocial("ig")}
                onMouseLeave={() => setHoveredSocial(null)}
                onFocus={() => setHoveredSocial("ig")}
                onBlur={() => setHoveredSocial(null)}
              >
                <img
                  src={hoveredSocial === "ig" ? instagramBlueIcon : instagramIcon}
                  alt="Instagram"
                  className="footer-social-icon"
                />
              </a>
              <a
                href="https://maps.google.com/?q=Gayamsari+Semarang"
                target="_blank"
                rel="noreferrer"
                aria-label="Lokasi GSP"
                onMouseEnter={() => setHoveredSocial("map")}
                onMouseLeave={() => setHoveredSocial(null)}
                onFocus={() => setHoveredSocial("map")}
                onBlur={() => setHoveredSocial(null)}
              >
                <img
                  src={hoveredSocial === "map" ? mapBlueIcon : mapIcon}
                  alt="Lokasi Maps"
                  className="footer-social-icon"
                />
              </a>
            </div>
          </div>
          <div className="footer-contact">
            <span className="footer-label">Hubungi Kami</span>
            <div>
              <small>WhatsApp</small>
              <b>08</b>
            </div>
            <div>
              <small>Instagram</small>
              <b>@gsp.apparell</b>
            </div>
            <div>
              <small>Alamat</small>
              <b>Gayamsari, Semarang, Jawa Tengah</b>
            </div>
          </div>
          <div className="footer-links">
            <span className="footer-label">Jelajahi</span>
            <nav>
              <a href="#tentang">Tentang GSP</a>
              <a href="#produk">Produk Kami</a>
              <a href="#portofolio">Hasil Produksi</a>
              <a href="#pesan">Cara Pemesanan</a>
              <a href="#kontak">Kontak & Lokasi</a>
            </nav>
          </div>
        </div>
        <div className="footer-bottom">
          <span>&copy; 2026 GSP Apparel. Seluruh hak cipta dilindungi.</span>
          <span>Gayamsari &middot; Semarang &middot; Indonesia</span>
        </div>
      </footer>

      {productModal && (
        <div
          className="product-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${productModal.name}`}
          onMouseDown={() => setProductModal(null)}
        >
          <div className="product-modal-card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="product-modal-head">
              <span className={`product-modal-badge ${productModal.tone}`}>Produk Custom</span>
              <button
                type="button"
                className="product-modal-close"
                onClick={() => setProductModal(null)}
                aria-label="Tutup detail produk"
              >
                <img src={closeIcon} alt="" aria-hidden="true" className="btn-close-icon" />
              </button>
            </div>
            <h3>{productModal.name}</h3>
            <p>{productModal.description}</p>
            <div className="product-modal-note">
              Bahan, warna, bordir/sablon, ukuran, dan jumlah dapat disesuaikan saat diskusi
              bersama tim GSP Apparel.
            </div>
            <div className="product-modal-actions">
              <a
                className="portfolio-primary"
                href="#kontak"
                onClick={() => setProductModal(null)}
              >
                Diskusikan di Kontak <img src={arrowRightIcon} alt="" aria-hidden="true" className="btn-arrow-icon" />
              </a>
              <button
                type="button"
                className="portfolio-secondary"
                onClick={() => setProductModal(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxItem && (
        <div
          className="portfolio-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${lightboxItem.title}`}
          onMouseDown={() => setLightboxItem(null)}
        >
          <button
            className="lightbox-close"
            onClick={() => setLightboxItem(null)}
            aria-label="Tutup pratinjau"
          >
            <img src={closeIcon} alt="" aria-hidden="true" className="btn-close-icon" />
          </button>
          <button
            className="lightbox-arrow previous"
            onClick={(event) => {
              event.stopPropagation();
              moveLightbox(-1);
            }}
            aria-label="Foto sebelumnya"
          >
            â†
          </button>
          <div className="lightbox-content" onMouseDown={(event) => event.stopPropagation()}>
            <img
              className={`crop-${lightboxItem.position}`}
              src={lightboxItem.image}
              alt={lightboxItem.title}
              onError={(e) => {
                const target = e.currentTarget;
                if (target.src !== detailPortfolio) {
                  target.src = detailPortfolio;
                }
              }}
            />
            <div>
              <small>{lightboxItem.category}</small>
              <h3>{lightboxItem.title}</h3>
              <p>{lightboxItem.description}</p>
            </div>
          </div>
          <button
            className="lightbox-arrow next"
            onClick={(event) => {
              event.stopPropagation();
              moveLightbox(1);
            }}
            aria-label="Foto berikutnya"
          >
            <img src={arrowRightIcon} alt="" aria-hidden="true" />
          </button>
        </div>
      )}
    </main>
  );
}
