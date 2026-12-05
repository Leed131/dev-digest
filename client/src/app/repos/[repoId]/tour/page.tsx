/* Onboarding Tour — /repos/:repoId/tour[?view=shared]. Thin entry: the screen
   lives in _components/OnboardingTourView. */
"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { OnboardingTourView } from "./_components/OnboardingTourView";

function TourRoute() {
  const { repoId } = useParams<{ repoId: string }>();
  const params = useSearchParams();
  return <OnboardingTourView repoId={repoId} shared={params.get("view") === "shared"} />;
}

export default function OnboardingTourPage() {
  return (
    <Suspense fallback={null}>
      <TourRoute />
    </Suspense>
  );
}
