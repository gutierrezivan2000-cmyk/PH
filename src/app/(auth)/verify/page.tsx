"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AvisoDeAcceso, CampoDeClave } from "@/components/auth/Campos";
import { claveRecordada, olvidarClave } from "@/components/auth/registro-en-curso";

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyContent />
    </Suspense>
  );
}

function VerifyContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const email = searchParams.get("email") || "";
  const emailFailed = searchParams.get("sent") === "0";
  // La cuenta ya existía sin verificar: el código nuevo es el que vale, y la contraseña que se escriba aquí la reemplaza.
  const cuentaPrevia = searchParams.get("pw") === "previa";

  const [password, setPassword] = useState(() => claveRecordada(email));
  const [claveDelRegistro] = useState(() => claveRecordada(email).length >= 8);
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [willAutoLogin, setWillAutoLogin] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Auto-focus first input
  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  // Cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);
    setError("");

    // Auto-advance to next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all digits filled and the password is ready
    if (newCode.every((d) => d !== "") && newCode.join("").length === 6 && password.length >= 8) {
      handleVerify(newCode.join(""));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      const newCode = pasted.split("");
      setCode(newCode);
      inputRefs.current[5]?.focus();
      if (password.length >= 8) handleVerify(pasted);
      else setError("Escribe primero la contraseña para entrar (mínimo 8 caracteres).");
    }
  };

  const handleVerify = async (codeStr: string) => {
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: codeStr, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "No pudimos verificar el código.");
        setCode(["", "", "", "", "", ""]);
        inputRefs.current[0]?.focus();
        setLoading(false);
        return;
      }

      // Entra con la contraseña que se acaba de fijar (no se guarda en el navegador).
      olvidarClave();
      setWillAutoLogin(true);
      setSuccess(true);

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (result?.ok) {
        window.location.href = "/dashboard";
        return;
      }
      setWillAutoLogin(false);

      // Redirect to login after a short delay
      setTimeout(() => router.push("/login"), 2000);
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError("");

    try {
      const res = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "No pudimos enviar otro código.");
      } else {
        setCooldown(60);
      }
    } catch {
      setError("No hay conexión. Inténtalo de nuevo.");
    } finally {
      setResending(false);
    }
  };

  if (success) {
    return (
      <>
        <h1>Listo, tu cuenta quedó verificada</h1>
        <p className="ac-sub" role="status">{willAutoLogin ? "Entrando a tu panel…" : "Te llevamos a la entrada…"}</p>
      </>
    );
  }

  return (
    <>
      <h1>Revisa tu correo</h1>
      <p className="ac-sub">Enviamos un código de 6 dígitos a <b>{email}</b>. Si no aparece, mira en correo no deseado.</p>

      {cuentaPrevia && (
        <AvisoDeAcceso tipo="nota">Ya había una cuenta sin verificar con este correo. Te enviamos un código nuevo y la contraseña de ahora será la de tu cuenta.</AvisoDeAcceso>
      )}
      {emailFailed && (
        <AvisoDeAcceso tipo="nota">No pudimos enviar el correo con el código. Usa «Enviar otro código» en unos segundos o escríbenos a soporte@sophiagrouph.com.</AvisoDeAcceso>
      )}
      {error && <AvisoDeAcceso>{error}</AvisoDeAcceso>}

      {/* La contraseña la fija quien verifica el código. Si viene del registro ya está en memoria y no se pide otra vez. */}
      {!claveDelRegistro && (
        <CampoDeClave etiqueta="Contraseña para entrar (mínimo 8 caracteres)" autoComplete="new-password" minLength={8} disabled={loading}
          value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
      )}

      <fieldset className="ac-codigo" onPaste={handlePaste}>
        <legend>Código</legend>
        {code.map((digit, i) => (
          <input
            key={i}
            ref={(el) => { inputRefs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Dígito ${i + 1} de 6`}
            maxLength={1}
            value={digit}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            disabled={loading}
          />
        ))}
      </fieldset>

      <button type="button" className="ac-btn" onClick={() => handleVerify(code.join(""))} disabled={loading || password.length < 8 || code.join("").length !== 6}>
        {loading ? <><Loader2 className="ac-gira" aria-hidden="true" focusable="false" /> Verificando…</> : "Verificar y entrar"}
      </button>

      <p className="ac-pie">
        ¿No te llegó?{" "}
        <button type="button" className="ac-enlace" onClick={handleResend} disabled={resending || cooldown > 0}>
          {resending ? "Enviando…" : cooldown > 0 ? `Podrás pedir otro en ${cooldown} s` : "Enviar otro código"}
        </button>
      </p>
      <p className="ac-legal"><Link href="/login">Volver a entrar</Link></p>
    </>
  );
}
