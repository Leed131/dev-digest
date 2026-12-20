import React from "react";

/** Selectable card used for targets, post-as modes and install methods. */
export function OptionCard({
  selected,
  disabled,
  onSelect,
  title,
  description,
  badge,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      onClick={disabled ? undefined : onSelect}
      style={{
        textAlign: "left",
        padding: "12px 14px",
        borderRadius: 10,
        border: `1px solid ${selected ? "var(--accent)" : "var(--border-strong)"}`,
        background: selected ? "var(--accent-soft, var(--bg-hover))" : "var(--bg-surface)",
        color: "var(--text-primary)",
        opacity: disabled ? 0.55 : 1,
        cursor: disabled ? "not-allowed" : "pointer",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
        {title}
        {badge}
      </span>
      {description && <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{description}</span>}
    </button>
  );
}

export const errorStyle: React.CSSProperties = {
  color: "var(--danger, #d14343)",
  fontSize: 13,
  marginTop: 10,
};
