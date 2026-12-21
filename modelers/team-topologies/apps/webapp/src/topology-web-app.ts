import {
  SHORTCUTS_DIALOG_KEY,
  createTitleDialog,
  diagramMenu,
  diagramShortcuts,
  renderLegend,
  type TitleDialog,
  type TtModeling,
} from "@miragon/team-topologies-renderer";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import tokens from "@miragon/team-topologies-renderer/theme/cd-tokens.generated.json";
import { makeRoomForLegend, mountInspector } from "@miragon/team-topologies-ui";
import type { MenuGroups, ShellHandle } from "@miragon/modeler-shell";
import { startWebModeler, type WebModelerApp } from "@miragon/modeler-shell/web";
import { TopologyKeys } from "./app-keys";
import { LzStringLinkCodec } from "./io/link-codec";
import { BrowserDiagramStore, LegendPreference } from "./persistence";
import { STORAGE_FULL_TEXT, TOPOLOGY_TEXTS, TabTitle } from "./texts";
import { TopologyCanvas } from "./topology-canvas";
import { Topology } from "@miragon/team-topologies-schema-model";

const DIAGRAM_NAME = "Team Topologies diagram";
const REPOSITORY_URL =
  "https://github.com/Miragon/modeler-suite/tree/main/modelers/team-topologies";
/** Extensions for the picker and the drop; the MIME type decides while a file is dragged (guide §9). */
const FILE_TYPES = [".tt", ".ttm.json", ".json", "application/json"];
/** The address follows the diagram this long after the last change. */
const LINK_DELAY_MS = 600;
/** Browsers and proxies handle longer addresses poorly: such a link stays out of the address bar. */
const LONGEST_LINK_PAYLOAD = 30_000;
/** Guide §10.7: the ground of "Export as PNG" for a notation without a plot. */
const PNG_BACKGROUND = tokens.hell["--cd-ui-grund"];

export type TopologyApp = WebModelerApp<TopologyCanvas>;

/** The web app: the shell's `startWebModeler` around a `TopologyCanvas`, plus this app's own parts. */
export class TopologyWebApp {
  readonly #store = new BrowserDiagramStore({
    onPreviousKept: () => this.#refreshMenu(),
    onFull: () => this.#announceFullStorage(),
  });
  readonly #legend = new LegendPreference();
  readonly #tabTitle = new TabTitle();
  #canvas: TopologyCanvas | undefined;
  #app: TopologyApp | undefined;
  #titleDialog: TitleDialog | undefined;

  async start(root: HTMLElement, kometUrl: string): Promise<TopologyApp> {
    const app = await startWebModeler(root, {
      notation: teamTopologiesNotation,
      canvas: (chrome) => {
        this.#canvas = new TopologyCanvas(chrome, () => this.#store.documentShown());
        return this.#canvas;
      },
      startScreen: { ...__START_SCREEN__, komet: kometUrl },
      documentNoun: "diagram",
      newTitle: Topology.empty().document.title,
      tabTitle: (diagramTitle) => this.#tabTitle.of(diagramTitle),
      fileTypes: FILE_TYPES,
      fileBase: "team-topology",
      pictureBackground: PNG_BACKGROUND,
      legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
      menu: (current) => this.#menu(current),
      saveAs: {
        suffix: ".ttm.json",
        mimeType: "application/json",
        text: () => this.#requireCanvas().fileText(),
      },
      link: {
        codec: new LzStringLinkCodec(),
        delayMs: LINK_DELAY_MS,
        longestHash: "#d=".length + LONGEST_LINK_PAYLOAD,
        keepsBrokenLink: true,
      },
      store: this.#store,
      problems: "import-until-removed",
      texts: TOPOLOGY_TEXTS,
      chrome: {
        messages: { canvas: DIAGRAM_NAME },
        legend: {
          render: renderLegend,
          open: this.#legend.read(),
          onToggle: (open) => {
            // A bottom sheet hides the legend; asking for the legend closes the sheet.
            if (open) makeRoomForLegend(this.#selection());
            this.#legend.write(open);
          },
        },
        inspector: { label: "Properties" },
        // Guide §8 (design system 1.23.0): an empty diagram after the start screen shows the
        // empty-file hint, without "Insert example": the File group's "Show example" opens it.
        emptyHint: {},
      },
    });
    this.#app = app;
    this.#mountOwnParts(app);
    return app;
  }

  #selection(): Parameters<typeof makeRoomForLegend>[0] {
    return this.#requireCanvas().modeler.get("selection");
  }

  #requireCanvas(): TopologyCanvas {
    if (!this.#canvas) throw new Error("The canvas is not built yet.");
    return this.#canvas;
  }

  #mountOwnParts(app: TopologyApp): void {
    const { modeler } = app.canvas;
    if (!app.shell.inspector) throw new Error("The shell mounted no inspector slot.");
    const inspector = mountInspector(app.shell.inspector, modeler);
    const titleDialog = createTitleDialog(app.shell, {
      title: () => app.canvas.title(),
      setTitle: (title) => modeler.get<TtModeling>("ttModeling").setTitle(title),
    });
    this.#titleDialog = titleDialog;
    const keys = new TopologyKeys(window, {
      chromeRoot: app.shell.root,
      canvasSvg: TopologyWebApp.#canvasSvgOf(app.canvas),
      startScreenShown: () => app.shell.isEmptyStateShown(),
      canUndo: () => modeler.canUndo(),
      undo: () => modeler.undo(),
      redo: () => modeler.redo(),
      showShortcuts: () => TopologyWebApp.#showShortcuts(app.shell),
    });
    modeler.on("diagram.destroy", () => {
      keys.detach();
      titleDialog.destroy();
      inspector.destroy();
    });
  }

  /** The shell's File group takes no entries, so "Restore previous diagram" leads the Model group. */
  #menu(app: TopologyApp): MenuGroups {
    const groups = diagramMenu({
      editTitle: () => this.#titleDialog?.open(),
      exports: {
        png: { onSelect: () => void app.exportPicture("png") },
        svg: { onSelect: () => void app.exportPicture("svg") },
        json: { onSelect: () => app.exportText(), shortcut: app.saveShortcut },
      },
      showKeyboardShortcuts: () => TopologyWebApp.#showShortcuts(app.shell),
      shortcutsKey: SHORTCUTS_DIALOG_KEY,
    });
    if (!this.#store.previousAvailable) return groups;
    return {
      ...groups,
      model: [
        {
          kind: "action",
          id: "restore-previous",
          label: "Restore previous diagram",
          onSelect: () => void this.#restorePreviousDiagram(app),
        },
        ...groups.model,
      ],
    };
  }

  #refreshMenu(): void {
    if (this.#app) this.#app.shell.menu.setGroups(this.#menu(this.#app));
  }

  /** Swaps the shown diagram and the previous one, so a second restore takes it back. */
  async #restorePreviousDiagram(app: TopologyApp): Promise<void> {
    const previous = this.#store.takePrevious();
    if (previous.status !== "ok") {
      if (previous.status === "corrupt") {
        console.warn("[tt-modeler] Ignoring a damaged previous diagram:", previous.detail);
      }
      this.#refreshMenu();
      app.shell.toast({
        status: "danger",
        text: "The previous diagram is no longer stored in this browser, so it can't be restored.",
      });
      return;
    }
    try {
      await app.openText(JSON.stringify(previous.document));
    } catch (error) {
      console.error("[tt-modeler] Could not display the diagram:", error);
      app.shell.toast({
        status: "danger",
        text: "Couldn't display this diagram, so your current one stays. Details in the console.",
      });
    }
  }

  #announceFullStorage(): void {
    const app = this.#app;
    app?.shell.toast({
      status: "danger",
      text: STORAGE_FULL_TEXT,
      action: { label: "Export JSON", onSelect: () => app.exportText() },
    });
  }

  static #showShortcuts(shell: ShellHandle): void {
    shell.showShortcutsDialog(diagramShortcuts(shell, { fileKeys: true }));
  }

  /** The `<svg>` diagram-js puts into its own container, inside the one the modeler was given. */
  static #canvasSvgOf(canvas: TopologyCanvas): SVGSVGElement {
    const container = canvas.modeler.get<{ getContainer(): HTMLElement }>("canvas").getContainer();
    const svg = container.querySelector<SVGSVGElement>(":scope > svg");
    if (!svg) throw new Error("The canvas has no <svg>.");
    return svg;
  }

  static launch(root: HTMLElement, kometUrl: string): Promise<TopologyApp> {
    return new TopologyWebApp().start(root, kometUrl);
  }
}
