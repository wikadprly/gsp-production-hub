import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "@/components/app-provider";
import { Login } from "@/components/auth/login";
import { Sidebar, MobileNav, Header } from "@/components/layout/nav";
import { GuideModal } from "@/components/overlays/guide-modal";
import { ConfirmModal } from "@/components/overlays/confirm-modal";
import { StatusConfirmModal } from "@/components/overlays/status-confirm-modal";
import { Toast } from "@/components/overlays/toast";
import type { Page } from "@/lib/types";
import Portfolio from "../features/portfolio/pages/page";

function pageFromPath(pathname: string): Page {
  if (pathname === "/") return "dashboard";
  if (pathname === "/orders/new") return "add";
  if (pathname.startsWith("/orders/")) return "detail";
  if (pathname.startsWith("/orders")) return "orders";
  if (pathname.startsWith("/customers/")) return "customerDetail";
  if (pathname.startsWith("/customers")) return "customers";
  if (pathname.startsWith("/finance")) return "finance";
  if (pathname.startsWith("/ai")) return "ai";
  if (pathname.startsWith("/queue")) return "queue";
  return "dashboard";
}

export function AppFrame({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [publicPage, setPublicPage] = useState<"portfolio" | "login">("portfolio");
  const {
    user,
    loggedIn,
    authChecking,
    login,
    logout,
    navigate,
    guideOpen,
    openGuide,
    closeGuide,
    deleteOrder,
    deleting,
    setDeleteOrder,
    confirmDelete,
    pendingStatus,
    statusUpdating,
    cancelStatusChange,
    confirmStatusChange,
    toast,
  } = useApp();

  if (authChecking) {
    return (
      <main className="login-page">
        <section className="login-card" style={{ textAlign: "center", padding: "48px 32px" }}>
          <span className="spinner" style={{ margin: "0 auto 14px" }} />
          <p style={{ color: "#64748b", fontSize: "13px" }}>
            Memeriksa sesi admin...
          </p>
        </section>
      </main>
    );
  }

  if (!loggedIn) {
    return publicPage === "portfolio" ? (
      <Portfolio onAdmin={() => setPublicPage("login")} />
    ) : (
      <Login onLogin={login} onBack={() => setPublicPage("portfolio")} />
    );
  }

  const page = pageFromPath(pathname);

  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        navigate={navigate}
        onGuide={openGuide}
        onLogout={() => {
          setPublicPage("portfolio");
          logout();
        }}
      />
      <div className="main-area">
        <Header user={user} onGuide={openGuide} />
        <main className="content">{children}</main>
      </div>
      <MobileNav page={page} navigate={navigate} />
      {guideOpen && <GuideModal onClose={closeGuide} />}
      {deleteOrder && (
        <ConfirmModal
          order={deleteOrder}
          loading={deleting}
          onClose={() => {
            if (!deleting) setDeleteOrder(null);
          }}
          onConfirm={confirmDelete}
        />
      )}
      {pendingStatus && (
        <StatusConfirmModal
          pending={pendingStatus}
          loading={statusUpdating}
          onCancel={cancelStatusChange}
          onConfirm={(note) => void confirmStatusChange(note)}
        />
      )}
      {toast && <Toast {...toast} />}
    </div>
  );
}