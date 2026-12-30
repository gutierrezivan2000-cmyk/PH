import type { Metadata } from "next";
import "@/components/kit/fuentes";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";
import "./material.css";

const DESCRIPCION =
  "Actas, informes, cartera, PQRS y vencimientos de tu copropiedad, con seis agentes de IA que conocen la Ley 675. Prueba 7 días gratis, sin tarjeta.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://management.sophiagrouph.com"),
  title: { default: "SOPH.IA: administra tu copropiedad con agentes de IA", template: "%s | SOPH.IA" },
  description: DESCRIPCION,
  applicationName: "SOPH.IA",
  openGraph: {
    title: "Administra tu edificio sin vivir para él",
    description: DESCRIPCION,
    type: "website",
    locale: "es_CO",
    siteName: "SOPH.IA",
  },
  twitter: { card: "summary_large_image", title: "Administra tu edificio sin vivir para él", description: DESCRIPCION },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full" data-paleta="calma" suppressHydrationWarning>
      <head>
        {/* Anti-parpadeo: corre ANTES de pintar, así la primera imagen ya sale
            en el tema correcto en vez de destellar en oscuro y saltar a claro.
            Duplica a propósito la lógica de ThemeProvider porque ese componente
            solo se ejecuta después de hidratar. Solo se mira si el dispositivo
            pide CLARO: cualquier otra cosa cae a oscuro. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var el=document.documentElement;var t=null;try{t=localStorage.getItem("sophia-theme")}catch(e){}if(t!=="light"&&t!=="dark"&&t!=="auto")t="auto";var r=t==="auto"?(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):t;el.dataset.theme=r;el.classList.toggle("dark",r==="dark");el.style.colorScheme=r}catch(e){document.documentElement.dataset.theme="dark";document.documentElement.classList.add("dark")}})()`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
