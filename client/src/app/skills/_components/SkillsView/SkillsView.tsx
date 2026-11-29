/* SkillsView — /skills. Left: searchable list of SkillCards with the enabled
   toggle and "Add Skill" (Create / Import). Right: the selected skill's editor
   (?id=). Mirrors the Agent editor layout from the design. */
"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Dropdown, EmptyState, ErrorState, Icon, Skeleton } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/lib/toast";
import { useDeleteSkill, useSkills, useUpdateSkill } from "@/lib/hooks/skills";
import { SkillCard } from "../SkillCard";
import { SkillEditor } from "../SkillEditor";
import { CreateSkillModal } from "../CreateSkillModal";
import { ImportSkillModal } from "../ImportSkillModal";
import { filterSkills } from "./helpers";
import { s } from "./styles";

export function SkillsView() {
  const t = useTranslations("skills");
  const router = useRouter();
  const search = useSearchParams();
  const { data: skills, isLoading, isError, refetch } = useSkills();
  const update = useUpdateSkill();
  const del = useDeleteSkill();
  const toast = useToast();
  const [q, setQ] = React.useState("");
  const [modal, setModal] = React.useState<"create" | "import" | null>(null);

  const selectedId = search.get("id");
  const select = (id: string | null) => router.replace(id ? `/skills?id=${id}` : "/skills");
  const list = filterSkills(skills ?? [], q);
  const selected = (skills ?? []).find((sk) => sk.id === selectedId) ?? null;

  const remove = (sk: Skill) => {
    if (!window.confirm(t("editor.deleteConfirm", { name: sk.name }))) return;
    del.mutate(sk.id, {
      onSuccess: () => {
        toast.success(t("editor.deleted"));
        if (sk.id === selectedId) select(null);
      },
    });
  };

  const crumb = [{ label: t("page.crumbLab") }, { label: t("page.crumbSkills"), href: "/skills" }];

  if (isError) {
    return (
      <AppShell crumb={crumb}>
        <ErrorState fullScreen title={t("page.loadError")} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  return (
    <AppShell crumb={crumb}>
      {modal === "create" && <CreateSkillModal onClose={() => setModal(null)} onCreated={(sk) => select(sk.id)} />}
      {modal === "import" && <ImportSkillModal onClose={() => setModal(null)} onImported={(sk) => select(sk.id)} />}
      <div style={s.layout}>
        <div style={s.left}>
          <div style={s.leftHead}>
            <div style={s.titleRow}>
              <h1 style={s.h1}>{t("page.heading")}</h1>
              <Dropdown
                width={250}
                align="right"
                trigger={
                  <Button kind="primary" size="sm" icon="Plus">
                    {t("page.addSkill")}
                  </Button>
                }
                items={[
                  { label: t("page.menu.create"), icon: "Edit", onClick: () => setModal("create") },
                  { label: t("page.menu.import"), icon: "Upload", onClick: () => setModal("import") },
                ]}
              />
            </div>
            <div style={s.search}>
              <Icon.Search size={13} style={{ color: "var(--text-muted)" }} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("page.searchPlaceholder")}
                style={s.searchInput}
              />
            </div>
          </div>
          <div style={s.list}>
            {isLoading
              ? [0, 1, 2].map((i) => <Skeleton key={i} height={96} />)
              : list.map((sk) => (
                  <SkillCard
                    key={sk.id}
                    skill={sk}
                    active={sk.id === selectedId}
                    onClick={() => select(sk.id)}
                    onToggle={(enabled) => update.mutate({ id: sk.id, patch: { enabled } })}
                    onDelete={() => remove(sk)}
                  />
                ))}
          </div>
        </div>
        <div style={s.right}>
          {!isLoading && (skills ?? []).length === 0 ? (
            <EmptyState
              icon="Sparkles"
              title={t("page.empty.title")}
              body={t("page.empty.body")}
              cta={t("page.empty.cta")}
              onCta={() => setModal("create")}
            />
          ) : selected ? (
            <SkillEditor key={selected.id} skill={selected} onDeleted={() => select(null)} />
          ) : (
            <EmptyState icon="Sparkles" title={t("page.selectPrompt.title")} body={t("page.selectPrompt.body")} />
          )}
        </div>
      </div>
    </AppShell>
  );
}
