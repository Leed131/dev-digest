/* AddSkillModal — "Add skill": one dialog with three tabs, like the design:
   Create (empty form) · From file (.md/.zip upload) · Import from URL (https,
   fetched server-side). Both imports show the untrusted preview before saving. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Modal, Tabs } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { CreateSkillPanel } from "../CreateSkillPanel";
import { ImportSkillPanel } from "../ImportSkillPanel";
import { s } from "./styles";

export type AddSkillTab = "create" | "file" | "url";

export function AddSkillModal({
  initialTab = "create",
  onClose,
  onAdded,
}: {
  initialTab?: AddSkillTab;
  onClose: () => void;
  onAdded?: (s: Skill) => void;
}) {
  const t = useTranslations("skills");
  const [tab, setTab] = React.useState<AddSkillTab>(initialTab);
  const tabs = [
    { key: "create", label: t("add.tabs.create"), icon: "Edit" as const },
    { key: "file", label: t("add.tabs.file"), icon: "Upload" as const },
    { key: "url", label: t("add.tabs.url"), icon: "Link" as const },
  ];
  return (
    <Modal width={820} title={t("add.title")} onClose={onClose}>
      <Tabs tabs={tabs} value={tab} onChange={(k) => setTab(k as AddSkillTab)} pad="0 24px" />
      <div style={s.body}>
        {tab === "create" ? (
          <CreateSkillPanel onClose={onClose} onCreated={onAdded} />
        ) : (
          <ImportSkillPanel key={tab} mode={tab} onClose={onClose} onImported={onAdded} />
        )}
      </div>
    </Modal>
  );
}
