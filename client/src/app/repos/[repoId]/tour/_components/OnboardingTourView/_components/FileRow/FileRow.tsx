/* FileRow — one critical path: mono path, em-dash reason, and an Open link to
   the GitHub blob at the indexed head sha (hidden when the sha is unknown). */
"use client";

import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import { githubBlobUrl } from "@/lib/github-urls";
import { s } from "./styles";

export function FileRow({
  path,
  reason,
  repoFullName,
  headSha,
}: {
  path: string;
  reason: string;
  repoFullName: string;
  headSha: string | null;
}) {
  const t = useTranslations("onboarding.tour");
  return (
    <li style={s.row}>
      <Icon.FileText size={15} style={s.icon} aria-hidden />
      <div style={s.text}>
        <span style={s.path}>{path}</span> <span style={s.reason}>— {reason}</span>
      </div>
      {headSha && (
        <a
          style={s.open}
          href={githubBlobUrl(repoFullName, headSha, path)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("openFile", { path })}
        >
          {t("open")}
        </a>
      )}
    </li>
  );
}
