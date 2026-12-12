"use client";

import { useParams } from "next/navigation";
import { AgentEvalView } from "./_components/AgentEvalView/AgentEvalView";

/* /eval/agents/:id — one agent's eval history, trend and run comparison (L06). */
export default function AgentEvalPage() {
  const { id } = useParams<{ id: string }>();
  // key: switching agents must reset the run selection.
  return <AgentEvalView key={id} agentId={id} />;
}
