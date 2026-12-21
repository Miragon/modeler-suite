/** `vscode.TabInputCustom` as far as a restored tab is read. */
export interface CustomTabInputLike<Uri> {
  readonly uri: Uri;
  readonly viewType: string;
}

/** `vscode.Tab` as far as a restored tab is looked for. */
export interface TabLike {
  readonly input: unknown;
  readonly group: { readonly viewColumn: number };
}

/** `vscode.TabGroup` as far as a restored tab is looked for. */
export interface TabGroupLike {
  readonly tabs: readonly TabLike[];
  readonly activeTab: TabLike | undefined;
}

/**
 * A class of the `vscode` namespace as far as `instanceof` needs it: its constructor is VS Code's
 * own, often private, so the type names what an instance is and that it can be asked.
 */
export interface VsCodeClassLike<Instance> {
  readonly prototype: Instance;
  [Symbol.hasInstance](value: unknown): boolean;
}

/**
 * The parts of the `vscode` namespace `EditorCommandTargets` uses: the tab groups, `vscode.openWith`
 * and the two classes it tells apart with `instanceof`. `Uri` is the extension's own `vscode.Uri`,
 * which it hands back.
 */
export interface VsCodeCommandTargetsLike<Uri> {
  readonly window: {
    readonly tabGroups: {
      readonly activeTabGroup: TabGroupLike;
      readonly all: readonly TabGroupLike[];
    };
  };
  readonly commands: {
    executeCommand(command: string, ...rest: unknown[]): PromiseLike<unknown>;
  };
  readonly Uri: VsCodeClassLike<Uri>;
  readonly TabInputCustom: VsCodeClassLike<CustomTabInputLike<Uri>>;
}

/**
 * The document an editor command means: the resource VS Code passes when the command runs from the
 * explorer or an editor title, or a tab of the modeler VS Code restored after a reload.
 */
export class EditorCommandTargets<Uri> {
  constructor(private readonly vscode: VsCodeCommandTargetsLike<Uri>) {}

  /**
   * The resource of an editor title button or the explorer's context menu; the Command Palette, a
   * keybinding and a walkthrough link pass none, or something that is no URI.
   */
  resourceOf(argument: unknown): Uri | undefined {
    return EditorCommandTargets.#isInstance(argument, this.vscode.Uri) ? argument : undefined;
  }

  /**
   * Shows a tab of one of `viewTypes` that VS Code restored after a reload and returns its document.
   * VS Code resolves a restored tab only once it is shown, so until then the modeler's editor knows
   * no panel of it. A tab in the active group comes first (the walkthrough is restored in front of
   * it), then the tab each group shows, then any other.
   */
  async revealRestoredTab(...viewTypes: readonly string[]): Promise<Uri | undefined> {
    const { activeTabGroup, all } = this.vscode.window.tabGroups;
    const tabs = [
      ...activeTabGroup.tabs,
      ...all.flatMap((group) => (group.activeTab ? [group.activeTab] : [])),
      ...all.flatMap((group) => group.tabs),
    ];
    for (const tab of tabs) {
      const input = tab.input;
      if (
        EditorCommandTargets.#isInstance(input, this.vscode.TabInputCustom) &&
        viewTypes.includes(input.viewType)
      ) {
        await this.vscode.commands.executeCommand(
          "vscode.openWith",
          input.uri,
          input.viewType,
          tab.group.viewColumn,
        );
        return input.uri;
      }
    }
    return undefined;
  }

  static #isInstance<Instance>(value: unknown, type: VsCodeClassLike<Instance>): value is Instance {
    return value instanceof type;
  }
}
