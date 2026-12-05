"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { DiffViewer, type DiffCommentApi, type DiffFindingApi, type DiffFocus } from "@/components/diff-viewer";
import { usePrComments, useCreatePrComment, useSmartDiff, useFindingAction } from "@/lib/hooks/reviews";
import { notify } from "@/lib/toast";
import type { PrFile, ReviewRecord } from "@devdigest/shared";
import { FindingCard } from "../FindingCard";
import { SmartDiffHeader } from "./_components/SmartDiffHeader";
import { SmartDiffGroup } from "./_components/SmartDiffGroup";
import { buildRoleGroups, filesWithFindings, latestFindings } from "./helpers";

interface DiffTabProps {
  prId: string | null;
  files: PrFile[];
  /** Reviews of the PR (loaded by the page); empty = "review not run yet". */
  reviews?: ReviewRecord[];
  /** Inline commenting is offered only on open PRs (GitHub rejects otherwise). */
  canComment?: boolean;
  /** Deep link: open this file and scroll to the line (unknown path = no-op). */
  focus?: DiffFocus;
}

const NO_REVIEWS: ReviewRecord[] = [];

export function DiffTab({ prId, files, reviews = NO_REVIEWS, canComment, focus }: DiffTabProps) {
  const t = useTranslations("prReview");
  const { data: comments } = usePrComments(prId);
  const { data: smart } = useSmartDiff(prId);
  const create = useCreatePrComment(prId);
  const action = useFindingAction();
  // null = auto: comments and findings show when an active finding exists,
  // otherwise comments stay hidden so the diff is clean. A click pins the choice.
  const [showPinned, setShowPinned] = React.useState<boolean | null>(null);
  const [smartOrder, setSmartOrder] = React.useState(true);

  const findings = React.useMemo(() => latestFindings(reviews), [reviews]);
  const activePaths = React.useMemo(
    () => new Set(findings.filter((f) => !f.dismissed_at).map((f) => f.file)),
    [findings],
  );
  const activeCount = findings.filter((f) => !f.dismissed_at).length;
  const commentCount = comments?.length ?? 0;
  const showComments = showPinned ?? activeCount > 0;
  const toggleCount = commentCount + activeCount;

  const commenting: DiffCommentApi = {
    comments: comments ?? [],
    canComment: !!canComment && !!prId,
    showComments,
    posting: create.isPending,
    onSubmit: async (input) => {
      try {
        const res = await create.mutateAsync(input);
        setShowPinned(true); // a just-posted comment shouldn't stay hidden
        return res;
      } catch (err) {
        notify.error(err instanceof Error ? err.message : t("diffTab.postError"));
        throw err;
      }
    },
  };

  const findingApi: DiffFindingApi = {
    findings,
    show: showComments,
    expandOnlyWithFindings: true,
    renderFinding: (f) => (
      <FindingCard
        f={f}
        defaultExpanded={!f.dismissed_at}
        pending={action.isPending}
        onAction={(a) => prId && action.mutate({ findingId: f.id, action: a, prId })}
      />
    ),
  };

  const groups = React.useMemo(() => (smart ? buildRoleGroups(files, smart) : []), [files, smart]);
  const useSmart = smartOrder && !!smart;
  const additions = files.reduce((n, f) => n + (f.additions ?? 0), 0);
  const deletions = files.reduce((n, f) => n + (f.deletions ?? 0), 0);
  const prefix = activeCount > 0 ? "diffTab.showFindings" : "diffTab.showComments";
  const hidePrefix = activeCount > 0 ? "diffTab.hideFindings" : "diffTab.hideComments";

  return (
    <section>
      <SmartDiffHeader
        files={files.length}
        additions={additions}
        deletions={deletions}
        smart={useSmart}
        smartAvailable={!!smart}
        reviewed={reviews.length > 0}
        onChange={setSmartOrder}
        actions={
          toggleCount > 0 ? (
            <Button
              kind="ghost"
              size="sm"
              icon={showComments ? "EyeOff" : "Eye"}
              onClick={() => setShowPinned(!showComments)}
            >
              {t(showComments ? hidePrefix : prefix, { count: toggleCount })}
            </Button>
          ) : undefined
        }
      />
      {useSmart ? (
        groups.map((g) => (
          <SmartDiffGroup
            key={g.role}
            role={g.role}
            files={g.files}
            findingFiles={filesWithFindings(g.files, activePaths)}
            showCounter={reviews.length > 0}
            commenting={commenting}
            findings={findingApi}
            focus={focus}
          />
        ))
      ) : (
        <DiffViewer files={files} commenting={commenting} findings={findingApi} focus={focus} />
      )}
    </section>
  );
}
