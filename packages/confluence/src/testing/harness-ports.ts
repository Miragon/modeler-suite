import type { FullScreenOptions } from "@miragon/modeler-shell";
import { ModelId } from "../core/index.js";
import { ConfluenceClient, CustomContentModel, PictureAttachment } from "../confluence/index.js";
import type { EditorPlatform } from "../browser/index.js";
import { BroadcastModelChannel } from "./broadcast-model-channel.js";
import { HarnessFlags } from "./harness-flags.js";

/**
 * Forge's stand-ins for an editor frame in the local harness, from the frame's URL: REST calls to
 * the harness server (which answers like Confluence), realtime as a `BroadcastChannel`, flags and
 * the full screen modal on the fake page. Its fields are what `ModelFrame.mount` takes, and the
 * platform a notation's `createConfluenceEditor` takes. The fake page holds one model, so no other
 * model opens by its title.
 */
export class HarnessPorts {
  readonly repository: CustomContentModel;
  readonly pictures: PictureAttachment;
  readonly channel: BroadcastModelChannel;
  readonly flags = new HarnessFlags();
  readonly platform: EditorPlatform = {
    openExternalLink: (url) => void window.open(url, "_blank", "noopener"),
    openModelTitled: async () => false,
    flags: this.flags,
  };
  readonly fullScreen: (flush: () => Promise<void>) => FullScreenOptions;

  private constructor(params: URLSearchParams) {
    document.documentElement.setAttribute("data-color-mode", params.get("theme") ?? "light");
    const id = ModelId.of(params.get("model") ?? "demo-model");
    const client = new ConfluenceClient((path, init) => fetch(path, init));
    this.repository = new CustomContentModel(client, id);
    this.pictures = new PictureAttachment(client, id);
    this.channel = new BroadcastModelChannel(id);
    const inModal = params.get("modal") === "1";
    if (inModal) document.documentElement.dataset["macroMode"] = "fullscreen";
    this.fullScreen = (flush) => ({
      active: inModal,
      toggle: () => void HarnessPorts.#toggleModal(inModal, flush),
    });
  }

  static async #toggleModal(inModal: boolean, flush: () => Promise<void>): Promise<void> {
    if (inModal) await flush();
    window.parent.postMessage(
      { type: inModal ? "harness-close-modal" : "harness-open-modal" },
      "*",
    );
  }

  static fromLocation(): HarnessPorts {
    return new HarnessPorts(new URLSearchParams(location.search));
  }
}
