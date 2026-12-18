import { useEffect, useState } from "react";
import "../styles/portfolio.css";
import portfolioHero from "../assets/gsp-portfolio-hero.png";
import apparelPortfolio from "../assets/gsp-product-apparel.png";
import detailPortfolio from "../assets/gsp-product-details.png";
import { Icon } from "../../../components/ui/icon";
import whatsappIcon from "../assets/whatsapp.png";
import instagramIcon from "../assets/instagram.png";
import mapIcon from "../assets/map.png";
import whatsappBlueIcon from "../assets/whatsapp-blue.png";
import instagramBlueIcon from "../assets/instagram-blue.png";
import mapBlueIcon from "../assets/map-blue.png";

export default function Portfolio({ onAdmin }: { onAdmin: () => void }) {
  const [portfolioFilter, setPortfolioFilter] = useState("Semua");
  const [menuOpen, setMenuOpen] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<string[] | null>(null);
  const [openFaq, setOpenFaq] = useState(0);
  const [hoveredSocial, setHoveredSocial] = useState<"wa" | "ig" | "map" | null>(null);

  const products = [
    ["Kemeja PDH", "Seragam formal organisasi", "sky"],
    ["Jaket Angkatan", "Jaket custom untuk identitas angkatan", "navy"],
    ["Vest", "Outer praktis untuk tim dan komunitas", "slate"],
    ["Kaos", "Kaos acara, komunitas, dan perusahaan", "cream"],
    ["Lanyard", "Tali identitas dengan desain custom", "aqua"],
    ["ID Card", "Kartu identitas untuk tim dan acara", "blue"],
    ["Plakat", "Apresiasi dan kenang-kenangan acara", "amber"],
    ["Pin", "Aksesori kecil untuk identitas komunitas", "mint"],
  ];

  const portfolioItems = [
    ["Kemeja", "Kemeja PDH Organisasi", "Bordir identitas dan detail saku", apparelPortfolio, "left"],
    ["Jaket", "Jaket Angkatan", "Kombinasi warna dan detail rib", apparelPortfolio, "center"],
    ["Atribut", "Vest Lapangan", "Banyak saku untuk aktivitas tim", apparelPortfolio, "right"],
    ["Kaos", "Kaos Acara", "Sablon custom untuk kebutuhan kegiatan", detailPortfolio, "left"],
    ["Atribut", "Lanyard & ID Card", "Paket identitas untuk panitia", detailPortfolio, "center"],
    ["Atribut", "Detail Bordir & Pin", "Detail kecil yang memperkuat identitas", detailPortfolio, "right"],
  ];

  const visiblePortfolio = portfolioItems.filter(
    ([category]) => portfolioFilter === "Semua" || category === portfolioFilter,
  );

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add("is-visible")),
      { threshold: 0.12 },
    );
    document
      .querySelectorAll(".portfolio-page .reveal")
      .forEach((element) => observer.observe(element));
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxItem(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const moveLightbox = (direction: number) => {
    if (!lightboxItem) return;
    const current = visiblePortfolio.findIndex((item) => item[1] === lightboxItem[1]);
    const next = (current + direction + visiblePortfolio.length) % visiblePortfolio.length;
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
            <Icon name="logout" size={17} />
            Masuk Admin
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
            dan komunitas—dibuat sesuai desain dan spesifikasi Anda.
          </p>
          <div className="hero-actions">
            <a className="portfolio-primary" href="#produk">
              Lihat Produk <span>↓</span>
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
            <b>± 2 tahun</b> menjalankan usaha konveksi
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
            Pilih jenis produk, lalu diskusikan bahan, warna, ukuran, dan detail desain dengan tim kami.
          </p>
        </div>
        <div className="product-grid">
          {products.map(([name, description, tone], index) => (
            <article
              className={`product-card compact ${selectedProduct === name ? "selected" : ""}`}
              key={name}
              role="button"
              tabIndex={0}
              aria-pressed={selectedProduct === name}
              onClick={() => setSelectedProduct((current) => (current === name ? null : name))}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedProduct((current) => (current === name ? null : name));
                }
              }}
            >
              <div className={`product-icon ${tone}`}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <Icon name={index < 4 ? "box" : index < 6 ? "external" : "spark"} size={24} />
              </div>
              <div className="product-copy">
                <h3>{name}</h3>
                <p>{description}</p>
                <span>
                  {selectedProduct === name ? "Tutup detail" : "Pilih produk"} <b>→</b>
                </span>
              </div>
            </article>
          ))}
        </div>
        {selectedProduct && (
          <div className="product-selection" role="status">
            <span>
              <Icon name="check" />
            </span>
            <div>
              <small>Produk dipilih</small>
              <b>{selectedProduct}</b>
              <p>
                Kami dapat membantu menentukan bahan, warna, ukuran, jumlah, serta detail desainnya.
              </p>
            </div>
            <a href="#kontak">
              Tanya produk ini <Icon name="arrow" size={15} />
            </a>
          </div>
        )}
      </section>

      <section className="portfolio-gallery-section reveal" id="portofolio">
        <div className="portfolio-section-head">
          <div>
            <span className="eyebrow">Hasil Produksi</span>
            <h2>Lihat detail dari setiap pengerjaan.</h2>
          </div>
          <p>
            Beberapa contoh produk dan detail pengerjaan apparel custom GSP Apparel.
          </p>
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
        <div className="portfolio-gallery">
          {visiblePortfolio.map(([category, title, description, image, position]) => (
            <article
              key={title}
              role="button"
              tabIndex={0}
              onClick={() => setLightboxItem([category, title, description, image, position])}
              onKeyDown={(event) =>
                event.key === "Enter" &&
                setLightboxItem([category, title, description, image, position])
              }
            >
              <img className={`crop-${position}`} src={image} alt={`Contoh ${title}`} />
              <span className="gallery-zoom">
                <Icon name="search" size={16} /> Perbesar
              </span>
              <div>
                <small>{category}</small>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </article>
          ))}
        </div>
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
          <button
            className="portfolio-primary"
            onClick={() =>
              window.alert("Tambahkan nomor WhatsApp Business GSP untuk mengaktifkan tombol ini.")
            }
          >
            Hubungi via WhatsApp <span>→</span>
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
              <img src="/logo-gsp.jpg" alt="GSP Apparel" className="brand-mark footer-logo-img"/>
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
              <a href="#kontak" aria-label="WhatsApp GSP" onMouseEnter={() => setHoveredSocial("wa")} onMouseLeave={() => setHoveredSocial(null)} onFocus={() => setHoveredSocial("wa")} onBlur={() => setHoveredSocial(null)}>
                <img src={hoveredSocial === "wa" ? whatsappBlueIcon : whatsappIcon} alt="WhatsApp" className="footer-social-icon" />
              </a>
              <a href="https://www.instagram.com/gsp.apparell/" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="Instagram GSP" 
                onMouseEnter={() => setHoveredSocial("ig")} 
                onMouseLeave={() => setHoveredSocial(null)} 
                onFocus={() => setHoveredSocial("ig")} 
                onBlur={() => setHoveredSocial(null)}>
                <img src={hoveredSocial === "ig" ? instagramBlueIcon : instagramIcon} alt="Instagram" className="footer-social-icon" />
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
                <img src={hoveredSocial === "map" ? mapBlueIcon : mapIcon} alt="Lokasi Maps" className="footer-social-icon" />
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
          <span>© 2026 GSP Apparel. Seluruh hak cipta dilindungi.</span>
          <span>Gayamsari · Semarang · Indonesia</span>
        </div>
      </footer>

      {lightboxItem && (
        <div
          className="portfolio-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${lightboxItem[1]}`}
          onMouseDown={() => setLightboxItem(null)}
        >
          <button
            className="lightbox-close"
            onClick={() => setLightboxItem(null)}
            aria-label="Tutup pratinjau"
          >
            ×
          </button>
          <button
            className="lightbox-arrow previous"
            onClick={(event) => {
              event.stopPropagation();
              moveLightbox(-1);
            }}
            aria-label="Foto sebelumnya"
          >
            ←
          </button>
          <div className="lightbox-content" onMouseDown={(event) => event.stopPropagation()}>
            <img className={`crop-${lightboxItem[4]}`} src={lightboxItem[3]} alt={lightboxItem[1]} />
            <div>
              <small>{lightboxItem[0]}</small>
              <h3>{lightboxItem[1]}</h3>
              <p>{lightboxItem[2]}</p>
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
            →
          </button>
        </div>
      )}
    </main>
  );
}