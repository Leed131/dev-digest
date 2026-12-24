/* hooks/usePeriodParam.ts — reporting period stored in the page URL. */
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parsePeriod, withPeriod, type Period } from "../period";

export function usePeriodParam(): [Period, (period: Period) => void] {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const setPeriod = (period: Period) => {
    const next = withPeriod(new URLSearchParams(params.toString()), period);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return [parsePeriod(params), setPeriod];
}
