import type { ReactElement, ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import { cx } from "./cx";
import s from "./Overlay.module.css";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface MenuProps {
  trigger: ReactElement;
  items: Array<MenuItem | "separator" | { heading: string }>;
  align?: "start" | "center" | "end";
}

/** Overflow / actions menu. Keyboard navigable via Radix. */
export function Menu({ trigger, items, align = "end" }: MenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={s.menu} align={align} sideOffset={6} collisionPadding={8}>
          {items.map((item, i) => {
            if (item === "separator") return <DropdownMenu.Separator key={i} className={s.menuSeparator} />;
            if ("heading" in item)
              return (
                <DropdownMenu.Label key={i} className={s.menuLabel}>
                  {item.heading}
                </DropdownMenu.Label>
              );
            return (
              <DropdownMenu.Item
                key={i}
                className={cx(s.menuItem, item.danger && s.dangerItem)}
                onSelect={item.onSelect}
                disabled={item.disabled}
              >
                {item.icon}
                {item.label}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
