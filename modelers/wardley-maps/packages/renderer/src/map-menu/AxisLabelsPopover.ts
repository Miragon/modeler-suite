import {
  DEFAULT_EVOLUTION_LABELS,
  EVOLUTION_PRESETS,
  normalizeEvolutionLabels,
} from "@miragon/wardley-schema-model";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import { isKeyOnHiddenTarget } from "../a11y/index.js";
import { isImeCompositionKey } from "../label-editing/index.js";
import type { Modeler } from "../viewer/index.js";
import { dialogButton } from "./dialog.js";
import {
  Popover,
  type PopoverChrome,
  type PopoverEnd,
  type PopoverHandle,
  type PopoverParts,
} from "./popover.js";

const CUSTOM = "custom";

/** The fields of the axis labels popover and the labels they preview. */
class AxisLabelsFields implements PopoverParts {
  readonly className = "wardley-axis-labels";
  readonly title = "X-axis labels";
  readonly #modeler: Modeler;
  readonly #preset = AxisLabelsFields.#presetSelect();
  readonly #inputs = [1, 2, 3, 4].map(() => {
    const input = ChromeElement.of("input", "");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    return input;
  });
  #labelsAtOpen: readonly string[] = DEFAULT_EVOLUTION_LABELS;
  #previewed = false;

  constructor(modeler: Modeler) {
    this.#modeler = modeler;
  }

  build(body: HTMLElement, footer: HTMLElement, done: () => void): void {
    const hint = ChromeElement.of("p", "wardley-popover-hint");
    const source = ChromeElement.of("a", "wardley-popover-link", "Learn Wardley Mapping");
    source.href = "https://learnwardleymapping.com/landscape/";
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    hint.append("Label sets from ", source, ". Pick a set, or name each stage.");
    body.append(Popover.field("Preset", this.#preset).wrapper, hint);
    this.#inputs.forEach((input, index) =>
      body.append(Popover.field(`Stage ${index + 1}`, input).wrapper),
    );
    const reset = dialogButton("Reset to default", "ghost");
    const doneButton = dialogButton("Done", "secondary");
    footer.append(reset, doneButton);

    this.#preset.addEventListener("change", () => {
      const choice = EVOLUTION_PRESETS.find((candidate) => candidate.id === this.#preset.value);
      if (!choice) return; // "Custom" keeps the fields as they are
      this.#fill(choice.labels);
      this.#preview();
    });
    for (const input of this.#inputs) {
      input.addEventListener("input", () => this.#preview());
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || isImeCompositionKey(event) || isKeyOnHiddenTarget(event))
          return;
        event.preventDefault();
        done();
      });
    }
    reset.addEventListener("click", (event) => {
      if (isKeyOnHiddenTarget(event)) return;
      this.#fill(DEFAULT_EVOLUTION_LABELS);
      this.#preview();
    });
    doneButton.addEventListener("click", (event) => {
      if (!isKeyOnHiddenTarget(event)) done();
    });
  }

  opened(): HTMLElement | undefined {
    this.#labelsAtOpen =
      this.#modeler.exportMap().config.evolutionLabels ?? DEFAULT_EVOLUTION_LABELS;
    this.#previewed = false;
    this.#fill(this.#labelsAtOpen);
    return this.#inputs[0];
  }

  closed(end: PopoverEnd): void {
    if (!this.#previewed || end === "import") return;
    this.#previewed = false;
    // Committing the labels at open puts them back without an undo step.
    this.#modeler.setEvolutionLabels(
      end === "done" ? this.#typedLabels() : normalizeEvolutionLabels(this.#labelsAtOpen),
    );
  }

  #fill(labels: readonly string[]): void {
    this.#inputs.forEach((input, index) => (input.value = labels[index] ?? ""));
    this.#preset.value = AxisLabelsFields.#presetIdFor(labels);
  }

  #typedLabels() {
    return normalizeEvolutionLabels(this.#inputs.map((input) => input.value));
  }

  #preview(): void {
    this.#previewed = true;
    const labels = this.#typedLabels();
    this.#modeler.setEvolutionLabels(labels, { transient: true });
    this.#preset.value = AxisLabelsFields.#presetIdFor(labels ?? DEFAULT_EVOLUTION_LABELS);
  }

  static #presetSelect(): HTMLSelectElement {
    const preset = ChromeElement.of("select", "");
    for (const choice of EVOLUTION_PRESETS) {
      const option = ChromeElement.of("option", "", choice.name);
      option.value = choice.id;
      option.title = choice.labels.join(" · ");
      preset.append(option);
    }
    const custom = ChromeElement.of("option", "", "Custom");
    custom.value = CUSTOM;
    preset.append(custom);
    return preset;
  }

  /** Which preset the evolution labels of a map are. */
  static #presetIdFor(labels: readonly string[]): string {
    return (
      EVOLUTION_PRESETS.find((preset) => preset.labels.every((label, i) => label === labels[i]))
        ?.id ?? CUSTOM
    );
  }
}

/**
 * "X-axis labels…" (guide §5.4): a preset or four free stage names. Typing previews on the axis
 * without touching the document; closing commits ONE edit, so the document gets one change and
 * an IDE one undo step per session. An import while it is open closes it without committing, and
 * so does a canvas that turns read-only, after putting the previous labels back.
 */
export function createAxisLabelsPopover(chrome: PopoverChrome, modeler: Modeler): PopoverHandle {
  return new Popover(chrome, new AxisLabelsFields(modeler)).followingMap(modeler);
}
