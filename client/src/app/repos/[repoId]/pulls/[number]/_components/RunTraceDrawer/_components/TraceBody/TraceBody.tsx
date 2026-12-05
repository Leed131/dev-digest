/* TraceBody — the Trace tab content: Configuration, Stats, Findings, Prompt
   assembly, Tool calls, and Raw output sections for one persisted RunTrace. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { RunTrace, FindingRecord } from "@devdigest/shared";
import { PROMPT_COLORS, SPEC_STATUS_COLORS } from "../../constants";
import { formatSeconds, formatTokens } from "../../helpers";
import { s } from "../../styles";
import { formatUsd } from "@/lib/format-usd";
import { TraceSection } from "../TraceSection";
import { ToolCallRow } from "../ToolCallRow";
import { PromptBlock } from "../PromptBlock";
import { FindingsSection } from "../FindingsSection";
import { Row, Stat } from "../atoms";

export function TraceBody({ trace, findings }: { trace: RunTrace; findings: FindingRecord[] }) {
  const t = useTranslations("runs");
  const stats = trace.stats;
  // Skills that reached the prompt (absent on traces written before L02).
  const skills = trace.config.skills ?? [];
  const skillTokens = skills.reduce((n, sk) => n + sk.tokens, 0);
  // Documents that reached the prompt (unavailable / cap-omitted ones did not).
  const specsInPrompt = trace.specs_read.filter((sp) => sp.status === "read" || sp.status === "truncated");
  const specTokens = specsInPrompt.reduce((n, sp) => n + sp.tokens, 0);
  return (
    <>
      <TraceSection icon="Settings" title={t("trace.configuration")}>
        <div style={s.configList}>
          <Row label={t("trace.config.model")}>
            <span className="mono" style={s.configModel}>
              {trace.config.model}
            </span>
          </Row>
          <Row label={t("trace.config.provider")}>
            <span className="mono" style={s.configProvider}>
              {trace.config.provider ?? "—"}
            </span>
          </Row>
          <Row label={t("trace.config.skillsLoaded")}>
            <div style={s.specsWrap} data-testid="trace-skills-loaded">
              {skills.length === 0 ? (
                <span style={s.specsNone}>{t("trace.config.none")}</span>
              ) : (
                skills.map((sk) => (
                  <span key={sk.id} className="mono" style={s.spec} title={`v${sk.version}`}>
                    {sk.name} · {t("trace.config.skillTokens", { count: sk.tokens })}
                  </span>
                ))
              )}
            </div>
          </Row>
          <Row label={t("trace.config.memoryPulled")}>
            <span>{t("trace.config.items", { count: trace.memory_pulled.length })}</span>
          </Row>
          <Row label={t("trace.config.specsRead")}>
            <div style={s.specsWrap}>
              {trace.specs_read.length === 0 ? (
                <span style={s.specsNone}>{t("trace.config.none")}</span>
              ) : (
                trace.specs_read.map((sp) => (
                  <span key={sp.path} data-testid={`trace-spec-${sp.path}`} style={s.specItem}>
                    <span className="mono" style={s.spec}>
                      {sp.path} · {t("trace.config.specTokens", { count: sp.tokens })}
                    </span>
                    {sp.source === "skill" && sp.skill && (
                      <span style={s.specVia}>{t("trace.config.viaSkill", { skill: sp.skill })}</span>
                    )}
                    {sp.status !== "read" && (
                      <Badge color={SPEC_STATUS_COLORS[sp.status].color} bg={SPEC_STATUS_COLORS[sp.status].bg}>
                        {t(`trace.config.specStatus.${sp.status}`)}
                      </Badge>
                    )}
                  </span>
                ))
              )}
            </div>
          </Row>
        </div>
      </TraceSection>

      <TraceSection
        icon="Gauge"
        title={t("trace.stats")}
        right={
          <Badge color="var(--ok)" bg="var(--ok-bg)" icon="Check">
            {stats.grounding}
          </Badge>
        }
      >
        <div style={s.statsRow}>
          <Stat label={t("trace.stat.duration")} val={formatSeconds(stats.duration_ms)} />
          <Stat label={t("trace.stat.tokens")} val={formatTokens(stats.tokens_in, stats.tokens_out)} />
          <Stat label={t("trace.stat.cost")} val={stats.cost_usd != null ? formatUsd(stats.cost_usd) : "—"} />
          <Stat label={t("trace.stat.findings")} val={stats.findings} />
        </div>
      </TraceSection>

      {trace.intent && (
        <TraceSection
          icon="Sparkles"
          title={t("trace.intent.title")}
          right={
            <Badge color={trace.intent.reused ? "var(--text-muted)" : "var(--ok)"}>
              {trace.intent.reused ? t("trace.intent.reused") : t("trace.intent.fresh")}
            </Badge>
          }
        >
          <div style={s.configList} data-testid="trace-intent">
            <Row label={t("trace.config.model")}>
              <span className="mono" style={s.configModel}>
                {trace.intent.provider ?? "—"}/{trace.intent.model ?? "—"}
              </span>
            </Row>
            <Row label={t("trace.intent.confidence")}>
              <span>{trace.intent.confidence != null ? trace.intent.confidence.toFixed(2) : "—"}</span>
            </Row>
            <Row label={t("trace.intent.sources")}>
              <div style={s.specsWrap}>
                {trace.intent.sources.map((src, i) => (
                  <span key={i} className="mono" style={s.spec}>
                    {src.kind} {src.ref} · {src.status}
                  </span>
                ))}
              </div>
            </Row>
            {trace.intent.missing_context.length > 0 && (
              <Row label={t("trace.intent.missingContext")}>
                <div style={s.specsWrap}>
                  {trace.intent.missing_context.map((m, i) => (
                    <span key={i} style={s.spec}>
                      {m}
                    </span>
                  ))}
                </div>
              </Row>
            )}
          </div>
          {!trace.intent.reused && (
            <div style={s.statsRow}>
              <Stat label={t("trace.stat.duration")} val={formatSeconds(trace.intent.duration_ms ?? 0)} />
              <Stat
                label={t("trace.stat.tokens")}
                val={formatTokens(trace.intent.tokens_in ?? 0, trace.intent.tokens_out ?? 0)}
              />
              <Stat
                label={t("trace.stat.cost")}
                val={trace.intent.cost_usd != null ? formatUsd(trace.intent.cost_usd) : "—"}
              />
              <Stat label={t("trace.intent.promptTokens")} val={trace.intent.prompt_tokens?.total ?? "—"} />
            </div>
          )}
        </TraceSection>
      )}

      <FindingsSection findings={findings} />

      <TraceSection icon="FileText" title={t("trace.promptAssembly")} defaultOpen={false}>
        <PromptBlock label={t("trace.prompt.system")} text={trace.prompt_assembly.system} color={PROMPT_COLORS.system} />
        {trace.prompt_assembly.intent != null && (
          <PromptBlock
            label={t("trace.prompt.intent")}
            text={trace.prompt_assembly.intent}
            color={PROMPT_COLORS.intent}
          />
        )}
        {trace.prompt_assembly.skills != null && (
          <PromptBlock
            label={t("trace.prompt.skills")}
            text={trace.prompt_assembly.skills}
            color={PROMPT_COLORS.skills}
            tokens={skills.length > 0 ? skillTokens : undefined}
          />
        )}
        {trace.prompt_assembly.specs != null && (
          <PromptBlock
            label={t("trace.prompt.specs")}
            text={trace.prompt_assembly.specs}
            color={PROMPT_COLORS.specs}
            tokens={specsInPrompt.length > 0 ? specTokens : undefined}
          />
        )}
        {trace.prompt_assembly.memory != null && (
          <PromptBlock label={t("trace.prompt.memory")} text={trace.prompt_assembly.memory} color={PROMPT_COLORS.memory} />
        )}
        {trace.prompt_assembly.repo_map != null && (
          <PromptBlock label={t("trace.prompt.repoMap")} text={trace.prompt_assembly.repo_map} color={PROMPT_COLORS.repoMap} />
        )}
        {trace.prompt_assembly.callers != null && (
          <PromptBlock label={t("trace.prompt.callers")} text={trace.prompt_assembly.callers} color={PROMPT_COLORS.callers} />
        )}
        <PromptBlock label={t("trace.prompt.user")} text={trace.prompt_assembly.user} color={PROMPT_COLORS.user} />
      </TraceSection>

      <TraceSection
        icon="Wrench"
        title={t("trace.toolCalls")}
        right={<Badge color="var(--text-muted)">{trace.tool_calls.length}</Badge>}
      >
        {trace.tool_calls.length === 0 ? (
          <span style={s.noToolCalls}>{t("trace.noToolCalls")}</span>
        ) : (
          trace.tool_calls.map((tc, i) => <ToolCallRow key={i} tc={tc} />)
        )}
      </TraceSection>

      <TraceSection icon="Code" title={t("trace.rawOutput")} defaultOpen={false}>
        <pre className="mono" style={s.rawPre}>
          {trace.raw_output || "—"}
        </pre>
      </TraceSection>
    </>
  );
}
