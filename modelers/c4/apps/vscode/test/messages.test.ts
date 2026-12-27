import { describe, expect, it } from "vitest";
import type { EditNotice } from "@miragon/c4-dsl";
import {
  EDIT_NOTICE_TEXTS,
  type DeleteDoneEvent,
  type EditRefusedEvent,
} from "@miragon/c4-renderer";
import { NO_PARENT_VIEW_MESSAGE, HostNotifications } from "../src/webview/messages.js";

const ALL_MESSAGES = [
  ...Object.values(EDIT_NOTICE_TEXTS),
  NO_PARENT_VIEW_MESSAGE,
  HostNotifications.viewMissingMessage("Containers-shop"),
];

describe("what the webview has the host show", () => {
  it("follows guide §2: a sentence that says what happened, no exclamation, no dash as a link", () => {
    for (const message of ALL_MESSAGES) {
      expect(message).toMatch(/^[A-Z].*\.$/);
      expect(message).not.toMatch(/!|—|–| - |please/i);
    }
  });

  it("names the view it couldn't open", () => {
    expect(HostNotifications.viewMissingMessage("Containers-shop")).toContain("Containers-shop");
  });
});

describe("the notices after an edit", () => {
  it("are shown after every edit that reports them", () => {
    const notifications = new HostNotifications();
    const messageOf = (notice: EditNotice) => notifications.noticeMessage(notice);

    expect(messageOf("implied-relationship-appears")).toBe(
      EDIT_NOTICE_TEXTS["implied-relationship-appears"],
    );
    expect(messageOf("implied-relationship-appears")).toBe(
      EDIT_NOTICE_TEXTS["implied-relationship-appears"],
    );
    expect(messageOf("relationship-after-deployment")).toBe(
      EDIT_NOTICE_TEXTS["relationship-after-deployment"],
    );
  });

  it("about included files are shown once per editor", () => {
    const notifications = new HostNotifications();
    const messageOf = (notice: EditNotice) => notifications.noticeMessage(notice);

    expect(messageOf("identifier-may-collide")).toBe(EDIT_NOTICE_TEXTS["identifier-may-collide"]);
    expect(messageOf("identifier-may-collide")).toBeUndefined();
    expect(messageOf("include-not-updated")).toBe(EDIT_NOTICE_TEXTS["include-not-updated"]);
    expect(messageOf("include-not-updated")).toBeUndefined();

    expect(new HostNotifications().noticeMessage("identifier-may-collide")).toBe(
      EDIT_NOTICE_TEXTS["identifier-may-collide"],
    );
  });

  it("show nothing for a notice this webview doesn't know", () => {
    const notifications = new HostNotifications();
    expect(notifications.noticeMessage("a-later-notice" as EditNotice)).toBeUndefined();
  });
});

const RULE: EditRefusedEvent = {
  reason: "not-allowed",
  message: "A system context view always shows its system. To leave it out, delete the view.",
  level: "info",
};
const FAILURE: EditRefusedEvent = {
  reason: "verification-failed",
  message: "Couldn't write this change into the DSL. Edit the text instead.",
  level: "danger",
};

describe("a refused edit", () => {
  it("explains a rule in an info notification, not an error", () => {
    expect(HostNotifications.refusalNotification(RULE)).toEqual({
      type: "info",
      message: RULE.message,
    });
  });

  it("reports an edit that went wrong as an error", () => {
    expect(HostNotifications.refusalNotification(FAILURE)).toEqual({
      type: "error",
      message: FAILURE.message,
    });
  });

  it("is an error when the refusal names no level", () => {
    expect(
      HostNotifications.refusalNotification({ reason: "not-allowed", message: RULE.message }),
    ).toEqual({
      type: "error",
      message: RULE.message,
    });
  });

  // Guide §13.5: the host's notification has the level of the web app's toast, which is danger
  // where the refusal names no level.
  it("has the level and the words of the web app's toast", () => {
    for (const event of [RULE, FAILURE, { reason: "not-allowed", message: "x." } as const]) {
      expect(HostNotifications.refusalNotification(event)).toEqual({
        type: event.level === "info" ? "info" : "error",
        message: event.message,
      });
    }
  });
});

const NOTHING: DeleteDoneEvent["fromView"] = { elements: [], relationships: [] };

function deleted(fromModel: DeleteDoneEvent["fromModel"], fromView = NOTHING): DeleteDoneEvent {
  return { view: "Containers-bookshop", fromModel, fromView };
}

describe("what Delete did", () => {
  it("says the element left only this view, in an info notification", () => {
    expect(
      HostNotifications.deleteDoneNotification(
        deleted(NOTHING, { ...NOTHING, elements: ["E-mail System"] }),
      ),
    ).toEqual({
      type: "info",
      message: "Removed E-mail System from this view. It stays in the model.",
    });
  });

  it("says the element went from the model when no other view showed it", () => {
    expect(
      HostNotifications.deleteDoneNotification(deleted({ ...NOTHING, elements: ["Catalogue"] })),
    ).toEqual({
      type: "info",
      message: "Deleted Catalogue from the model. No other view showed it.",
    });
  });

  it("follows guide §2 like every other message", () => {
    const message = HostNotifications.deleteDoneNotification(
      deleted({ ...NOTHING, relationships: ["A → B"] }),
    )?.message;
    expect(message).toMatch(/^[A-Z].*\.$/);
    expect(message).not.toMatch(/!|—|–| - |please/i);
  });

  it("shows nothing when no selected item went", () => {
    expect(HostNotifications.deleteDoneNotification(deleted(NOTHING))).toBeUndefined();
  });
});
