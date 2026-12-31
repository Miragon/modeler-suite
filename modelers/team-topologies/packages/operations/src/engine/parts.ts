/** What the operations of a batch work with, each part over the same topology and report. */
import type { Began } from "./arrangement.js";
import { Connections } from "./connections.js";
import type { TtDocument } from "./draft.js";
import { ElementIds } from "./element-ids.js";
import { FlowSpans } from "./flow-spans.js";
import { PlacementRequests } from "./placement-requests.js";
import { TopologyRefs } from "./refs.js";
import { RemovedTeams } from "./removed-teams.js";
import { BatchReport } from "./report.js";
import { TopologyDraft } from "./topology-draft.js";

export class BatchParts {
  readonly draft: TopologyDraft;
  readonly report = new BatchReport();
  readonly refs: TopologyRefs;
  readonly ids: ElementIds;
  readonly connections: Connections;
  readonly requests: PlacementRequests;
  readonly removedTeams = new RemovedTeams();

  constructor(doc: TtDocument, began?: Began) {
    this.draft = new TopologyDraft(doc, began);
    this.refs = new TopologyRefs(this.draft, this.report);
    this.ids = new ElementIds(this.draft);
    this.connections = new Connections(this.draft);
    this.requests = new PlacementRequests(new FlowSpans(doc));
  }
}
