import type { CreatableKind } from "@miragon/c4-dsl";
import type { ShapeName, ViewType } from "@miragon/c4-schema-model";

export interface CreatingEntry {
  readonly action: string;
  readonly title: string;
  readonly kind: CreatableKind;
  readonly shape: ShapeName;
  readonly tags?: readonly string[];
}

const PERSON: CreatingEntry = {
  action: "create.person",
  title: "Person",
  kind: "person",
  shape: "Person",
};
const SOFTWARE_SYSTEM: CreatingEntry = {
  action: "create.softwareSystem",
  title: "Software system",
  kind: "softwareSystem",
  shape: "Box",
};
const CONTAINER: CreatingEntry = {
  action: "create.container",
  title: "Container",
  kind: "container",
  shape: "Box",
};
/** A container with the tag `Database`, drawn as a cylinder (SPEC 5.1). */
const DATABASE: CreatingEntry = {
  action: "create.database",
  title: "Database",
  kind: "container",
  shape: "Cylinder",
  tags: ["Database"],
};
const COMPONENT: CreatingEntry = {
  action: "create.component",
  title: "Component",
  kind: "component",
  shape: "Box",
};

/** What each editable view type creates (SPEC 5.1); the parent comes from the view's scope. */
export const CREATING_ENTRIES: Readonly<Partial<Record<ViewType, readonly CreatingEntry[]>>> = {
  systemLandscape: [PERSON, SOFTWARE_SYSTEM],
  systemContext: [PERSON, SOFTWARE_SYSTEM],
  container: [PERSON, SOFTWARE_SYSTEM, CONTAINER, DATABASE],
  component: [PERSON, SOFTWARE_SYSTEM, CONTAINER, DATABASE, COMPONENT],
};
