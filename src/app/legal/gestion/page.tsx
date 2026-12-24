import type { Metadata } from "next";
import {
  Compass,
  Wallet,
  Megaphone,
  BadgeCheck,
  Calculator,
  Vote,
  MessageSquareWarning,
  Users,
} from "lucide-react";
import { LegalPage, Section, Item, Correo, Ir, FECHA_LEGAL } from "../legal-shell";

export const metadata: Metadata = {
  title: "Condiciones de los módulos de gestión — SOPH.IA",
  description:
    "Condiciones de uso de Cartera, Presupuesto, Certificados, Asambleas, Comunicados y PQRS de SOPH.IA: responsabilidades del administrador y de la plataforma.",
};

const fuerte = { color: "var(--ink)" } as const;

export default function GestionLegalPage() {
  return (
    <LegalPage
      eyebrow={`Legal · Versión vigente desde el ${FECHA_LEGAL}`}
      title="Condiciones de los módulos de gestión"
      intro="Cartera, Presupuesto, Certificados, Asambleas, Comunicados y PQRS tocan dinero, asambleas y comunicaciones con residentes. Estas condiciones dicen qué hace SOPH.IA, qué te corresponde a ti como administrador y qué debes verificar antes de actuar. Complementan los Términos y Condiciones."
    >
      <Section number="01" title="Qué es SOPH.IA en estos módulos" icon={Compass}>
        <p>
          SOPH.IA es una plataforma que organiza con inteligencia artificial la información y los documentos de tu gestión.
          No es una entidad financiera, no recibe ni custodia dinero, no es una firma de abogados, de contadores ni de cobranza,
          y no sustituye al revisor fiscal, al contador ni al consejo de administración.
        </p>
        <p>
          Tú eres el responsable de las decisiones que tomes con lo que la plataforma calcula, redacta o registra, y de que
          cumplan la Ley 675 de 2001, el reglamento de propiedad horizontal de tu copropiedad y las demás normas aplicables.
          Los resultados de la IA son borradores: revísalos antes de usarlos (ver <Ir a="/legal/ia">Uso de Inteligencia Artificial</Ir>).
        </p>
      </Section>

      <Section number="02" title="Cartera y recaudo" icon={Wallet}>
        <ul className="space-y-2">
          <Item>
            <strong style={fuerte}>El dinero no pasa por SOPH.IA.</strong> Cada administración usa su propia pasarela o cuenta de
            recaudo (por ejemplo, su comercio en ePayco). Los pagos llegan directamente a esa cuenta; SOPH.IA solo registra y
            concilia lo que la pasarela confirma.
          </Item>
          <Item>
            <strong style={fuerte}>Credenciales:</strong> eres responsable de configurar las claves de tu pasarela, de custodiarlas y
            de revocarlas si se comprometen. SOPH.IA las guarda para operar el recaudo en tu nombre.
          </Item>
          <Item>
            <strong style={fuerte}>Conciliación:</strong> un pago se acredita cuando la pasarela lo confirma. Los pagos en revisión,
            rechazados o con diferencias deben resolverse con tu pasarela; revisa periódicamente los que queden pendientes.
          </Item>
          <Item>
            <strong style={fuerte}>Intereses de mora:</strong> el interés de mora de las expensas tiene un límite legal (Ley 675 de
            2001, artículo 30, ligado al interés bancario corriente certificado y al tope de usura). La tasa que configures es
            tu responsabilidad; verifícala contra la certificación vigente.
          </Item>
          <Item>
            <strong style={fuerte}>Exactitud de los datos:</strong> coeficientes, cuotas, saldos y cobros dependen de lo que registres
            o importes. Revisa los totales antes de cobrar o certificar.
          </Item>
          <Item>
            <strong style={fuerte}>Anulaciones:</strong> corrige errores con anulaciones y ajustes registrados, no borrando
            movimientos, para conservar el rastro.
          </Item>
        </ul>
      </Section>

      <Section number="03" title="Cobranza y comunicaciones a residentes" icon={Megaphone}>
        <ul className="space-y-2">
          <Item>Las cartas de cobro y los comunicados deben ser veraces, respetuosos y basarse en deudas reales y verificadas. No incluyas amenazas, información de terceros ni datos que no necesites.</Item>
          <Item>
            Respeta las reglas sobre el contacto para cobro de obligaciones (por ejemplo, horarios y frecuencia de la Ley 2300 de
            2023, cuando te sea aplicable) y las preferencias del residente.
          </Item>
          <Item>
            Los correos salen con el nombre y la marca de tu administración desde una dirección de SOPH.IA, a los contactos que
            registraste; las respuestas te llegan a ti. Debes tener la base legal o la autorización para escribirles. Cada mensaje dice
            cómo pedir que no lleguen más: el residente te responde y tú retiras su correo del directorio.
          </Item>
          <Item>
            <strong style={fuerte}>Entrega:</strong> la plataforma registra a cuántas direcciones salió cada comunicado, pero no
            confirma que se haya entregado o leído, ni informa los rebotes. Para una notificación que deba poder probarse, usa
            además el medio que exijan la ley o tu reglamento.
          </Item>
          <Item>No uses la plataforma para correo no solicitado ni para fines distintos de la administración de tu copropiedad. Podemos limitar o suspender envíos que afecten la entrega de correo de otros clientes.</Item>
        </ul>
      </Section>

      <Section number="04" title="Certificados y paz y salvo" icon={BadgeCheck}>
        <ul className="space-y-2">
          <Item>Un certificado refleja el estado de la unidad <strong style={fuerte}>en el momento de emitirlo</strong> y no cubre lo que se cause después, aunque siga dentro de su vigencia.</Item>
          <Item>Si la unidad tiene cobros en Cartera, el paz y salvo no se emite cuando hay valores vencidos y se guarda el saldo verificado. Si no los tiene, la plataforma no puede verificar nada: tú declaras que la unidad está al día y queda registrado como declaración tuya.</Item>
          <Item>Eres responsable de emitir solo certificados verdaderos. Un paz y salvo con saldo pendiente no debe emitirse; si te equivocas, revócalo: la revocación es definitiva y queda con motivo y fecha.</Item>
          <Item>La verificación pública por código o QR confirma que el certificado existe y está vigente; muestra datos mínimos y no reemplaza la verificación directa con la administración.</Item>
        </ul>
      </Section>

      <Section number="05" title="Presupuesto" icon={Calculator}>
        <p>
          El módulo ayuda a planear y a seguir la ejecución del presupuesto y el fondo de imprevistos. No es un sistema contable
          (NIIF) ni sustituye los libros, los estados financieros ni el dictamen del revisor fiscal o del contador. El presupuesto
          lo aprueba la asamblea: la plataforma solo registra lo que le indiques.
        </p>
      </Section>

      <Section number="06" title="Asambleas" icon={Vote}>
        <ul className="space-y-2">
          <Item>
            <strong style={fuerte}>Qué hace el módulo:</strong> prepara la convocatoria, la envía por correo o la deja lista para imprimir,
            y calcula fechas de referencia: la antelación de la convocatoria, la segunda convocatoria, la publicación del acta y la
            ventana de impugnación (Ley 675 de 2001, artículos 39, 41, 47 y 49).
          </Item>
          <Item>
            <strong style={fuerte}>Qué no hace:</strong> no ofrece votación electrónica, no registra asistencia ni poderes, y no calcula
            quórum ni mayorías. Verificarlos y dejarlos en el acta es responsabilidad de quien preside la asamblea y de la administración.
          </Item>
          <Item>
            <strong style={fuerte}>La asamblea la rige la ley y tu reglamento.</strong> Las fechas son una ayuda: si tu reglamento fija
            otros plazos, mandan los del reglamento. Convocar a cada propietario en su última dirección registrada, adjuntar la relación
            de quienes adeudan expensas (artículo 39, parágrafo 2) y conservar la prueba del envío te corresponde a ti.
          </Item>
          <Item>
            <strong style={fuerte}>Reuniones virtuales o mixtas:</strong> convócalas solo cuando la ley y tu reglamento lo permitan, y
            guarda prueba de quién participó y qué se decidió. La reunión ocurre en la herramienta que tú elijas, por fuera de SOPH.IA.
          </Item>
          <Item>
            <strong style={fuerte}>El acta:</strong> si la redactas con IA, es un borrador. El acta oficial la firman y responden por ella
            las personas que la ley señala. Revísala antes de firmarla.
          </Item>
        </ul>
      </Section>

      <Section number="07" title="PQRS y sanciones" icon={MessageSquareWarning}>
        <ul className="space-y-2">
          <Item>Las peticiones, quejas, reclamos y sugerencias que radiquen los residentes quedan en tu bandeja y te avisamos por correo. La plataforma te muestra un plazo de respuesta de referencia (15 días hábiles con los festivos de Colombia, el término general de la Ley 1755 de 2015); responder a tiempo es tu responsabilidad.</Item>
          <Item>El asistente del reglamento del portal contesta con IA a partir de los documentos que cargaste y puede equivocarse u omitir algo. No reemplaza tu respuesta: el residente ve ese aviso.</Item>
          <Item>
            Las sanciones por incumplimiento de obligaciones no pecuniarias solo pueden imponerlas el órgano competente, con debido proceso
            (comunicación de los hechos, oportunidad de descargos y decisión motivada; Ley 675 de 2001, artículo 59, y el artículo 29 de la
            Constitución). La plataforma no tiene un módulo sancionatorio: no decide, no impone ni tramita sanciones.
          </Item>
        </ul>
      </Section>

      <Section number="08" title="Datos de los residentes" icon={Users}>
        <p>
          Los datos de residentes, propietarios y terceros que cargues en estos módulos los tratamos como encargados por tu cuenta,
          según el <Ir a="/legal/encargado">Acuerdo de Encargado del Tratamiento</Ir>. Los residentes pueden ejercer sus derechos
          ante ti o ante nosotros (<Correo />), conforme a la <Ir a="/legal/habeas-data">Política de Habeas Data</Ir>.
        </p>
      </Section>
    </LegalPage>
  );
}
