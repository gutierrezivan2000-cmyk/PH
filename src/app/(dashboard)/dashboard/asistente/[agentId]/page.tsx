"use client";

import { useParams } from "next/navigation";
import { ChatDeAgente } from "@/components/agents/chat/ChatDeAgente";
import { Header } from "@/components/dashboard/Header";
import { Boton, ErrorCarga, Pagina, Pieza } from "@/components/kit";
import { isValidAgentId } from "@/lib/agents";

/** El chat con un agente. Todo lo que hace está en components/agents/chat. */
export default function AgentPage() {
  const { agentId } = useParams<{ agentId: string }>();
  if (isValidAgentId(agentId)) return <ChatDeAgente key={agentId} agente={agentId} />;
  return (
    <>
      <Header title="Asistente IA" />
      <Pagina>
        <Pieza>
          <ErrorCarga titulo="Ese agente no existe." texto="Revisa la dirección o elige uno de tu equipo." acciones={<Boton href="/dashboard/asistente">Ver los agentes</Boton>} />
        </Pieza>
      </Pagina>
    </>
  );
}
