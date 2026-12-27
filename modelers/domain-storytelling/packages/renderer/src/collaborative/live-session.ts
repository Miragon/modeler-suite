import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector, ModuleDeclaration } from "didi";

/** egon-core's service `editorSessionPurpose`, whose `current` an import can turn into "live". */
interface EditorSessionPurpose {
  readonly current: "live" | "rehearsal" | "visualExport";
}

interface Session {
  readonly injector: Injector;
  readonly purpose: EditorSessionPurpose;
}

/**
 * Follows the editor sessions of one client and finds the live one: the newest whose purpose is
 * "live". egon-core draws an import rehearsal and a visual export in sessions of their own, and an
 * import it cannot apply in place promotes another session to live and destroys the one before
 * right after, so the purpose is read at each call (egon-core's ADR ARC-6).
 */
export class LiveSessions {
  private readonly sessions: Session[] = [];

  readonly module: ModuleDeclaration = {
    __init__: ["domainStoryLiveSession"],
    domainStoryLiveSession: [
      "factory",
      [
        "injector",
        "eventBus",
        "editorSessionPurpose",
        (injector: Injector, eventBus: EventBus, purpose: EditorSessionPurpose) => {
          const session = { injector, purpose };
          this.sessions.push(session);
          eventBus.on("diagram.destroy", () => {
            const index = this.sessions.indexOf(session);
            if (index !== -1) this.sessions.splice(index, 1);
          });
          return {};
        },
      ],
    ],
  };

  live(): Injector {
    for (let index = this.sessions.length - 1; index >= 0; index--) {
      const session = this.sessions[index]!;
      if (session.purpose.current === "live") return session.injector;
    }
    throw new Error("The domain story modeler has no editor session (destroyed?)");
  }
}
