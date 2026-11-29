/* ImportSkillPanel — "Add skill → From file" and "Import from URL" tabs.
   Two steps:
   1) pick/drop a .md or .zip, or give an https URL (the server fetches it,
      SSRF-guarded) → the server extracts the markdown core and returns a
      PREVIEW (nothing stored);
   2) review name/type/body, warnings and ignored files → Confirm import saves
      it (source "imported" / "imported_url", disabled until a human enables it).
   A foreign skill is foreign instructions inside the agent's prompt. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon, TextInput } from "@devdigest/ui";
import type { Skill, SkillImportPreview } from "@devdigest/shared";
import { useCreateSkill, useImportPreview, useImportUrlPreview } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { ACCEPT, readBytes, toBase64 } from "./helpers";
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
  const [url, setUrl] = React.useState("");
  const create = useCreateSkill();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [preview, setPreview] = React.useState<SkillImportPreview | null>(null);
  const [draft, setDraft] = React.useState<SkillDraft | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handlers = {
    onSuccess: (p: SkillImportPreview) => {
      setPreview(p);
      setDraft({ name: p.name, description: p.description, type: p.type, body: p.body });
    },
    onError: (e: Error) => setError(e instanceof ApiError ? e.message : t("import.failed")),
  };

  const readFile = async (file: File) => {
    setError(null);
    const content_base64 = toBase64(await readBytes(file));
    fileM.mutate({ filename: file.name, content_base64 }, handlers);
  };

  const fetchUrl = () => {
    setError(null);
    urlM.mutate({ url: url.trim() }, handlers);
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

  const footer =
    preview && draft ? (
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
    ) : (
      <div style={s.footer}>
        <Button kind="ghost" onClick={onClose}>
          {t("editor.cancel")}
        </Button>
      </div>
    );

  const errorBox = error && (
    <div role="alert" style={s.error}>
      {error}
    </div>
  );

  return (
    <div>
      {(!preview || !draft) && mode === "url" ? (
        <form
          style={s.urlForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) fetchUrl();
          }}
        >
          <div style={s.subtitle}>{t("import.urlSubtitle")}</div>
          <TextInput
            value={url}
            onChange={setUrl}
            mono
            type="url"
            aria-label={t("import.urlLabel")}
            placeholder={t("import.urlPlaceholder")}
          />
          <div style={s.hint}>{t("import.urlHint")}</div>
          <div>
            <Button kind="primary" size="sm" icon="Globe" type="submit" disabled={!url.trim() || urlM.isPending}>
              {urlM.isPending ? t("import.fetching") : t("import.fetch")}
            </Button>
          </div>
          {errorBox}
        </form>
      ) : !preview || !draft ? (
        <>
          <div style={s.subtitle}>{t("import.subtitle")}</div>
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
            <span>{fileM.isPending ? t("import.reading") : t("import.drop")}</span>
            <Button kind="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={fileM.isPending}>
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
            {errorBox}
          </div>
        </>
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
      {footer}
    </div>
  );
}
