/**
 * The custom content type of one notation's models in one installation of the app:
 * `forge:<app id>:<environment id>:<module key>`. Built and read only here.
 */
export class ContentType {
  constructor(
    readonly appId: string,
    readonly environmentId: string,
    readonly moduleKey: string,
  ) {}

  /** Whether a type Confluence names is this one: this app, this environment, this notation. */
  matches(type: string): boolean {
    return type === this.toString();
  }

  toString(): string {
    return `forge:${this.appId}:${this.environmentId}:${this.moduleKey}`;
  }
}
