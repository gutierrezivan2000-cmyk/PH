"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AvisoDeAcceso, CampoDeAcceso } from "@/components/auth/Campos";
import { CaptchaTurnstile, type ManejadorCaptcha } from "@/components/auth/CaptchaTurnstile";
import { siteKeyTurnstile } from "@/lib/turnstile-cliente";

// Cloudflare Turnstile: solo si hay llave pública. Sin ella la pantalla se comporta como siempre.
const SITE_KEY_CAPTCHA = siteKeyTurnstile();
const CAPTCHA_ACTIVO = SITE_KEY_CAPTCHA !== "";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captcha = useRef<ManejadorCaptcha>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (CAPTCHA_ACTIVO && !captchaToken) {
      setError("Completa la verificación de seguridad para continuar.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(CAPTCHA_ACTIVO ? { email, captchaToken } : { email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "No pudimos procesar la solicitud. Intenta de nuevo.");
        // El token de Turnstile sirve una sola vez: el intento ya lo gastó, hay que pedir otro.
        captcha.current?.reiniciar();
      } else {
        setSent(true);
      }
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
      captcha.current?.reiniciar();
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <>
        <h1>Revisa tu correo</h1>
        <p className="ac-sub">
          Si existe una cuenta con <b>{email}</b>, te enviamos un enlace para crear una contraseña nueva. Vence en 30 minutos.
        </p>
        <Link href="/login" className="ac-btn ac-sec">Volver a entrar</Link>
      </>
    );
  }

  return (
    <>
      <h1>Recupera tu contraseña</h1>
      <p className="ac-sub">Escribe el correo de tu cuenta y te enviamos un enlace para crear una nueva.</p>
      {error && <AvisoDeAcceso>{error}</AvisoDeAcceso>}
      <form onSubmit={submit}>
        <CampoDeAcceso etiqueta="Correo" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        {CAPTCHA_ACTIVO && <CaptchaTurnstile ref={captcha} siteKey={SITE_KEY_CAPTCHA} onToken={setCaptchaToken} />}
        <button type="submit" className="ac-btn" disabled={loading || (CAPTCHA_ACTIVO && !captchaToken)}>
          {loading ? <><Loader2 className="ac-gira" aria-hidden="true" focusable="false" /> Enviando…</> : "Enviar enlace"}
        </button>
      </form>
      <p className="ac-pie"><Link href="/login">Volver a entrar</Link></p>
    </>
  );
}
