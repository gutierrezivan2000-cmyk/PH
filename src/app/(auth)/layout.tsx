import Image from "next/image";
import Link from "next/link";
import { MarcaS } from "@/components/kit/MarcaS";
import portada from "@/components/landing/img/portada.webp";
import "./acceso.css";

/** Marco común de entrar, crear cuenta, verificar y recuperar la contraseña: la foto a un lado y el formulario al otro. */
export default function LayoutDeAcceso({ children }: { children: React.ReactNode }) {
  return (
    <div className="ac">
      <aside className="ac-foto">
        <Image src={portada} alt="" fill priority placeholder="blur" sizes="(max-width: 1000px) 100vw, 55vw" />
        <Link href="/" className="ac-marca" aria-label="SOPH.IA, página principal"><MarcaS tam={40} /><span>SOPH<i>.</i>IA</span></Link>
        <p>Administra tu edificio sin vivir para él.</p>
      </aside>
      <main className="ac-form"><div>{children}</div></main>
    </div>
  );
}
