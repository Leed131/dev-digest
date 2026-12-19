/* RunTerminalWatcher — headless: subscribes to one running agent run's SSE
   stream and calls onTerminal when it closes (terminal event or drop), so the
   multi-agent run is refetched promptly. Used by Tabs mode; Columns mode gets
   the same behaviour from each AgentColumnCard's own subscription. */
"use client";

import React from "react";
import { useRunEvents } from "@/lib/hooks/reviews";

export function RunTerminalWatcher({ runId, onTerminal }: { runId: string; onTerminal: () => void }) {
  const { running: streaming } = useRunEvents([runId]);
  const wasStreaming = React.useRef(false);
  React.useEffect(() => {
    if (wasStreaming.current && !streaming) onTerminal();
    wasStreaming.current = streaming;
  }, [streaming, onTerminal]);
  return null;
}
