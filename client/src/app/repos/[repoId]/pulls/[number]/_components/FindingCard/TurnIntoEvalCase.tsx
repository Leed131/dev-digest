/* TurnIntoEvalCase — FindingCard action (design 1). Builds a case draft from
   an accepted (must_find) or dismissed (must_not_flag, draft) finding and
   opens the preview; nothing is saved until the user presses Save / Confirm. */
"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { EvalCaseDraft, FindingRecord } from "@devdigest/shared";
import { useEvalCasePreview } from "@/lib/hooks/evals";
import { notify } from "@/lib/contexts/toast";
import { EvalCaseModal } from "@/components/eval";

export function TurnIntoEvalCase({ f }: { f: FindingRecord }) {
  const t = useTranslations("eval");
  const router = useRouter();
  const preview = useEvalCasePreview();
  const [draft, setDraft] = React.useState<EvalCaseDraft | null>(null);
  const judged = !!f.accepted_at || !!f.dismissed_at;

  const open = async () => {
    try {
      const d = await preview.mutateAsync(f.id);
      if (d.existing_case_id) {
        notify.info(t("caseModal.exists"));
        router.push(`/agents/${d.agent_id}?tab=evals`);
        return;
      }
      setDraft(d);
    } catch (e) {
      notify.error((e as Error).message);
    }
  };

  return (
    <>
      <span title={judged ? undefined : t("finding.needsJudgement")}>
        <Button
          kind="secondary"
          size="sm"
          icon="FlaskConical"
          disabled={!judged || preview.isPending}
          loading={preview.isPending}
          onClick={open}
        >
          {t("finding.turnInto")}
        </Button>
      </span>
      {/* Portal: the finding card dims itself once judged (opacity), which
          would otherwise leak into the modal rendered inside it. */}
      {draft &&
        createPortal(
          <EvalCaseModal
            mode={{ kind: "draft", draft }}
            onClose={() => setDraft(null)}
            onSaved={() => notify.success(t("caseModal.saved"))}
          />,
          document.body,
        )}
    </>
  );
}
