import { Outlet, useLocation } from "react-router-dom";
import { useApp } from "@/components/app-provider";
import { Sidebar, MobileNav, Header } from "@/components/layout/nav";
import { GuideModal } from "@/components/overlays/guide-modal";
import { ConfirmModal } from "@/components/overlays/confirm-modal";
import { StatusConfirmModal } from "@/components/overlays/status-confirm-modal";
import { Toast } from "@/components/overlays/toast";
import type { Page } from "@/lib/types";

function pageFromPath(pathname: string): Page {
  if (pathname === "/admin" || pathname === "/admin/") return "dashboard";
  if (pathname === "/admin/orders/new") return "add";
  if (pathname.startsWith("/admin/orders/")) return "detail";
  if (pathname.startsWith("/admin/orders")) return "orders";
  if (pathname.startsWith("/admin/customers/")) return "customerDetail";
  if (pathname.startsWith("/admin/customers")) return "customers";
  if (pathname.startsWith("/admin/finance")) return "finance";
  if (pathname.startsWith("/admin/ai")) return "ai";
  if (pathname.startsWith("/admin/queue")) return "queue";
  if (pathname.startsWith("/admin/settings")) return "settings";
  if (pathname.startsWith("/admin/portfolio")) return "portfolio";
  return "dashboard";
}

export function AdminShell() {
  const { pathname } = useLocation();
  const {
    user,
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

  const page = pageFromPath(pathname);

  return (
    <div className="app-shell">
      <Sidebar page={page} navigate={navigate} onGuide={openGuide} onLogout={() => void logout()} />
      <div className="main-area">
        <Header user={user} onGuide={openGuide} />
        <main className="content">
          <Outlet />
        </main>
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