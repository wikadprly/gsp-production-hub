import type { AuthUser, Page } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { AiLabel } from "@/components/ui/badges";

export function Sidebar({
  page,
  navigate,
  onGuide,
  onLogout,
}: {
  page: Page;
  navigate: (p: Page) => void;
  onGuide: () => void;
  onLogout: () => void;
}) {
  const nav = [
    ["dashboard", "grid", "Dashboard"],
    ["orders", "box", "Pesanan"],
    ["customers", "users", "Customer"],
    ["queue", "queue", "Antrean"],
    ["add", "plus", "Tambah Pesanan"],
    ["ai", "spark", "Asisten AI"],
    ["portfolio", "image", "Portofolio"],
  ] as [Page, string, string][];
  const activeKey = page === "customerDetail" ? "customers" : page === "detail" ? "orders" : page;
  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate("dashboard")}>
        <img className="brand-logo" src="/logo-gsp.jpg" alt="Logo GSP Apparel" />
        <span>
          <b>GSP</b>
          <small>Order System</small>
        </span>
      </button>
      <nav aria-label="Navigasi utama">
        {nav.map(([id, icon, label]) => (
          <button key={id} className={activeKey === id ? "active" : ""} onClick={() => navigate(id)}>
            <Icon name={icon} />
            <span>{label}</span>
            {id === "ai" && <AiLabel />}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className={activeKey === "settings" ? "active" : ""} onClick={() => navigate("settings")}>
          <Icon name="gear" />
          <span>Pengaturan</span>
        </button>
        <button onClick={onGuide}>
          <Icon name="help" />
          <span>Panduan</span>
        </button>
        <button onClick={onLogout}>
          <Icon name="logout" />
          <span>Keluar</span>
        </button>
      </div>
    </aside>
  );
}

export function MobileNav({ page, navigate }: { page: Page; navigate: (p: Page) => void }) {
  const nav = [
    ["dashboard", "grid", "Beranda"],
    ["orders", "box", "Pesanan"],
    ["customers", "users", "Customer"],
    ["ai", "spark", "AI"],
    ["queue", "queue", "Antrean"],
  ] as [Page, string, string][];
  const activeKey = page === "customerDetail" ? "customers" : page === "detail" ? "orders" : page;
  return (
    <nav className="mobile-nav">
      {nav.map(([id, icon, label]) => (
        <button key={id} className={activeKey === id ? "active" : ""} onClick={() => navigate(id)}>
          <Icon name={icon} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function Header({ user, onGuide }: { user?: AuthUser | null; onGuide: () => void }) {
  const initials = (user?.name || "GA")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <header className="topbar">
      <div>
        <p>GSP Apparel</p>
        <span>Semarang</span>
      </div>
      <div className="top-actions">
        <button className="icon-button" onClick={onGuide} aria-label="Buka panduan">
          <Icon name="help" />
        </button>
        <div className="avatar">{initials || "GA"}</div>
        <div className="admin-name">
          <b>{user?.name || "Admin GSP"}</b>
          <span>{user?.email || "Administrator"}</span>
        </div>
      </div>
    </header>
  );
}
