import type { MergeFixtures } from "@miragon/modeler-api/conformance";
import { mergeDomainStoryText } from "../../../src/index.js";
import base from "../fixtures/egon-core/merge/base.egn?raw";
import relabeledActorExternal from "../fixtures/egon-core/merge/relabeled-actor-and-new-activity.external.egn?raw";
import relabeledActorDraft from "../fixtures/egon-core/merge/relabeled-actor-and-new-activity.draft.egn?raw";
import relabeledActorMerged from "../fixtures/egon-core/merge/relabeled-actor-and-new-activity.merged.egn?raw";
import newTitleExternal from "../fixtures/egon-core/merge/new-title-and-new-scope.external.egn?raw";
import newTitleDraft from "../fixtures/egon-core/merge/new-title-and-new-scope.draft.egn?raw";
import newTitleMerged from "../fixtures/egon-core/merge/new-title-and-new-scope.merged.egn?raw";
import newIconExternal from "../fixtures/egon-core/merge/new-icon-and-new-palette-order.external.egn?raw";
import newIconDraft from "../fixtures/egon-core/merge/new-icon-and-new-palette-order.draft.egn?raw";
import newIconMerged from "../fixtures/egon-core/merge/new-icon-and-new-palette-order.merged.egn?raw";
import numberThreeExternal from "../fixtures/egon-core/merge/both-sides-number-three.external.egn?raw";
import numberThreeDraft from "../fixtures/egon-core/merge/both-sides-number-three.draft.egn?raw";
import numberThreeMerged from "../fixtures/egon-core/merge/both-sides-number-three.merged.egn?raw";
import movedExternal from "../fixtures/egon-core/merge/moved-and-relabeled-actor.external.egn?raw";
import movedDraft from "../fixtures/egon-core/merge/moved-and-relabeled-actor.draft.egn?raw";
import removedNoteExternal from "../fixtures/egon-core/merge/removed-and-edited-annotation.external.egn?raw";
import removedNoteDraft from "../fixtures/egon-core/merge/removed-and-edited-annotation.draft.egn?raw";
import removedTicketExternal from "../fixtures/egon-core/merge/removed-work-object-and-new-activity-to-it.external.egn?raw";
import removedTicketDraft from "../fixtures/egon-core/merge/removed-work-object-and-new-activity-to-it.draft.egn?raw";
import removedGroupExternal from "../fixtures/egon-core/merge/removed-group-and-new-member.external.egn?raw";
import removedGroupDraft from "../fixtures/egon-core/merge/removed-group-and-new-member.draft.egn?raw";
import twoTitlesExternal from "../fixtures/egon-core/merge/two-titles.external.egn?raw";
import twoTitlesDraft from "../fixtures/egon-core/merge/two-titles.draft.egn?raw";
import titleKeyExternal from "../fixtures/egon-core/merge/two-titles-and-a-key-that-spells-the-title.external.egn?raw";
import titleKeyDraft from "../fixtures/egon-core/merge/two-titles-and-a-key-that-spells-the-title.draft.egn?raw";
import removedIconExternal from "../fixtures/egon-core/merge/removed-icon-and-new-actor-with-it.external.egn?raw";
import removedIconDraft from "../fixtures/egon-core/merge/removed-icon-and-new-actor-with-it.draft.egn?raw";
import newArtworkExternal from "../fixtures/egon-core/merge/new-artwork-and-removed-icon.external.egn?raw";
import newArtworkDraft from "../fixtures/egon-core/merge/new-artwork-and-removed-icon.draft.egn?raw";
import removedScopeExternal from "../fixtures/egon-core/merge/removed-scope-and-new-domain-purity.external.egn?raw";
import removedScopeDraft from "../fixtures/egon-core/merge/removed-scope-and-new-domain-purity.draft.egn?raw";
import twoOriginsExternal from "../fixtures/egon-core/merge/two-origins.external.egn?raw";
import twoOriginsDraft from "../fixtures/egon-core/merge/two-origins.draft.egn?raw";

/**
 * egon-core's reviewed texts of its text merge (its fixtures' README names each side's edit), for
 * the contract's merge cases. The two conflicts that need a base of their own stay out, as in
 * egon-core's binding: the cases take one base.
 */
export const MERGE_BASE = base;

export const DISJOINT_MERGES = Object.freeze([
  {
    name: "an actor relabeled outside, a new work object and activity in the draft",
    external: relabeledActorExternal,
    draft: relabeledActorDraft,
    merged: relabeledActorMerged,
  },
  {
    name: "a new title outside, a new description and point in time in the draft",
    external: newTitleExternal,
    draft: newTitleDraft,
    merged: newTitleMerged,
  },
  {
    name: "a new actor icon outside, a new palette order in the draft",
    external: newIconExternal,
    draft: newIconDraft,
    merged: newIconMerged,
  },
  {
    name: "a new activity numbered 3 on each side, both kept as written",
    external: numberThreeExternal,
    draft: numberThreeDraft,
    merged: numberThreeMerged,
  },
]);

const CONFLICTING_MERGES = Object.freeze([
  {
    name: "an actor moved outside and relabeled in the draft",
    external: movedExternal,
    draft: movedDraft,
  },
  {
    name: "an annotation removed outside and its text changed in the draft",
    external: removedNoteExternal,
    draft: removedNoteDraft,
  },
  {
    name: "a work object removed outside, a new activity to it in the draft",
    external: removedTicketExternal,
    draft: removedTicketDraft,
  },
  {
    name: "a group removed outside, a new member of it in the draft",
    external: removedGroupExternal,
    draft: removedGroupDraft,
  },
  { name: "two different titles", external: twoTitlesExternal, draft: twoTitlesDraft },
  {
    name: "two different titles and two values of an unknown envelope field whose key spells the title's path",
    external: titleKeyExternal,
    draft: titleKeyDraft,
  },
  {
    name: "an icon removed outside, an actor drawn with it in the draft",
    external: removedIconExternal,
    draft: removedIconDraft,
  },
  {
    name: "new artwork for an icon outside, the icon removed in the draft",
    external: newArtworkExternal,
    draft: newArtworkDraft,
  },
  {
    name: "the scope removed outside, a new domain purity in the draft",
    external: removedScopeExternal,
    draft: removedScopeDraft,
  },
  {
    name: "two different values of one unknown envelope field",
    external: twoOriginsExternal,
    draft: twoOriginsDraft,
  },
]);

const VALID_ELEMENT = {
  id: "shape_customer",
  type: "domainStory:actorPerson",
  name: "Customer",
  x: 100,
  y: 100,
};

function storyText(businessObjects: unknown[], scope?: unknown): string {
  return JSON.stringify({
    iconSet: { name: "", actors: {}, workObjects: {} },
    domainStory: {
      businessObjects,
      title: "",
      description: "",
      version: "4.0.0",
      ...(scope === undefined ? {} : { scope }),
    },
  });
}

/** Texts egon-core's import rejects; the merge must not merge them. */
const MERGE_INVALID_TEXTS = Object.freeze([
  "",
  base.slice(0, base.length / 2),
  `${base}\u0000`,
  "<?xml version='1.0'?><definitions/>",
  "{}",
  storyText([{ ...VALID_ELEMENT, id: undefined }]),
  storyText([VALID_ELEMENT, VALID_ELEMENT]),
  storyText([{ ...VALID_ELEMENT, type: "bpmn:Task" }]),
  storyText([{ ...VALID_ELEMENT, x: "100" }]),
]);

export const MERGE_FIXTURES: MergeFixtures = {
  base: MERGE_BASE,
  disjoint: [...DISJOINT_MERGES],
  conflicting: [...CONFLICTING_MERGES],
  invalidTexts: [...MERGE_INVALID_TEXTS],
  // The merge reads each side with egon-core's own reader and refuses what it cannot read, so a
  // merge of a text with itself throws exactly where the reader does.
  parse: (text) => mergeDomainStoryText(text, text, text),
};
