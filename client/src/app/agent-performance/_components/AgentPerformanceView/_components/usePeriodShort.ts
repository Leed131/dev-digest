import { useTranslations } from "next-intl";
import type { Period } from "@/lib/period";

/** Period suffix for labels: "30D", "1D" or "range". */
export function usePeriodShort(period: Period): string {
  const t = useTranslations("agentPerformance.period");
  return period.kind === "days" ? t("short", { days: period.days }) : t("shortCustom");
}
