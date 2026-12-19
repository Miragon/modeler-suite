import { documentProblems } from "@miragon/domain-storytelling-schema-model";
import { DeflateLinkCodec, type ShareLinkCodec } from "@miragon/modeler-shell/web";

/** A text the web app reads as a domain story. */
export class StoryText {
  constructor(private readonly text: string) {}

  /**
   * Whether the canvas opens the text: a blank text is the empty story, as in VS Code; anything
   * else must be a story egon-core reads (EGN, or egon.io's older DST). Checked before the canvas
   * is touched, so a refused file or link leaves the open story as it was.
   */
  opens(): boolean {
    if (this.text.trim() === "") return true;
    return !documentProblems(this.text).some((problem) => problem.severity === "error");
  }

  /** The story's title; undefined when the text holds none. */
  title(): string | undefined {
    try {
      const story = (JSON.parse(this.text) as { domainStory?: { title?: unknown } }).domainStory;
      return typeof story?.title === "string" ? story.title : undefined;
    } catch {
      return undefined;
    }
  }
}

/** The shell's `#mz=` links; a link whose text is no domain story reads as broken. */
export class StoryLinkCodec implements ShareLinkCodec {
  readonly #links = new DeflateLinkCodec();

  holdsDocument(hash: string): boolean {
    return this.#links.holdsDocument(hash);
  }

  async read(hash: string): Promise<string | null> {
    const text = await this.#links.read(hash);
    return text !== null && new StoryText(text).opens() ? text : null;
  }

  hashOf(text: string): Promise<string> {
    return this.#links.hashOf(text);
  }
}
