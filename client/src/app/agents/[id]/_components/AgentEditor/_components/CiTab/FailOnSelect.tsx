import React from "react";
import { useTranslations } from "next-intl";
import { FormField, SelectInput } from "@devdigest/ui";
import type { CiFailOn } from "@devdigest/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useUpdateAgent } from "@/lib/hooks/agents";

const OPTIONS: CiFailOn[] = ["critical", "warning", "any", "never"];

/** "Fail CI on" — saved on change via the agent update (AC-52). */
export function FailOnSelect({ agentId, value }: { agentId: string; value: CiFailOn }) {
  const t = useTranslations("ciRuns.tab");
  const update = useUpdateAgent();
  const qc = useQueryClient();
  return (
    <FormField label={t("failOnLabel")}>
      <div style={{ maxWidth: 220 }}>
        <SelectInput
          value={value}
          mono={false}
          onChange={(v) =>
            update.mutate(
              { id: agentId, patch: { ci_fail_on: v as CiFailOn } },
              { onSuccess: () => qc.invalidateQueries({ queryKey: ["ci", "agent", agentId] }) },
            )
          }
          options={OPTIONS.map((o) => ({ value: o, label: t(`failOn.${o}`) }))}
        />
      </div>
    </FormField>
  );
}
