import type { ConfluenceClient } from "./confluence-client.js";

/**
 * Confluence's spaces, as far as the models need them: a space by its key or by one of its pages.
 */
export class ConfluenceSpaces {
  readonly #client: ConfluenceClient;

  constructor(client: ConfluenceClient) {
    this.#client = client;
  }

  async idOfKey(spaceKey: string): Promise<string | undefined> {
    const query = new URLSearchParams({ keys: spaceKey });
    const { results } = await this.#client.getJson<{ results: { id: string }[] }>(
      `/wiki/api/v2/spaces?${query}`,
      "find the space",
    );
    return results[0]?.id;
  }

  async idOfPage(pageId: string): Promise<string> {
    const page = await this.#client.getJson<{ spaceId: string }>(
      `/wiki/api/v2/pages/${encodeURIComponent(pageId)}`,
      "find the page's space",
    );
    return page.spaceId;
  }
}
