/**
 * The inspector edits the one selected element through the modeling services, so every change is
 * one undo step; a multi-selection gets a summary with a delete action.
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Trash, X } from "lucide-react";
import {
  INTERACTION_MODES,
  INTERACTION_MODE_SPECS,
  TEAM_TYPES,
  TEAM_TYPE_SPECS,
  type InteractionMode,
  type TeamType,
} from "@miragon/team-topologies-schema-model";
import type {
  Modeler,
  TtAnnotation,
  TtElement,
  TtFlow,
  TtInteraction,
  TtModeling,
  TtTeam,
} from "@miragon/team-topologies-renderer";
import {
  isTtAnnotation,
  isTtAssociation,
  isTtElement,
  isTtFlow,
  isTtInteraction,
  isTtTeam,
} from "@miragon/team-topologies-renderer";
import type Canvas from "diagram-js/lib/core/Canvas";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { CommitInput } from "../CommitInput";
import { Icon } from "../Icon";
import { ImeKeyPress } from "../imeKeyPress";
import { AnnotationIcon, FlowIcon, InteractionIcon, TeamIcon } from "../ShapeIcon";
import { ColorField } from "./ColorField";
import { SelectionGlide, useKeepSelectionVisible } from "./keepSelectionVisible";
import { useModelerSelection } from "../useModelerSelection";

interface Modeling {
  removeElements(elements: Element[]): void;
}

/** The modeler's services a panel edits through, each handing the keyboard focus back to the canvas. */
class InspectorServices {
  readonly ttModeling: TtModeling;
  readonly #modeler: Modeler;
  readonly #canvas: Canvas;

  constructor(modeler: Modeler) {
    this.#modeler = modeler;
    this.#canvas = modeler.get<Canvas>("canvas");
    this.ttModeling = modeler.get<TtModeling>("ttModeling");
  }

  /** The panel unmounts with the selection, so the focus moves on to the canvas. */
  readonly removeAndFocusCanvas = (elements: Element[]) => {
    this.#modeler.get<Modeling>("modeling").removeElements(elements);
    this.#canvas.focus();
  };

  readonly closeAndFocusCanvas = () => {
    this.#modeler.get<Selection>("selection").select(null);
    this.#canvas.focus();
  };

  /**
   * The canvas keys act only while it has the focus: a field that blurred on Enter, or a button that
   * removed itself (Safari and Firefox on macOS focus no clicked button), would leave it on `<body>`.
   */
  readonly focusCanvas = () => this.#canvas.focus();
}

class AnnotationTarget {
  private constructor(readonly element: TtElement) {}

  static of(annotation: TtAnnotation): AnnotationTarget | undefined {
    const association = [...annotation.outgoing, ...annotation.incoming].find(isTtAssociation);
    if (!association) return undefined;
    const other = association.source === annotation ? association.target : association.source;
    return isTtElement(other) ? new AnnotationTarget(other) : undefined;
  }

  get name(): string {
    const element = this.element;
    if (isTtTeam(element))
      return element.ttLabel || `${TEAM_TYPE_SPECS[element.teamType].label} team`;
    if (isTtInteraction(element))
      return element.ttLabel || INTERACTION_MODE_SPECS[element.mode].label;
    return element.ttLabel || "Flow of change";
  }
}

function PanelHeader({
  icon,
  title,
  onClose,
}: {
  icon?: ReactNode;
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="tt-inspector__head">
      <h2 className="tt-inspector__header">
        {icon}
        <span>{title}</span>
      </h2>
      <button
        type="button"
        className="tt-closebtn"
        aria-label="Close"
        aria-keyshortcuts="Escape"
        onClick={onClose}
      >
        <Icon icon={X} />
      </button>
    </div>
  );
}

/** Every control that changes the diagram, so a read-only panel disables them in one place. */
function InspectorFields({ readOnly, children }: { readOnly: boolean; children: ReactNode }) {
  return (
    <fieldset className="tt-inspector__fields" disabled={readOnly}>
      {children}
    </fieldset>
  );
}

function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <button type="button" className="tt-btn tt-btn--danger tt-inspector__delete" onClick={onDelete}>
      <Icon icon={Trash} />
      {label}
    </button>
  );
}

interface PanelProps {
  services: InspectorServices;
  readOnly: boolean;
}

function TeamInspector({ team, services, readOnly }: PanelProps & { team: TtTeam }) {
  const { ttModeling, removeAndFocusCanvas, closeAndFocusCanvas, focusCanvas } = services;
  const type = team.teamType;
  const spec = TEAM_TYPE_SPECS[type];

  return (
    <div className="tt-inspector__content" key={team.id}>
      <PanelHeader icon={<TeamIcon type={type} />} title="Team" onClose={closeAndFocusCanvas} />

      <InspectorFields readOnly={readOnly}>
        <label className="tt-field">
          <span className="tt-field__label">Team type</span>
          <select
            className="tt-field__control"
            value={type}
            onChange={(e) => ttModeling.setTeamType(team, e.target.value as TeamType)}
          >
            {TEAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {TEAM_TYPE_SPECS[t].label}
              </option>
            ))}
          </select>
        </label>

        <p className="tt-inspector__meta">{spec.description}</p>

        <label className="tt-field">
          <span className="tt-field__label">Name</span>
          <CommitInput
            value={team.ttLabel ?? ""}
            placeholder="Team name"
            onCommit={(label) => ttModeling.updateLabel(team, label.trim())}
            afterEnter={focusCanvas}
          />
        </label>

        <label className="tt-field">
          <span className="tt-field__label">Description</span>
          <CommitInput
            value={team.description ?? ""}
            multiline
            placeholder="Purpose, ownership, notes…"
            onCommit={(description) =>
              ttModeling.setDescription(team, description.trim() || undefined)
            }
          />
        </label>

        <div className="tt-field tt-field--row">
          <ColorField
            label="Fill"
            value={team.fill ?? spec.fill}
            onCommit={(fill) => ttModeling.setColors(team, fill, team.stroke)}
          />
          <ColorField
            label="Outline"
            value={team.stroke ?? spec.stroke}
            onCommit={(stroke) => ttModeling.setColors(team, team.fill, stroke)}
          />
          {(team.fill || team.stroke) && (
            <button
              type="button"
              className="tt-btn tt-btn--ghost tt-btn--sm"
              onClick={() => {
                ttModeling.setColors(team, undefined, undefined);
                focusCanvas();
              }}
            >
              Reset colours
            </button>
          )}
        </div>

        <p className="tt-inspector__meta">Drag a corner to show the team’s cognitive load.</p>

        <DeleteButton label="Delete team" onDelete={() => removeAndFocusCanvas([team])} />
      </InspectorFields>
    </div>
  );
}

function InteractionInspector({
  interaction,
  services,
  readOnly,
}: PanelProps & { interaction: TtInteraction }) {
  const { ttModeling, removeAndFocusCanvas, closeAndFocusCanvas, focusCanvas } = services;
  const mode = interaction.mode;
  const spec = INTERACTION_MODE_SPECS[mode];

  return (
    <div className="tt-inspector__content" key={interaction.id}>
      <PanelHeader
        icon={<InteractionIcon mode={mode} />}
        title="Interaction"
        onClose={closeAndFocusCanvas}
      />

      <InspectorFields readOnly={readOnly}>
        <label className="tt-field">
          <span className="tt-field__label">Interaction mode</span>
          <select
            className="tt-field__control"
            value={mode}
            onChange={(e) =>
              ttModeling.setInteractionMode(interaction, e.target.value as InteractionMode)
            }
          >
            {INTERACTION_MODES.map((m) => (
              <option key={m} value={m}>
                {INTERACTION_MODE_SPECS[m].label}
              </option>
            ))}
          </select>
        </label>

        <p className="tt-inspector__meta">{spec.description}</p>

        <label className="tt-field">
          <span className="tt-field__label">Label</span>
          <CommitInput
            value={interaction.ttLabel ?? ""}
            placeholder="What is provided or discovered"
            onCommit={(label) => ttModeling.updateLabel(interaction, label.trim())}
            afterEnter={focusCanvas}
          />
        </label>

        <p className="tt-inspector__meta">Place it over the teams it connects.</p>

        <DeleteButton
          label="Delete interaction"
          onDelete={() => removeAndFocusCanvas([interaction])}
        />
      </InspectorFields>
    </div>
  );
}

function FlowInspector({ flow, services, readOnly }: PanelProps & { flow: TtFlow }) {
  const { ttModeling, removeAndFocusCanvas, closeAndFocusCanvas, focusCanvas } = services;

  return (
    <div className="tt-inspector__content" key={flow.id}>
      <PanelHeader icon={<FlowIcon />} title="Flow of change" onClose={closeAndFocusCanvas} />

      <InspectorFields readOnly={readOnly}>
        <p className="tt-inspector__meta">
          The left-to-right flow of change. Add several to group different teams or models on one
          canvas.
        </p>

        <label className="tt-field">
          <span className="tt-field__label">Label</span>
          <CommitInput
            value={flow.ttLabel ?? ""}
            placeholder="Flow of change"
            onCommit={(label) => ttModeling.updateLabel(flow, label.trim())}
            afterEnter={focusCanvas}
          />
        </label>

        <p className="tt-inspector__meta">Stretch it across the whole diagram.</p>

        <DeleteButton label="Delete flow of change" onDelete={() => removeAndFocusCanvas([flow])} />
      </InspectorFields>
    </div>
  );
}

function AnnotationInspector({
  annotation,
  services,
  readOnly,
}: PanelProps & { annotation: TtAnnotation }) {
  const { ttModeling, removeAndFocusCanvas, closeAndFocusCanvas, focusCanvas } = services;
  const target = AnnotationTarget.of(annotation);

  return (
    <div className="tt-inspector__content" key={annotation.id}>
      <PanelHeader icon={<AnnotationIcon />} title="Annotation" onClose={closeAndFocusCanvas} />

      <InspectorFields readOnly={readOnly}>
        <label className="tt-field">
          <span className="tt-field__label">Text</span>
          <CommitInput
            value={annotation.ttLabel ?? ""}
            multiline
            placeholder="Rationale, open question, planned change…"
            onCommit={(text) => ttModeling.updateLabel(annotation, text.trim())}
          />
        </label>

        {target ? (
          <div className="tt-inspector__attachment">
            <p className="tt-inspector__meta">Attached to “{target.name}”.</p>
            <button
              type="button"
              className="tt-btn tt-btn--ghost tt-btn--sm"
              onClick={() => {
                ttModeling.detachAnnotation(annotation);
                focusCanvas();
              }}
            >
              Detach
            </button>
          </div>
        ) : (
          <p className="tt-inspector__meta">
            Not attached. Choose “Attach to element” next to it to connect it to a team, an
            interaction or a flow of change.
          </p>
        )}

        <DeleteButton
          label="Delete annotation"
          onDelete={() => removeAndFocusCanvas([annotation])}
        />
      </InspectorFields>
    </div>
  );
}

function MultiInspector({ elements, services, readOnly }: PanelProps & { elements: Element[] }) {
  const { removeAndFocusCanvas, closeAndFocusCanvas } = services;
  const count = elements.length;

  return (
    <div className="tt-inspector__content">
      <PanelHeader title={`${count} elements selected`} onClose={closeAndFocusCanvas} />
      <InspectorFields readOnly={readOnly}>
        <p className="tt-inspector__meta">Drag them or use the arrow keys to move them together.</p>
        <DeleteButton
          label={`Delete ${count} elements`}
          onDelete={() => removeAndFocusCanvas(elements)}
        />
      </InspectorFields>
    </div>
  );
}

function useSelectedElements(modeler: Modeler): Element[] {
  const [elements, setElements] = useState<Element[]>([]);
  useEffect(() => {
    const selection = modeler.get<Selection>("selection");
    const sync = () => setElements([...selection.get()]);
    modeler.on("selection.changed", sync);
    sync();
    return () => modeler.off("selection.changed", sync);
  }, [modeler]);
  return elements;
}

/**
 * The canvas takes the focus when the panel's content goes away under it, only while this document
 * has the focus: a change typed in another editor must not pull it here.
 */
function useCanvasCatchesDroppedFocus(modeler: Modeler, contentKey: string | null) {
  const shownKey = useRef(contentKey);
  useEffect(() => {
    if (shownKey.current === contentKey) return;
    const hadContent = shownKey.current !== null;
    shownKey.current = contentKey;
    if (!hadContent || document.activeElement !== document.body || !document.hasFocus()) return;
    modeler.get<Canvas>("canvas").restoreFocus();
  }, [modeler, contentKey]);
}

/**
 * The same for a focused control that goes away while the element stays ("Reset colours" after an
 * undo). Chromium reports the removal as a `focusout` while the control is still connected, other
 * engines report nothing, so a `focusout` forgets the control only if it is still there after.
 */
function useCanvasCatchesFocusOfRemovedControls(
  modeler: Modeler,
  panelRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const ownerDocument = panel.ownerDocument;
    let focused: Node | null = null;
    const remember = (event: FocusEvent) => {
      focused = event.target as Node | null;
    };
    const forget = (event: FocusEvent) => {
      const left = event.target;
      queueMicrotask(() => {
        if (focused === left && focused?.isConnected) focused = null;
      });
    };
    const observer = new MutationObserver(() => {
      const lost = focused;
      if (!lost || lost.isConnected) return;
      focused = null;
      if (ownerDocument.activeElement !== ownerDocument.body || !ownerDocument.hasFocus()) return;
      modeler.get<Canvas>("canvas").focus();
    });
    panel.addEventListener("focusin", remember);
    panel.addEventListener("focusout", forget);
    observer.observe(panel, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      panel.removeEventListener("focusin", remember);
      panel.removeEventListener("focusout", forget);
    };
  }, [modeler, panelRef]);
}

interface InspectorProps {
  modeler: Modeler;
  /** Null for none or several (a multi-selection is read from the modeler). */
  selected: TtElement | null;
  /** Bumped on every model change, so the panel reads the element again. */
  revision: number;
  /** Shows the values, every control that changes them disabled. */
  readOnly?: boolean;
}

interface InspectorContent {
  body: ReactNode | null;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** The panel content for the current selection, kept clear of `panel` and its dropped focus. */
function useInspectorContent(
  { modeler, selected, revision, readOnly = false }: InspectorProps,
  panelRef: RefObject<HTMLElement | null>,
): InspectorContent {
  void revision;
  const selectedElements = useSelectedElements(modeler);
  const isMultiSelection = selectedElements.length > 1;
  const services = new InspectorServices(modeler);
  const multiSelectionBounds = isMultiSelection ? SelectionGlide.areaOf(selectedElements) : null;
  const shownArea = multiSelectionBounds ?? selected;

  useKeepSelectionVisible(modeler, shownArea, panelRef);
  useCanvasCatchesDroppedFocus(modeler, shownArea?.id ?? null);
  useCanvasCatchesFocusOfRemovedControls(modeler, panelRef);

  const panelProps = { services, readOnly };
  let body: ReactNode | null = null;
  if (isMultiSelection) {
    body = <MultiInspector elements={selectedElements} {...panelProps} />;
  } else if (isTtTeam(selected)) {
    body = <TeamInspector team={selected} {...panelProps} />;
  } else if (isTtInteraction(selected)) {
    body = <InteractionInspector interaction={selected} {...panelProps} />;
  } else if (isTtFlow(selected)) {
    body = <FlowInspector flow={selected} {...panelProps} />;
  } else if (isTtAnnotation(selected)) {
    body = <AnnotationInspector annotation={selected} {...panelProps} />;
  }

  // Escape that a field didn't use (to undo its draft) closes the panel, like it does on the canvas.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const composing = new ImeKeyPress(event.nativeEvent).belongsToComposition();
    if (event.key !== "Escape" || event.defaultPrevented || composing) return;
    event.preventDefault();
    services.closeAndFocusCanvas();
  };

  return { body, onKeyDown };
}

export interface InspectorSlot {
  readonly element: HTMLElement;
  open(): void;
  close(): void;
}

export interface InspectorSlotContentProps {
  modeler: Modeler;
  slot: InspectorSlot;
  readOnly?: boolean;
}

/** Opens the host's panel while the selection has something to edit, and closes it otherwise. */
export function InspectorSlotContent({
  modeler,
  slot,
  readOnly = false,
}: InspectorSlotContentProps) {
  const { selected, revision } = useModelerSelection(modeler);
  const panelRef = useRef<HTMLElement>(slot.element);
  const { body, onKeyDown } = useInspectorContent(
    { modeler, selected, revision, readOnly },
    panelRef,
  );
  const shown = body !== null;
  useLayoutEffect(() => {
    if (shown) slot.open();
    else slot.close();
  }, [slot, shown]);
  if (!body) return null;
  return (
    <div className="tt-inspector__slot" onKeyDown={onKeyDown}>
      {body}
    </div>
  );
}
