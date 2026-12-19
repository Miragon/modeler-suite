import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector, ModuleDeclaration } from "didi";

/**
 * Follows the injector of every editor session of one client and finds the live one: the newest
 * whose canvas lies in the client's own container. egon-core draws an import rehearsal and a
 * visual export in sessions of their own, off screen, and an import it cannot apply in place
 * replaces the live session by one it moves into the container (ADR ARC-8 of egon-core).
 */
export class LiveSessions {
  private readonly injectors: Injector[] = [];

  readonly module: ModuleDeclaration = {
    __init__: ["domainStoryLiveSession"],
    domainStoryLiveSession: [
      "factory",
      [
        "injector",
        "eventBus",
        (injector: Injector, eventBus: EventBus) => {
          this.injectors.push(injector);
          eventBus.on("diagram.destroy", () => {
            const index = this.injectors.indexOf(injector);
            if (index !== -1) this.injectors.splice(index, 1);
          });
          return {};
        },
      ],
    ],
  };

  constructor(private readonly container: HTMLElement) {}

  live(): Injector {
    for (let index = this.injectors.length - 1; index >= 0; index--) {
      const injector = this.injectors[index]!;
      if (this.container.contains(injector.get<Canvas>("canvas").getContainer())) return injector;
    }
    throw new Error("The domain story modeler has no editor session (destroyed?)");
  }
}
