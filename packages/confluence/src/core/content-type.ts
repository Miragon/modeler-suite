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

  /** The module key of a type this app made, or nothing for any other type. */
  static moduleKeyOf(type: string): string | undefined {
    return /^forge:[^:]+:[^:]+:(.+)$/.exec(type)?.[1];
  }

  toString(): string {
    return `forge:${this.appId}:${this.environmentId}:${this.moduleKey}`;
  }
}
