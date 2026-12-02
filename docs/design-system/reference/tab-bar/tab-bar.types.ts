import { ColearnIconsId } from "design-system/foundation/icon-font/colearn-icons";
import { TabBarItemVariant } from "./tab-bar-item/tab-bar-item.types";

export interface TabBarOption {
  value: string;
  label: string;
  icon?: ColearnIconsId;
  badge?: string | number;
  disabled?: boolean;
}

export interface TabBarProps {
  items: TabBarOption[];
  value: string;
  onChange: (value: string) => void;
  variant?: TabBarItemVariant;
  fullWidth?: boolean;
  "aria-label"?: string;
}
