/* ImportSkillModal — "Add Skill → Import from file". Two steps:
   1) pick/drop a .md or .zip → the server extracts the markdown core and
      returns a PREVIEW (nothing stored);
   2) review name/type/body, warnings and ignored files → Confirm import saves
      it (as source "imported", disabled until a human enables it).
   A foreign skill is foreign instructions inside the agent's prompt. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon, Modal } from "@devdigest/ui";
import type { Skill, SkillImportPreview } from "@devdigest/shared";
import { useCreateSkill, useImportPreview } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { ACCEPT, readBytes, toBase64 } from "./helpers";
import { s } from "./styles";

export function ImportSkillModal({ onClose, onImported }: { onClose: () => void; onImported?: (s: Skill) => void }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const previewM = useImportPreview();
  const create = useCreateSkill();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [preview, setPreview] = React.useState<SkillImportPreview | null>(null);
  const [draft, setDraft] = React.useState<SkillDraft | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const readFile = async (file: File) => {
    setError(null);
    const content_base64 = toBase64(await readBytes(file));
    previewM.mutate(
      { filename: file.name, content_base64 },
      {
        onSuccess: (p) => {
          setPreview(p);
          setDraft({ name: p.name, description: p.description, type: p.type, body: p.body });
        },
        onError: (e) => setError(e instanceof ApiError ? e.message : t("import.failed")),
      },
    );
  };

  const confirm = () => {
    if (!draft) return;
    create.mutate(
      { ...draft, source: "imported", enabled: false },
      {
        onSuccess: (sk) => {
          toast.success(t("import.importedToast", { name: sk.name }));
          onImported?.(sk);
          onClose();
        },
      },
    );
  };

  const reset = () => {
    setPreview(null);
    setDraft(null);
    setError(null);
  };

  return (
    <Modal
      width={820}
      title={t("import.title")}
      subtitle={t("import.subtitle")}
      onClose={onClose}
      footer={
        preview && draft ? (
          <div style={s.footer}>
            <Button kind="secondary" onClick={reset}>
              {t("import.back")}
            </Button>
            <Button
              kind="primary"
              icon="Check"
              onClick={confirm}
              disabled={create.isPending || !draft.name.trim() || !draft.body.trim()}
            >
              {create.isPending ? t("import.confirming") : t("import.confirm")}
            </Button>
          </div>
        ) : (
          <div style={s.footer}>
            <Button kind="ghost" onClick={onClose}>
              {t("editor.cancel")}
            </Button>
          </div>
        )
      }
    >
      <div style={s.body}>
        {!preview || !draft ? (
          <div
            style={s.drop}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void readFile(f);
            }}
          >
            <Icon.Upload size={22} style={{ color: "var(--text-muted)" }} />
            <span>{previewM.isPending ? t("import.reading") : t("import.drop")}</span>
            <Button kind="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={previewM.isPending}>
              {t("import.choose")}
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              data-testid="skill-import-input"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
                e.target.value = "";
              }}
            />
            {error && (
              <div role="alert" style={s.error}>
                {error}
              </div>
            )}
          </div>
        ) : (
          <>
            <div style={s.trust}>
              <Icon.Shield size={14} />
              <span>{t("import.trust")}</span>
            </div>
            <div style={s.previewTitle}>{t("import.previewTitle")}</div>
            <div style={s.meta}>
              <span style={s.metaLabel}>{t("import.sourceFile")}</span>
              <span className="mono">{preview.source_file}</span>
            </div>
            {preview.ignored_files.length > 0 && (
              <div style={s.section}>
                <div style={s.metaLabel}>{t("import.ignored")}</div>
                <ul style={s.list} data-testid="skill-import-ignored">
                  {preview.ignored_files.map((f) => (
                    <li key={f} className="mono">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div style={s.section}>
              <div style={s.metaLabel}>{t("import.warnings")}</div>
              {preview.warnings.length === 0 ? (
                <div style={s.ok}>{t("import.noWarnings")}</div>
              ) : (
                <ul style={s.warnList} data-testid="skill-import-warnings">
                  {preview.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
            <SkillForm value={draft} onChange={setDraft} />
          </>
        )}
      </div>
    </Modal>
  );
}
