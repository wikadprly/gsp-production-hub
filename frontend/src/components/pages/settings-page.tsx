import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app-provider";
import { authApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { Field } from "@/components/ui/field";

export function SettingsPage() {
  const { user, notify, logout } = useApp();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [profilePassword, setProfilePassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const submitProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profilePassword) {
      notify("Masukkan kata sandi saat ini untuk konfirmasi.", "error");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await authApi.updateProfile({
        name: name.trim(),
        email: email.trim(),
        currentPassword: profilePassword,
      });
      notify("Profil admin berhasil diperbarui.");
      // refresh session user by reloading app state via hard reload-safe path
      window.location.reload();
      void updated;
    } catch (err) {
      notify(extractApiError(err, "Gagal memperbarui profil."), "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify("Kata sandi baru minimal 8 karakter.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      notify("Konfirmasi kata sandi baru tidak sama.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      notify("Kata sandi berhasil diubah. Silakan login kembali.", "success");
      await logout();
    } catch (err) {
      notify(extractApiError(err, "Gagal mengubah kata sandi."), "error");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>Pengaturan Admin</h1>
          <p>Kelola profil akun dan keamanan kata sandi.</p>
        </div>
      </div>

      <section className="panel" style={{ padding: 20, marginBottom: 16 }}>
        <div className="card-heading" style={{ marginBottom: 12 }}>
          <div><h2>Profil</h2><p>Ubah nama/email admin. Perlu konfirmasi kata sandi saat ini.</p></div>
        </div>
        <form onSubmit={submitProfile} className="form-grid">
          <Field label="Nama">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} required />
          </Field>
          <Field label="Kata sandi saat ini (konfirmasi)">
            <input type="password" value={profilePassword} onChange={(e) => setProfilePassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="primary-btn" disabled={savingProfile}>{savingProfile ? "Menyimpan..." : "Simpan Profil"}</button>
          </div>
        </form>
      </section>

      <section className="panel" style={{ padding: 20 }}>
        <div className="card-heading" style={{ marginBottom: 12 }}>
          <div><h2>Ganti Kata Sandi</h2><p>Setelah berhasil, Anda akan diminta login kembali.</p></div>
        </div>
        <form onSubmit={submitPassword} className="form-grid">
          <Field label="Kata sandi saat ini">
            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <Field label="Kata sandi baru">
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label="Konfirmasi kata sandi baru">
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
          </Field>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="primary-btn" disabled={savingPassword}>{savingPassword ? "Menyimpan..." : "Ubah Kata Sandi"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
