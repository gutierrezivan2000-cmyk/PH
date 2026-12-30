import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Edificio } from "@/components/landing/Edificio";
import { PedirDemo } from "@/components/landing/PedirDemo";
import { PREGUNTAS } from "@/components/landing/datos";
import portada from "@/components/landing/img/portada.webp";
import { AGENTES, BandaDeEquipo, type AgenteId } from "@/components/kit/Sigilo";
import { MarcaS } from "@/components/kit/MarcaS";
import { ENTRENAMIENTOS } from "@/lib/agentes/entrenamiento";
import { AGENTS, AGENT_IDS } from "@/lib/agents";
import { DOCUMENTOS_LEGALES, EMPRESA } from "@/lib/legal/empresa";
import { PLANES_PUBLICOS, PRUEBA_PUBLICA, enPesos } from "@/lib/planes-publicos";
import "./landing.css";

const REGISTRO = "/login?mode=register";
/** Solo si está configurado: nunca un número de relleno. */
const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT_URL;

export const metadata: Metadata = { alternates: { canonical: "/" } };

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "SOPH.IA",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "es-CO",
      description: "Plataforma con seis agentes de inteligencia artificial para administradores de propiedad horizontal en Colombia.",
      offers: PLANES_PUBLICOS.map((p) => ({ "@type": "Offer", name: `Plan ${p.nombre}`, price: p.cop, priceCurrency: "COP" })),
    },
    {
      "@type": "FAQPage",
      mainEntity: PREGUNTAS.map((q) => ({ "@type": "Question", name: q.p, acceptedAnswer: { "@type": "Answer", text: q.r } })),
    },
  ],
};

export default function Inicio() {
  return (
    <div className="lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <a className="lp-saltar" href="#contenido">Ir al contenido</a>

      <header className="lp-nav">
        <Link href="/" className="lp-marca" aria-label="SOPH.IA, inicio"><MarcaS tam={36} /><span>SOPH<i>.</i>IA</span></Link>
        <nav aria-label="Secciones">
          <a href="#agentes">Agentes</a>
          <a href="#actas">Actas e informes</a>
          <a href="#que-hace">Todo lo demás</a>
          <a href="#planes">Planes</a>
        </nav>
        <div className="lp-nav-a">
          <Link href="/login" className="lp-entrar">Entrar</Link>
          <Link href={REGISTRO} className="lp-btn lp-luz lp-ch">Probar gratis</Link>
        </div>
      </header>

      <main id="contenido">
        <section className="lp-hero">
          <Image className="lp-hero-img" src={portada} alt="Dos torres de apartamentos en ladrillo, de noche, con algunas ventanas encendidas" fill priority placeholder="blur" sizes="100vw" />
          <div className="lp-ancho">
            <h1>El acta y el informe, listos. Y un equipo que sabe de copropiedad.</h1>
            <p className="lp-lead">
              Graba la reunión y recibe el acta. Sube los soportes del mes y sale el informe de gestión. Para todo lo demás, seis agentes
              de IA responden con la Ley 675 y los datos de tu edificio.
            </p>
            <div className="lp-acc">
              <Link href={REGISTRO} className="lp-btn lp-luz">Probar {PRUEBA_PUBLICA.dias} días gratis</Link>
              <a href="#agentes" className="lp-btn lp-borde">Conocer a los agentes</a>
            </div>
            <p className="lp-nota">Sin tarjeta y sin cobros automáticos.</p>
          </div>
        </section>

        <section className="lp-equipo" id="agentes" aria-labelledby="lp-ag-t">
          <div className="lp-ancho">
            <h2 id="lp-ag-t">Seis agentes que llegan sabiendo el oficio</h2>
            <p>Traen sus guías de trabajo para propiedad horizontal en Colombia, con las fuentes a la vista. Están incluidos en todos los planes.</p>
            <BandaDeEquipo />
            <ul className="lp-agentes">
              {AGENT_IDS.map((id) => (
                <li key={id}>
                  <h3>{AGENTES[id as AgenteId].nombre}</h3>
                  <p>{AGENTS[id].description}</p>
                  <details>
                    <summary>Qué sabe</summary>
                    <ul>{ENTRENAMIENTOS[id].guias.map((g) => <li key={g.titulo}>{g.titulo}</li>)}</ul>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-sec lp-demo" aria-labelledby="lp-demo-t">
          <div className="lp-ancho lp-dos">
            <div>
              <h2 id="lp-demo-t">Escribe lo que necesitas. Responde quien sabe.</h2>
              <p>
                Un solo cuadro para todo. Según lo que pidas contesta el especialista del tema, con la norma en la que se apoya y los datos
                de tu copropiedad.
              </p>
              <p>Entrega archivos en Word, Excel o PDF, y entiende fotos, documentos y notas de voz.</p>
            </div>
            <PedirDemo />
          </div>
        </section>

        <section className="lp-sec lp-clara" id="actas" aria-labelledby="lp-reu-t">
          <div className="lp-ancho lp-reu">
            <h2 id="lp-reu-t">Del audio de la asamblea al acta firmada</h2>
            <ol>
              <li><b>Graba o sube el audio.</b> Desde el celular o el computador, hasta ocho horas seguidas. Si se corta la conexión, no se pierde lo grabado.</li>
              <li><b>Lee quién dijo qué.</b> Transcripción completa con las voces separadas. Toca una frase y escuchas ese momento.</li>
              <li><b>Revisa y firma.</b> El acta sale con asistentes, votaciones, decisiones y compromisos. Lo que no se dijo en la reunión queda marcado como pendiente, no inventado.</li>
            </ol>
          </div>
          <div className="lp-ancho lp-reu lp-inf">
            <h2>De los soportes del mes al informe de gestión</h2>
            <ol>
              <li><b>Sube lo que tengas.</b> Facturas, fotos, hojas de cálculo, documentos y notas de voz del mes.</li>
              <li><b>Recibe el informe y su presentación.</b> Con lo que se hizo, lo que se gastó y lo que queda pendiente, para el consejo o la asamblea.</li>
              <li><b>Pide los cambios con tus palabras.</b> «Quita la parte del ascensor y agrega el cuadro de gastos». Lo descargas en PDF y PowerPoint.</li>
            </ol>
          </div>
        </section>

        <section className="lp-noche" id="que-hace" aria-labelledby="lp-que-t">
          <div className="lp-ancho">
            <h2 id="lp-que-t">Y todo lo demás del edificio, en el mismo sitio.</h2>
            <Edificio />
          </div>
        </section>

        <section className="lp-sec" id="planes" aria-labelledby="lp-pl-t">
          <div className="lp-ancho">
            <div className="lp-cab">
              <h2 id="lp-pl-t">Planes en pesos, mes a mes</h2>
              <p>
                Empieza con {PRUEBA_PUBLICA.dias} días gratis de todo: {PRUEBA_PUBLICA.documentos} generaciones de documentos y{" "}
                {PRUEBA_PUBLICA.horasDeReunion} horas de reuniones, sin tarjeta.
              </p>
            </div>
            <div className="lp-planes">
              {PLANES_PUBLICOS.map((p) => (
                <article key={p.id} data-rec={p.recomendado || undefined} aria-labelledby={`lp-${p.id}`}>
                  {p.recomendado && <p className="lp-rec">El más completo para crecer</p>}
                  <h3 id={`lp-${p.id}`}>{p.nombre}</h3>
                  <p className="lp-para">{p.para}</p>
                  <p className="lp-precio"><b>{enPesos(p.cop)}</b> al mes</p>
                  <ul>{p.incluye.map((x) => <li key={x}>{x}</li>)}</ul>
                  <Link href={REGISTRO} className={`lp-btn ${p.recomendado ? "lp-luz" : "lp-linea"}`}>Empezar con {p.nombre}</Link>
                </article>
              ))}
            </div>
            <p className="lp-pago">Pagas con tarjeta, PSE o efectivo a través de ePayco. Cada pago cubre un mes y no hay permanencia.</p>
          </div>
        </section>

        <section className="lp-sec lp-clara" id="preguntas" aria-labelledby="lp-pr-t">
          <div className="lp-ancho lp-faq">
            <h2 id="lp-pr-t">Lo que suelen preguntar</h2>
            <div>
              {PREGUNTAS.map((q) => (
                <details key={q.p}>
                  <summary>{q.p}</summary>
                  <p>{q.r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-noche lp-final" aria-labelledby="lp-fin-t">
          <div className="lp-ancho">
            <h2 id="lp-fin-t">Esta noche puedes apagar la luz temprano.</h2>
            <div className="lp-acc">
              <Link href={REGISTRO} className="lp-btn lp-luz">Probar {PRUEBA_PUBLICA.dias} días gratis</Link>
              {WHATSAPP ? (
                <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="lp-btn lp-borde">Hablar por WhatsApp</a>
              ) : (
                <a href={`mailto:${EMPRESA.correoLegal}`} className="lp-btn lp-borde">Escríbenos</a>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-pie">
        <div className="lp-ancho">
          <div className="lp-pie-m">
            <span className="lp-marca"><MarcaS tam={32} /><span>SOPH<i>.</i>IA</span></span>
            <p>Para administradores de propiedad horizontal en Colombia.</p>
            {(EMPRESA.razonSocial || EMPRESA.nit || EMPRESA.domicilio) && (
              <p>{[EMPRESA.razonSocial, EMPRESA.nit && `NIT ${EMPRESA.nit}`, EMPRESA.domicilio].filter(Boolean).join(" · ")}</p>
            )}
            <p><a href={`mailto:${EMPRESA.correoLegal}`}>{EMPRESA.correoLegal}</a></p>
          </div>
          <nav aria-label="Producto">
            <a href="#agentes">Agentes</a>
            <a href="#actas">Actas e informes</a>
            <a href="#planes">Planes</a>
            <Link href="/demo">Documentos de ejemplo</Link>
            <Link href="/portal">Soy residente</Link>
          </nav>
          <nav aria-label="Legal">
            {DOCUMENTOS_LEGALES.map((d) => <Link key={d.ruta} href={d.ruta}>{d.titulo}</Link>)}
            <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">Superintendencia de Industria y Comercio</a>
          </nav>
          <p className="lp-aviso">
            SOPH.IA es una herramienta de apoyo con inteligencia artificial y puede equivocarse. No presta asesoría jurídica ni contable.
          </p>
        </div>
      </footer>
    </div>
  );
}
