import { useState, type FormEvent } from "react";
import { Field } from "@/components/ui/field";

export function Login({
  onLogin,
  onBack,
}: {
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onBack?: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await onLogin(email.trim(), password);
    if (!result.ok) {
      setError(result.error || "Email atau kata sandi salah. Periksa kembali data Anda.");
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-decoration one" />
      <div className="login-decoration two" />
      <section className="login-card">
        {onBack && (
          <button type="button" className="ghost-btn" onClick={onBack} style={{ marginBottom: 12, alignSelf: "flex-start" }}>
            &larr; Kembali ke website
          </button>
        )}
        <div className="login-brand">
          <img className="brand-logo" src="/logo-gsp.jpg" alt="Logo GSP Apparel" />
          <h1>GSP Admin</h1>
          <p>Khusus admin untuk mengelola pesanan & produksi.</p>
        </div>
        <form onSubmit={submit}>
          <div className="login-heading">
            <h2>Masuk Admin</h2>
            <p>Gunakan akun admin untuk membuka dashboard.</p>
          </div>
          {error && (
            <div className="login-error">
              <span>!</span>
              {error}
            </div>
          )}
          <Field label="Email">
            <input
              type="email"
              autoComplete="email"
              placeholder="nama@email.com"
              value={email}
              disabled={submitting}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
            />
          </Field>
          <Field label="Kata sandi">
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              value={password}
              disabled={submitting}
              onChange={(e) => {
                setPassword(e.target.value);
                setError("");
              }}
            />
          </Field>
          <button className="primary-btn login-btn" disabled={submitting}>
            {submitting ? "Memverifikasi..." : "Masuk"} <span>→</span>
          </button>
        </form>
      </section>
      <p className="login-footer">GSP Apparel · Semarang</p>
    </main>
  );
}