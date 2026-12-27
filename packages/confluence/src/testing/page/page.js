// The fake page around the macro frame: the model's id in the URL, its current version,
// and a write "as someone else" to see a change from outside merge into the model.
const params = new URLSearchParams(location.search);
const modelId = params.get("model") ?? "demo-model";
const theme = params.get("theme") ?? "light";
const modelPath = `/wiki/api/v2/custom-content/${encodeURIComponent(modelId)}`;
const editorUrl = (extra = {}) =>
  `editor/index.html?${new URLSearchParams({ model: modelId, theme, ...extra })}`;

document.getElementById("model-id").textContent = modelId;
const preview = document.getElementById("preview");
preview.addEventListener("error", () => (preview.hidden = true));
preview.addEventListener("load", () => (preview.hidden = false));
document.getElementById("macro").src = editorUrl();

async function readModel() {
  return (await fetch(`${modelPath}?body-format=raw`)).json();
}

async function showVersion() {
  const model = await readModel();
  document.getElementById("version").textContent = `version ${model.version.number}`;
  preview.src = `preview.png?${new URLSearchParams({ model: modelId, at: String(Date.now()) })}`;
  return model;
}

async function fillOutsideText(event) {
  if (!event.target.value) event.target.value = (await readModel()).body.raw.value;
}

async function writeFromOutside() {
  const model = await readModel();
  await fetch(modelPath, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: model.id,
      type: model.type,
      status: "current",
      title: model.title,
      body: { representation: "raw", value: document.getElementById("outside-text").value },
      version: { number: model.version.number + 1, message: "Written from outside the model" },
    }),
  });
  document.getElementById("outside-text").value = "";
  await showVersion();
}

document
  .getElementById("outside-text")
  .addEventListener("focus", (event) => void fillOutsideText(event));
document.getElementById("outside-write").addEventListener("click", () => void writeFromOutside());

/** Forge's `Modal` with `size: "max"`: the same editor in a second frame over the page. */
function openModal() {
  const overlay = document.createElement("div");
  overlay.id = "modal";
  const frame = document.createElement("iframe");
  frame.title = "The model, full screen";
  frame.src = editorUrl({ modal: "1" });
  overlay.append(frame);
  document.body.append(overlay);
}

window.addEventListener("message", (event) => {
  if (event.data?.type === "harness-open-modal") return openModal();
  if (event.data?.type === "harness-close-modal") return document.getElementById("modal")?.remove();
  if (event.data?.type !== "harness-flag") return;
  const item = document.createElement("li");
  item.textContent = `${event.data.severity}: ${event.data.message}`;
  if (event.data.actionText) {
    const button = Object.assign(document.createElement("button"), {
      type: "button",
      textContent: event.data.actionText,
    });
    button.addEventListener("click", () => {
      event.source?.postMessage({ type: "harness-flag-action", flagId: event.data.flagId }, "*");
      button.remove();
    });
    item.append(" ", button);
  }
  document.getElementById("flags").prepend(item);
});

await showVersion();
setInterval(showVersion, 3000);
