import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";

/** egon-core's service that keeps the label editor or the activity popup open through a view change. */
interface StoryInteractions {
  keepOpenThrough(viewChange: () => void): void;
}

const INTERACTIONS_SERVICE = "domainStoryInteractions";

/** The methods of a service that change the view, per service name. */
const VIEW_CHANGES: Readonly<Record<string, ReadonlySet<string>>> = {
  canvas: new Set(["viewbox", "zoom", "scroll", "scrollToElement", "resized"]),
  zoomScroll: new Set(["zoom", "stepZoom", "scroll", "reset"]),
};

/** Without arguments these read the view instead of changing it. */
const READS_WITHOUT_ARGUMENTS: ReadonlySet<string> = new Set(["viewbox", "zoom", "scroll"]);

type AnyFunction = (...args: unknown[]) => unknown;

/**
 * What `diagram.get` hands a host: the session's own services, except that the canvas and the
 * zoom scroll change the view as a host's view change. egon-core commits an open label editor on
 * every `canvas.viewbox.changing`, as a scroll or zoom of the user's own does (its ADR EDT-7), and
 * keeps it open only through the view changes it makes itself; the shell's zoom panel, its keys,
 * its fit and its refit after a resize are the host's, which the contract's law L5 says never
 * commit what the user has open.
 */
export class HostServices {
  private readonly cache = new WeakMap<Injector, Map<string, unknown>>();

  get<T>(injector: Injector, name: string, service: T): T {
    const viewChanges = VIEW_CHANGES[name];
    if (!viewChanges || typeof service !== "object" || service === null) return service;
    const interactions = injector.get<StoryInteractions | null>(INTERACTIONS_SERVICE, false);
    if (!interactions) return service;
    let services = this.cache.get(injector);
    if (!services) {
      services = new Map();
      this.cache.set(injector, services);
    }
    if (!services.has(name))
      services.set(name, HostServices.#hostFacing(service, viewChanges, interactions));
    return services.get(name) as T;
  }

  static #hostFacing<T extends object>(
    service: T,
    viewChanges: ReadonlySet<string>,
    interactions: StoryInteractions,
  ): T {
    return new Proxy(service, {
      get(target, property) {
        const value: unknown = Reflect.get(target, property, target);
        if (typeof value !== "function") return value;
        const method = value as AnyFunction;
        if (typeof property !== "string" || !viewChanges.has(property)) return method.bind(target);
        return (...args: unknown[]): unknown => {
          if (args.length === 0 && READS_WITHOUT_ARGUMENTS.has(property)) {
            return method.apply(target, args);
          }
          let result: unknown;
          interactions.keepOpenThrough(() => {
            result = method.apply(target, args);
          });
          return result;
        };
      },
    });
  }
}

/**
 * Runs an import between diagram-js's import events, which egon-core does not fire: the shell's
 * viewport tells an import's view changes from the user's by them, and its empty-file hint
 * follows `import.done`. The events go to the live session before and after, which an import that
 * egon-core cannot apply in place replaces.
 */
export class ImportEvents {
  constructor(private readonly liveEventBus: () => EventBus | undefined) {}

  async around<T>(run: () => Promise<T>): Promise<T> {
    this.liveEventBus()?.fire("import.render.start", {});
    try {
      const result = await run();
      this.liveEventBus()?.fire("import.done", { warnings: [] });
      return result;
    } catch (error) {
      this.liveEventBus()?.fire("import.done", { error, warnings: [] });
      throw error;
    }
  }
}
