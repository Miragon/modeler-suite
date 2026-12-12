/** What the client needs of a response; the browser's, Forge's and the harness's all fit. */
export interface ConfluenceResponse {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * A call to Confluence's REST API as someone: the user in a Custom UI frame (`requestConfluence` of
 * `@forge/bridge`), the user or the app in a Forge function (`api.asUser()` / `api.asApp()`), or
 * the local harness.
 */
export type ConfluenceFetch = (path: string, init?: RequestInit) => Promise<ConfluenceResponse>;

/** Confluence's answer to a call, read once. */
export class ConfluenceReply {
  constructor(
    readonly status: number,
    readonly text: string,
  ) {}

  get ok(): boolean {
    return this.status >= 200 && this.status < 300;
  }

  /** The body as JSON, or a `ConfluenceRequestError` naming `action` when the call failed. */
  json<T>(action: string): T {
    if (!this.ok) throw new ConfluenceRequestError(this.status, action, this.text);
    return JSON.parse(this.text) as T;
  }
}

export class ConfluenceRequestError extends Error {
  constructor(
    readonly status: number,
    action: string,
    body: string,
  ) {
    super(`Confluence refused to ${action} (HTTP ${status}): ${body.slice(0, 300)}`);
  }
}

const JSON_HEADERS = { Accept: "application/json" };

/** Confluence's REST API, through whichever `ConfluenceFetch` the caller has. */
export class ConfluenceClient {
  readonly #fetch: ConfluenceFetch;

  constructor(fetch: ConfluenceFetch) {
    this.#fetch = fetch;
  }

  async call(path: string, init: RequestInit = {}): Promise<ConfluenceReply> {
    const response = await this.#fetch(path, {
      ...init,
      headers: { ...JSON_HEADERS, ...(init.headers as Record<string, string> | undefined) },
    });
    return new ConfluenceReply(response.status, await response.text());
  }

  async getJson<T>(path: string, action: string): Promise<T> {
    return (await this.call(path)).json<T>(action);
  }

  async sendJson<T>(
    path: string,
    method: "POST" | "PUT",
    body: unknown,
    action: string,
  ): Promise<T> {
    const reply = await this.call(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return reply.json<T>(action);
  }

  async getBytes(path: string, action: string): Promise<Uint8Array> {
    const response = await this.#fetch(path);
    if (!response.ok) {
      throw new ConfluenceRequestError(response.status, action, await response.text());
    }
    return new Uint8Array(await response.arrayBuffer());
  }
}
