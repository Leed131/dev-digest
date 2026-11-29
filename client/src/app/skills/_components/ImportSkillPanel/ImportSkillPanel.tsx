/* ImportSkillPanel — "Add skill → From file" and "Import from URL" tabs.
   Two steps:
   1) source step: a .md/.zip file or an https URL (fetched server-side,
      SSRF-guarded), plus an optional skill name (blank = from the file's
      frontmatter or first heading) and type (default = from the file) →
      the server extracts the markdown core and returns a PREVIEW (nothing
      stored);
   2) review name/type/body, warnings and ignored files → Confirm import saves
      it (source "imported" / "imported_url", disabled until a human enables it).
   A foreign skill is foreign instructions inside the agent's prompt. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, FormField, Icon, SelectInput, TextInput } from "@devdigest/ui";
import type { Skill, SkillImportPreview } from "@devdigest/shared";
import { useCreateSkill, useImportPreview, useImportUrlPreview } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { SKILL_TYPES } from "@/components/skill-type-badge";
import { ACCEPT, AUTO_TYPE, draftFromPreview, readBytes, toBase64, type TypeChoice } from "./helpers";
import { s } from "./styles";

export function ImportSkillPanel({
  mode,
  onClose,
  onImported,
}: {
  mode: "file" | "url";
  onClose: () => void;
  onImported?: (s: Skill) => void;
}) {
  const t = useTranslations("skills");
  const toast = useToast();
  const fileM = useImportPreview();
  const urlM = useImportUrlPreview();
  const create = useCreateSkill();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [url, setUrl] = React.useState("");
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<TypeChoice>(AUTO_TYPE);
  const [preview, setPreview] = React.useState<SkillImportPreview | null>(null);
  const [draft, setDraft] = React.useState<SkillDraft | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const pending = mode === "file" ? fileM.isPending : urlM.isPending;
  const ready = mode === "file" ? !!file : url.trim().length > 0;

  const handlers = {
    onSuccess: (p: SkillImportPreview) => {
      setPreview(p);
      setDraft(draftFromPreview(p, { name, type }));
    },
    onError: (e: Error) => setError(e instanceof ApiError ? e.message : t("import.failed")),
  };

  const runImport = async () => {
    setError(null);
    if (mode === "file") {
      if (!file) return;
      const content_base64 = toBase64(await readBytes(file));
      fileM.mutate({ filename: file.name, content_base64 }, handlers);
    } else {
      urlM.mutate({ url: url.trim() }, handlers);
    }
  };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setFile(f);
  };

  const confirm = () => {
    if (!draft) return;
    create.mutate(
      { ...draft, source: mode === "file" ? "imported" : "imported_url", enabled: false },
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

  const typeOptions = [
    { value: AUTO_TYPE, label: t("import.typeAuto") },
    ...SKILL_TYPES.map((ty) => ({ value: ty, label: t(`type.${ty}`) })),
  ];

  if (preview && draft) {
    return (
      <div>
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
        <div style={s.footer}>
          <Button kind="secondary" onClick={reset}>
            {mode === "file" ? t("import.back") : t("import.backUrl")}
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
      </div>
    );
  }

  const submitLabel = pending
    ? t(mode === "file" ? "import.reading" : "import.fetching")
    : t(mode === "file" ? "import.importFile" : "import.importUrl");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !pending) void runImport();
      }}
    >
      <div style={s.subtitle}>{mode === "file" ? t("import.subtitle") : t("import.urlSubtitle")}</div>
      <div style={s.fields}>
        {mode === "url" ? (
          <FormField label={t("import.urlLabel")} hint={t("import.urlHint")}>
            <TextInput
              value={url}
              onChange={setUrl}
              mono
              type="url"
              aria-label={t("import.urlLabel")}
              placeholder={t("import.urlPlaceholder")}
            />
          </FormField>
        ) : (
          <FormField label={t("import.fileLabel")}>
            <div
              style={s.drop}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pickFile(e.dataTransfer.files?.[0]);
              }}
            >
              <Icon.Upload size={20} style={{ color: "var(--text-muted)" }} />
              {file ? (
                <span className="mono" data-testid="skill-import-file">
                  {file.name}
                </span>
              ) : (
                <span>{t("import.drop")}</span>
              )}
              <Button kind="secondary" size="sm" type="button" onClick={() => inputRef.current?.click()}>
                {file ? t("import.chooseAnother") : t("import.choose")}
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                data-testid="skill-import-input"
                style={{ display: "none" }}
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          </FormField>
        )}
        <FormField label={t("import.nameLabel")} hint={t("import.nameHint")}>
          <TextInput
            value={name}
            onChange={setName}
            aria-label={t("import.nameLabel")}
            placeholder={t("editor.namePlaceholder")}
          />
        </FormField>
        <FormField label={t("editor.type")}>
          <SelectInput value={type} onChange={(v) => setType(v as TypeChoice)} options={typeOptions} />
        </FormField>
      </div>
      {error && (
        <div role="alert" style={s.error}>
          {error}
        </div>
      )}
      <div style={s.footer}>
        <Button kind="ghost" type="button" onClick={onClose}>
          {t("editor.cancel")}
        </Button>
        <Button kind="primary" type="submit" icon={mode === "file" ? "Upload" : "Globe"} disabled={!ready || pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
