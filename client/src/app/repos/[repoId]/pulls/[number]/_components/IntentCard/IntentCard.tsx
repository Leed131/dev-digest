/* IntentCard — what this PR is meant to do (derived before review by a
   separate cheap model call): summary, in/out of scope, confidence, the
   sources that were read, and what could not be determined. Shown on the
   Overview tab under the "Intent" section label, so it has no title of its own. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon, IconBtn } from "@devdigest/ui";
import { usePrIntent, useDetectIntent } from "@/lib/hooks/intent";
import { formatUsd } from "@/lib/format-usd";
import { CONFIDENCE_COLORS, confidenceLevel, intentFailure, sourceColors } from "./helpers";
import { s } from "./styles";

function ScopeList({ label, items, none }: { label: string; items: string[]; none: string }) {
  return (
    <div style={s.col}>
      <div style={s.colLabel}>{label}</div>
      {items.length === 0 ? (
        <span style={s.none}>{none}</span>
      ) : (
        <ul style={s.list}>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Design variant of a scope column: coloured label with a check / cross, dotted items. */
function CompactScope({ kind, label, items, none }: { kind: "in" | "out"; label: string; items: string[]; none: string }) {
  const LabelIcon = kind === "in" ? Icon.Check : Icon.X;
  return (
    <div style={s.col}>
      <div style={{ ...s.colLabel, ...s.compactLabel(kind) }}>
        <LabelIcon size={12} aria-hidden />
        {label}
      </div>
      {items.length === 0 ? (
        <span style={s.none}>{none}</span>
      ) : (
        <ul style={s.dotList}>
          {items.map((item, i) => (
            <li key={i} style={s.dotItem(kind)}>
              <span style={s.dot} aria-hidden>
                ·
              </span>
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * `compact` renders the design's Overview variant inside a parent card: no own
 * border, the intent as an italic quote, IN SCOPE / OUT OF SCOPE columns and an
 * icon-only re-detect button; sources, missing context and model line are left
 * to the full variant.
 */
export function IntentCard({ prId, compact = false }: { prId: string | null; compact?: boolean }) {
  const t = useTranslations("prReview");
  const { data: intent, isLoading } = usePrIntent(prId);
  const detect = useDetectIntent(prId);

  if (!prId || isLoading) return null;

  const failure = detect.isError ? intentFailure(detect.error) : null;
  const errorText = failure ? t(`intent.reason.${failure.reason}`, { model: failure.model }) : null;

  const action = (
    <Button
      kind="secondary"
      size="sm"
      icon="RefreshCw"
      loading={detect.isPending}
      onClick={() => detect.mutate()}
    >
      {intent ? t("intent.redetect") : t("intent.detect")}
    </Button>
  );

  const cardStyle = compact ? s.bare : s.card;

  if (!intent) {
    return (
      <div style={cardStyle} data-testid="intent-card">
        <span style={s.emptyTitle}>{t("intent.emptyTitle")}</span>
        <span style={s.none}>{t("intent.empty")}</span>
        <div>
          <Button kind="ghost" size="sm" icon="RefreshCw" loading={detect.isPending} onClick={() => detect.mutate()}>
            {t("intent.detect")}
          </Button>
        </div>
        {errorText && <span style={s.error}>{errorText}</span>}
      </div>
    );
  }

  if (compact) {
    return (
      <div style={s.bare} data-testid="intent-card">
        <div style={s.quoteRow}>
          <p style={s.quote}>&ldquo;{intent.summary}&rdquo;</p>
          <IconBtn
            icon="RefreshCw"
            label={t("intent.redetect")}
            size={24}
            onClick={() => {
              if (!detect.isPending) detect.mutate();
            }}
          />
        </div>
        {intent.is_stale && (
          <div>
            <Badge color="var(--warn)" bg="var(--warn-bg)" icon="AlertTriangle">
              {t("intent.stale")}
            </Badge>
          </div>
        )}
        <div style={s.cols}>
          <CompactScope kind="in" label={t("intent.inScope")} items={intent.in_scope} none={t("intent.noneStated")} />
          <CompactScope kind="out" label={t("intent.outOfScope")} items={intent.out_of_scope} none={t("intent.noneStated")} />
        </div>
        {errorText && <span style={s.error}>{errorText}</span>}
      </div>
    );
  }

  const level = confidenceLevel(intent.confidence);
  const colors = CONFIDENCE_COLORS[level];
  const sources = intent.sources.filter((src) => src.kind !== "pr");

  return (
    <div style={s.card} data-testid="intent-card">
      <div style={s.head}>
        <Badge color={colors.color} bg={colors.bg}>
          {t("intent.confidence", { level: t(`intent.level.${level}`), pct: Math.round(intent.confidence * 100) })}
        </Badge>
        {intent.is_stale && (
          <Badge color="var(--warn)" bg="var(--warn-bg)" icon="AlertTriangle">
            {t("intent.stale")}
          </Badge>
        )}
        <span style={s.spacer} />
        {action}
      </div>

      <p style={s.summary}>{intent.summary}</p>

      <div style={s.cols}>
        <ScopeList label={t("intent.inScope")} items={intent.in_scope} none={t("intent.noneStated")} />
        <ScopeList label={t("intent.outOfScope")} items={intent.out_of_scope} none={t("intent.noneStated")} />
      </div>

      {sources.length > 0 && (
        <div>
          <div style={s.colLabel}>{t("intent.sources")}</div>
          <div style={s.chips}>
            {sources.map((src, i) => {
              const c = sourceColors(src.status);
              return (
                <Badge key={i} color={c.color} bg={c.bg} mono>
                  {src.ref} · {t(`intent.status.${src.status}`)}
                </Badge>
              );
            })}
          </div>
        </div>
      )}

      {intent.missing_context.length > 0 && (
        <div style={s.missing} data-testid="intent-missing-context">
          <strong>{t("intent.missingContext")}</strong>
          <ul style={s.missingList}>
            {intent.missing_context.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {errorText && <span style={s.error}>{errorText}</span>}

      <div style={s.foot}>
        {intent.provider && intent.model
          ? t("intent.model", { model: `${intent.provider}/${intent.model}` })
          : null}
        {intent.cost_usd != null ? ` · ${t("intent.cost", { cost: formatUsd(intent.cost_usd) })}` : null}
      </div>
    </div>
  );
}
