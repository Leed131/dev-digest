import { useState } from "react";
import type { Sort } from "../helpers";

export interface TableView {
  sort: Sort;
  expanded: ReadonlySet<string>;
  setSort: (sort: Sort) => void;
  toggle: (rowKey: string) => void;
}

/** Sort order and open rows; held above the table so a period change keeps them. */
export function useTableView(): TableView {
  const [sort, setSort] = useState<Sort>({ key: "accept", desc: true });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (rowKey: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(rowKey)) next.add(rowKey);
      return next;
    });
  return { sort, expanded, setSort, toggle };
}
