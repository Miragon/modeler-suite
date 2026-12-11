// The fake page around the macro frame: page and macro ids in the URL, the page's attachments,
// and an upload "as someone else" to see a write from outside merge into the board.
const params = new URLSearchParams(location.search);
const pageId = params.get("page") ?? "demo-page";
const macroId = params.get("macro") ?? "board-1";
const theme = params.get("theme") ?? "light";
const fileName = `event-storming-${macroId.replace(/[^A-Za-z0-9_-]/g, "")}.storm`;
const listPath = `/wiki/api/v2/pages/${encodeURIComponent(pageId)}/attachments`;
const uploadPath = `/wiki/rest/api/content/${encodeURIComponent(pageId)}/child/attachment`;

document.getElementById("page-id").textContent = pageId;
document.getElementById("macro").src =
  `editor/index.html?${new URLSearchParams({ page: pageId, macro: macroId, theme })}`;

async function listAttachments() {
  const { results } = await (await fetch(listPath)).json();
  document.getElementById("attachments").replaceChildren(
    ...results.map((attachment) => {
      const item = document.createElement("li");
      item.textContent = `${attachment.title} · version ${attachment.version.number}`;
      return item;
    }),
  );
  return results;
}

document.getElementById("outside-text").addEventListener("focus", async (event) => {
  if (event.target.value) return;
  const [attachment] = (await listAttachments()).filter((a) => a.title === fileName);
  if (attachment) {
    event.target.value = await (await fetch(`/wiki${attachment.downloadLink}`)).text();
  }
});

document.getElementById("outside-write").addEventListener("click", async () => {
  const form = new FormData();
  form.append("file", new Blob([document.getElementById("outside-text").value]), fileName);
  form.append("comment", "Written from outside the board");
  await fetch(uploadPath, {
    method: "PUT",
    headers: { "X-Atlassian-Token": "nocheck" },
    body: form,
  });
  document.getElementById("outside-text").value = "";
  await listAttachments();
});

/** Forge's `Modal` with `size: "max"`: the same editor in a second frame over the page. */
function openModal() {
  const overlay = document.createElement("div");
  overlay.id = "modal";
  const frame = document.createElement("iframe");
  frame.title = "Event Storming board, full screen";
  frame.src = `editor/index.html?${new URLSearchParams({ page: pageId, macro: macroId, theme, modal: "1" })}`;
  overlay.append(frame);
  document.body.append(overlay);
}

window.addEventListener("message", (event) => {
  if (event.data?.type === "harness-open-modal") return openModal();
  if (event.data?.type === "harness-close-modal") return document.getElementById("modal")?.remove();
  if (event.data?.type !== "harness-flag") return;
  const item = document.createElement("li");
  item.textContent = `${event.data.severity}: ${event.data.message}`;
  document.getElementById("flags").prepend(item);
});

await listAttachments();
setInterval(listAttachments, 3000);
