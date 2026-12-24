"use client";

import React, { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Dropdown } from "@devdigest/ui";
import { toDateInput, validateRange, type Period } from "@/lib/period";
import { s } from "./styles";

/** 1 day / 30 days / custom range. A custom range is applied only when valid. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (period: Period) => void }) {
  const t = useTranslations("agentPerformance.period");
  const [editing, setEditing] = useState(false);

  const trigger = useRef<HTMLDivElement>(null);

  const closeForm = () => {
    setEditing(false);
    trigger.current?.querySelector("button")?.focus();
  };

  const pickDays = (days: 1 | 30) => {
    setEditing(false);
    onChange({ kind: "days", days });
  };

  const label =
    value.kind === "days" ? t("days", { count: value.days }) : t("range", { from: value.from, to: value.to });

  return (
    <div style={s.wrap}>
      {editing && (
        <RangeForm
          initial={value}
          onCancel={closeForm}
          onApply={(from, to) => {
            closeForm();
            onChange({ kind: "custom", from, to });
          }}
        />
      )}
      <div ref={trigger}>
        <Dropdown
          align="right"
          width={180}
          trigger={
            <Button icon="Calendar" aria-label={t("trigger", { period: label })}>
              {label}
            </Button>
          }
          items={[
            { label: t("days", { count: 1 }), onClick: () => pickDays(1) },
            { label: t("days", { count: 30 }), onClick: () => pickDays(30) },
            { label: t("custom"), onClick: () => setEditing(true) },
          ]}
        />
      </div>
    </div>
  );
}

function RangeForm({
  initial,
  onApply,
  onCancel,
}: {
  initial: Period;
  onApply: (from: string, to: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("agentPerformance.period");
  const today = toDateInput(new Date());
  const [from, setFrom] = useState(initial.kind === "custom" ? initial.from : "");
  const [to, setTo] = useState(initial.kind === "custom" ? initial.to : today);
  const error = validateRange(from, to, new Date());

  return (
    <form
      style={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (error === null) onApply(from, to);
      }}
    >
      <input autoFocus type="date" aria-label={t("from")} value={from} max={today} onChange={(e) => setFrom(e.target.value)} style={s.date} />
      <span style={s.dash}>–</span>
      <input type="date" aria-label={t("to")} value={to} max={today} onChange={(e) => setTo(e.target.value)} style={s.date} />
      <Button kind="primary" type="submit" disabled={error !== null}>
        {t("apply")}
      </Button>
      <Button kind="ghost" type="button" onClick={onCancel}>
        {t("cancel")}
      </Button>
      {error !== null && error !== "incomplete" && (
        <span role="alert" style={s.error}>
          {t(`errors.${error}`)}
        </span>
      )}
    </form>
  );
}
