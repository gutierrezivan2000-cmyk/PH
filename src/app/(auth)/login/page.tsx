"use client";

import { useRef, useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { AvisoDeAcceso, CampoDeAcceso, CampoDeClave } from "@/components/auth/Campos";
import { recordarClave } from "@/components/auth/registro-en-curso";
import { destinoSeguro } from "@/lib/destino-seguro";
import { CaptchaTurnstile, type ManejadorCaptcha } from "@/components/auth/CaptchaTurnstile";
import { siteKeyTurnstile } from "@/lib/turnstile-cliente";

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
// Cloudflare Turnstile en el registro: solo si hay llave pública. Sin ella la pantalla se comporta como siempre.
const SITE_KEY_CAPTCHA = siteKeyTurnstile();

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = destinoSeguro(searchParams.get("callbackUrl"));
  const errorParam = searchParams.get("error");

  // Landing CTAs link to /login?mode=register so "Empezar gratis" opens the
  // signup form directly instead of the login form.
  const [mode, setMode] = useState<"login" | "register">(
    searchParams.get("mode") === "register" ? "register" : "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    errorParam === "CredentialsSignin" ? "El correo o la contraseña no coinciden." : ""
  );
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captcha = useRef<ManejadorCaptcha>(null);
  // Solo el registro lleva captcha (y solo si hay llave pública): el inicio de sesión no cambia.
  const captchaActivo = SITE_KEY_CAPTCHA !== "" && mode === "register";

  const handleCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (mode === "register" && !acepta) {
      setError("Para crear tu cuenta debes aceptar los Términos y la Política de Privacidad.");
      return;
    }
    if (captchaActivo && !captchaToken) {
      setError("Completa la verificación de seguridad para continuar.");
      return;
    }
    setLoading(true);

    try {
      if (mode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            captchaActivo ? { email, password, name, acepta, captchaToken } : { email, password, name, acepta }
          ),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "No pudimos crear la cuenta. Inténtalo de nuevo.");
          // El token de Turnstile sirve una sola vez: el intento ya lo gastó, hay que pedir otro.
          captcha.current?.reiniciar();
          setLoading(false);
          return;
        }
        // La contraseña no viaja en la URL ni se guarda en el navegador: pasa en memoria a la pantalla de verificación, que la fija
        // junto con el código. Por eso se navega sin recargar; si la persona recarga, allá se le vuelve a pedir.
        recordarClave(email, password);
        const params = new URLSearchParams({ email });
        if (data.emailSent === false) params.set("sent", "0");
        if (data.passwordUnchanged) params.set("pw", "previa");
        router.push(`/verify?${params.toString()}`);
        return;
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(result.error === "CredentialsSignin" ? "El correo o la contraseña no coinciden." : result.error);
        setLoading(false);
      } else {
        window.location.href = callbackUrl;
      }
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
      captcha.current?.reiniciar();
      setLoading(false);
    }
  };

  const registro = mode === "register";
  const cambiar = (m: "login" | "register") => { setMode(m); setError(""); };

  return (
    <>
      <h1>{registro ? "Crea tu cuenta" : "Entra a tu panel"}</h1>
      <p className="ac-sub">{registro ? "Siete días gratis con todo incluido. No pedimos tarjeta." : "Tus copropiedades te están esperando."}</p>

      {error && <AvisoDeAcceso>{error}</AvisoDeAcceso>}

      {IS_DEMO && (
        <>
          <button type="button" className="ac-btn" onClick={() => signIn("demo", { callbackUrl })}>
            Entrar al demo <ArrowRight aria-hidden="true" focusable="false" />
          </button>
          <div className="ac-o">o</div>
        </>
      )}

      <button type="button" className="ac-btn ac-sec" onClick={() => signIn("google", { callbackUrl })}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
        Continuar con Google
      </button>

      {!IS_DEMO && (
        <>
          <div className="ac-o">o con tu correo</div>
          <form onSubmit={handleCredentials}>
            {registro && (
              <CampoDeAcceso etiqueta="Nombre completo" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <CampoDeAcceso etiqueta="Correo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <CampoDeClave
              etiqueta={registro ? "Contraseña (mínimo 8 caracteres)" : "Contraseña"}
              autoComplete={registro ? "new-password" : "current-password"}
              required
              minLength={registro ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {registro && (
              <label className="ac-acepta">
                <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
                <span>
                  He leído y acepto los <Link href="/legal/terminos" target="_blank">Términos y Condiciones</Link>, la{" "}
                  <Link href="/legal/privacidad" target="_blank">Política de Privacidad</Link> y autorizo el tratamiento de mis datos
                  personales según la <Link href="/legal/habeas-data" target="_blank">Política de Habeas Data</Link>.
                </span>
              </label>
            )}

            {captchaActivo && <CaptchaTurnstile ref={captcha} siteKey={SITE_KEY_CAPTCHA} onToken={setCaptchaToken} />}

            {!registro && <p className="ac-fila"><Link href="/forgot-password">Olvidé mi contraseña</Link></p>}

            <button type="submit" className="ac-btn" disabled={loading || (captchaActivo && !captchaToken)}>
              {loading ? <><Loader2 className="ac-gira" aria-hidden="true" focusable="false" /> Un momento…</> : registro ? "Crear cuenta" : "Entrar"}
            </button>
          </form>

          <p className="ac-pie">
            {registro ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? "}
            <button type="button" className="ac-enlace" onClick={() => cambiar(registro ? "login" : "register")}>
              {registro ? "Entrar" : "Pruébala 7 días gratis"}
            </button>
          </p>
        </>
      )}

      <p className="ac-legal">
        Al continuar con Google o entrar, aceptas los <Link href="/legal/terminos">Términos</Link>, la{" "}
        <Link href="/legal/privacidad">Política de Privacidad</Link> y la <Link href="/legal/habeas-data">Política de Habeas Data</Link>.
      </p>
    </>
  );
}
