/* PR list — /repos/:repoId/pulls. Thin entry: the screen lives in
   _components/PullsView (GET /repos/:id/pulls; status and sort in ?status&sort). */
"use client";

import { useParams } from "next/navigation";
import { PullsView } from "./_components/PullsView";

export default function PullsPage() {
  const { repoId } = useParams<{ repoId: string }>();
  return <PullsView repoId={repoId} />;
}
