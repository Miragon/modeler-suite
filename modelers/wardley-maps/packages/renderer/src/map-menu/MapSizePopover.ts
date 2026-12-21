import {
  MAP_SIZE_PRESETS,
  PLOT_MAX,
  PLOT_MIN,
  parsePlotLength,
  plotLengthMessage,
} from "@miragon/wardley-schema-model";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import { isKeyOnHiddenTarget } from "../a11y/index.js";
import type { Modeler } from "../viewer/index.js";
import type { MapSizeInfo } from "../viewer/index.js";
import { dialogButton } from "./dialog.js";
import {
  Popover,
  type PopoverChrome,
  type PopoverEnd,
  type PopoverHandle,
  type PopoverParts,
} from "./popover.js";

const CUSTOM = "custom";

/** The size the popover last drew; `undefined` = the default size without a `size` line. */
type Target = { width: number; height: number } | undefined;

/** The fields of the map size popover and the size they show. */
class MapSizeFields implements PopoverParts {
  readonly className = "wardley-map-size";
  readonly title = "Map size";
  readonly #modeler: Modeler;
  readonly #preset = MapSizeFields.#presetSelect();
  readonly #width = MapSizeFields.#numberInput(PLOT_MIN.width, PLOT_MAX.width);
  readonly #height = MapSizeFields.#numberInput(PLOT_MIN.height, PLOT_MAX.height);
  readonly #reset = dialogButton("Reset to default", "ghost");
  readonly #sizeField = Popover.field("Size", this.#preset);
  readonly #widthField = Popover.field("Width", this.#width);
  readonly #heightField = Popover.field("Height", this.#height);
  #atOpen: MapSizeInfo | undefined;
  #target: { size: Target } | undefined;

  constructor(modeler: Modeler) {
    this.#modeler = modeler;
  }

  build(body: HTMLElement, footer: HTMLElement, done: () => void): void {
    const lengths = ChromeElement.of("div", "wardley-field-row");
    const times = ChromeElement.of("span", "wardley-field-times", "×");
    times.setAttribute("aria-hidden", "true");
    lengths.append(this.#widthField.wrapper, times, this.#heightField.wrapper);
    const hint = ChromeElement.of(
      "p",
      "wardley-popover-hint",
      "Or drag the plot’s right or bottom edge.",
    );
    body.append(this.#sizeField.wrapper, lengths, hint);
    const doneButton = dialogButton("Done", "secondary");
    doneButton.addEventListener("click", (event) => {
      if (!isKeyOnHiddenTarget(event)) done();
    });
    footer.append(this.#reset, doneButton);

    this.#preset.addEventListener("change", () => {
      const choice = MAP_SIZE_PRESETS.find((candidate) => candidate.id === this.#preset.value);
      if (choice) this.#preview({ width: choice.width, height: choice.height });
      else this.#width.focus();
    });
    this.#width.addEventListener("change", () => this.#applyLength(this.#width, "width"));
    this.#height.addEventListener("change", () => this.#applyLength(this.#height, "height"));
    this.#reset.addEventListener("click", (event) => {
      if (isKeyOnHiddenTarget(event)) return;
      // Reset disables itself, which would drop the focus out of the popover.
      this.#preset.focus();
      this.#preview(undefined);
    });
  }

  opened(): HTMLElement {
    this.#atOpen = this.#modeler.getMapSize();
    this.#target = undefined;
    this.#show(this.#atOpen);
    return this.#preset;
  }

  closed(end: PopoverEnd): void {
    const previewed = this.#target;
    this.#target = undefined;
    // An import already dropped the preview together with the map it was drawn on.
    if (!previewed || end === "import") return;
    // Committing the size at open puts it back without an undo step.
    const size = end === "done" ? previewed.size : MapSizeFields.#sizeOf(this.#atOpen);
    void (size ? this.#modeler.setMapSize(size.width, size.height) : this.#modeler.resetMapSize());
  }

  #show(size: MapSizeInfo): void {
    this.#preset.value = size.presetId ?? CUSTOM;
    this.#width.value = String(size.width);
    this.#height.value = String(size.height);
    this.#reset.disabled = !size.isExplicit;
    this.#widthField.clearError();
    this.#heightField.clearError();
  }

  #preview(size: Target): void {
    this.#target = { size };
    const applied = size
      ? this.#modeler.setMapSize(size.width, size.height, { transient: true })
      : this.#modeler.resetMapSize({ transient: true });
    void applied.then(() => this.#show(this.#modeler.getMapSize()));
  }

  #applyLength(input: HTMLInputElement, axis: "width" | "height"): void {
    const fieldOf = axis === "width" ? this.#widthField : this.#heightField;
    const length = parsePlotLength(input.value, axis);
    if (length === undefined) {
      fieldOf.showError(plotLengthMessage(axis));
      return;
    }
    fieldOf.clearError();
    const current = this.#modeler.getMapSize();
    if (length === current[axis]) return;
    this.#preview({ width: current.width, height: current.height, [axis]: length });
  }

  static #presetSelect(): HTMLSelectElement {
    const preset = ChromeElement.of("select", "");
    for (const choice of MAP_SIZE_PRESETS) {
      const option = ChromeElement.of(
        "option",
        "",
        `${choice.name} (${choice.width} × ${choice.height})`,
      );
      option.value = choice.id;
      preset.append(option);
    }
    const custom = ChromeElement.of("option", "", "Custom");
    custom.value = CUSTOM;
    preset.append(custom);
    return preset;
  }

  static #numberInput(min: number, max: number): HTMLInputElement {
    const input = ChromeElement.of("input", "");
    input.type = "number";
    input.inputMode = "numeric";
    input.min = String(min);
    input.max = String(max);
    input.step = "10";
    return input;
  }

  static #sizeOf(info: MapSizeInfo | undefined): Target {
    return info?.isExplicit ? { width: info.width, height: info.height } : undefined;
  }
}

/**
 * "Map size…" (guide §5.4): presets, a custom width × height and a reset to the default size. Every
 * choice is drawn at once as a preview without an undo step; closing writes ONE edit (none when the
 * map ends at the size it had). An import while it is open closes it without writing, and so does
 * a canvas that turns read-only, after putting the previous size back.
 */
export function createMapSizePopover(chrome: PopoverChrome, modeler: Modeler): PopoverHandle {
  return new Popover(chrome, new MapSizeFields(modeler)).followingMap(modeler);
}
