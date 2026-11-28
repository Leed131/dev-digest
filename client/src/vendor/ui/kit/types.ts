import { type IconName } from "../icons";

export type TabDef = string | { key: string; label: string; icon?: IconName; count?: number };

export interface DropdownItemDef {
  label?: string;
  icon?: IconName;
  hint?: string;
  muted?: boolean;
  divider?: boolean;
  onClick?: () => void;
  /** Optional trailing remove (trash) action shown on the right of the row. */
  onRemove?: () => void;
  /** Accessible label/tooltip for the trailing remove action. */
  removeLabel?: string;
  /** When set, the row renders a leading checkbox in this state (menuitemcheckbox). */
  checked?: boolean;
  /** Keep the menu open after this row is clicked (e.g. toggling a checkbox). */
  keepOpen?: boolean;
  /** Non-interactive section heading (small upper-case label). */
  heading?: boolean;
  /** Disabled row: rendered dimmed, click does nothing. */
  disabled?: boolean;
}
