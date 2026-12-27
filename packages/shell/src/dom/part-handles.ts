import type { WebAppearanceController } from "./feedback/web-appearance.js";
import type { ShellInspector } from "./inspector.js";
import type { Ledger } from "./ledger.js";
import type { ShellLegend } from "./legend.js";
import type { ShellMenu } from "./menu.js";
import type { ShellTooltip } from "./tooltip.js";
import type {
  AppearanceHandle,
  InspectorHandle,
  LegendHandle,
  MenuHandle,
  PrimaryActionHandle,
  TooltipHandle,
} from "./types.js";
import type { WebPrimaryAction } from "./web/primary.js";

/**
 * The handles a mounted shell hands out for its parts: each change does nothing once the shell is
 * destroyed.
 */
export class PartHandles {
  constructor(private readonly ledger: Ledger) {}

  menu(menu: ShellMenu): MenuHandle {
    const ledger = this.ledger;
    return {
      trigger: menu.trigger,
      dropdown: menu.dropdown,
      isOpen: () => menu.isOpen(),
      open: (focus) => menu.open(focus),
      close: (closeOptions) => menu.close(closeOptions),
      refresh: () => menu.refresh(),
      setGroups: (groups) => {
        if (!ledger.isClosed) menu.setGroups(groups);
      },
    };
  }

  tooltip(tooltip: ShellTooltip): TooltipHandle {
    const ledger = this.ledger;
    return {
      attach: (control, content) => (ledger.isClosed ? () => {} : tooltip.attach(control, content)),
      hide: () => tooltip.hide(),
    };
  }

  legend(legend: ShellLegend | undefined): LegendHandle | undefined {
    const ledger = this.ledger;
    return (
      legend && {
        element: legend.element,
        body: legend.body,
        isOpen: () => legend.isOpen(),
        setOpen: (open) => {
          if (!ledger.isClosed) legend.setOpen(open);
        },
        toggle: () => {
          if (!ledger.isClosed) legend.toggle();
        },
      }
    );
  }

  primary(primary: WebPrimaryAction | undefined): PrimaryActionHandle | undefined {
    const ledger = this.ledger;
    return (
      primary && {
        element: primary.element,
        isCollapsed: () => primary.isCollapsed(),
        refresh: () => {
          if (!ledger.isClosed) primary.refresh();
        },
      }
    );
  }

  /** `onChoice` runs after a choice applied: the menu's radio group follows it. */
  appearance(
    appearance: WebAppearanceController | undefined,
    onChoice: () => void,
  ): AppearanceHandle | undefined {
    const ledger = this.ledger;
    return appearance
      ? {
          choice: () => appearance.choice(),
          setChoice: (choice) => {
            if (ledger.isClosed) return;
            appearance.setChoice(choice);
            onChoice();
          },
        }
      : undefined;
  }

  /** `beforeClose` moves the focus out of an open inspector that is about to close. */
  inspector(
    inspector: ShellInspector | undefined,
    beforeClose: (element: HTMLElement) => void,
  ): InspectorHandle | undefined {
    const ledger = this.ledger;
    return (
      inspector && {
        element: inspector.element,
        isOpen: () => inspector.isOpen(),
        open: () => {
          if (!ledger.isClosed) inspector.open();
        },
        close: () => {
          if (ledger.isClosed) return;
          if (inspector.isOpen()) beforeClose(inspector.element);
          inspector.close();
        },
      }
    );
  }
}
