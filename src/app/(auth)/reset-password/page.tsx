"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AvisoDeAcceso, CampoDeClave } from "@/components/auth/Campos";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetContent />
    </Suspense>
  );
}

function ResetContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") || "";
  const email = searchParams.get("email") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const invalidLink = !token || !email;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No pudimos restablecer la contraseña.");
      } else {
        setDone(true);
        setTimeout(() => router.push("/login"), 2500);
      }
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  if (invalidLink) {
    return (
      <>
        <h1>Este enlace ya no sirve</h1>
        <p className="ac-sub">Está incompleto o venció. Pide uno nuevo y ábrelo antes de 30 minutos.</p>
        <Link href="/forgot-password" className="ac-btn">Pedir otro enlace</Link>
      </>
    );
  }
  if (done) {
    return (
      <>
        <h1>Contraseña actualizada</h1>
        <p className="ac-sub" role="status">Te llevamos a la entrada en un momento.</p>
        <Link href="/login" className="ac-btn">Entrar ahora</Link>
      </>
    );
  }
  return (
    <>
      <h1>Crea tu contraseña nueva</h1>
      <p className="ac-sub">Es para la cuenta <b>{email}</b>.</p>
      {error && <AvisoDeAcceso>{error}</AvisoDeAcceso>}
      <form onSubmit={submit}>
        <CampoDeClave etiqueta="Contraseña nueva (mínimo 8 caracteres)" autoComplete="new-password" required minLength={8} autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        <CampoDeClave etiqueta="Escríbela otra vez" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <button type="submit" className="ac-btn" disabled={loading}>
          {loading ? <><Loader2 className="ac-gira" aria-hidden="true" focusable="false" /> Guardando…</> : "Guardar contraseña"}
        </button>
      </form>
    </>
  );
}
