// The export has no picture service, so the recorded screens are served as files beside this page.
const recorded = path => new URL("./recorded/" + path, import.meta.url).href;

export const preview = key => recorded(`shots/${key}.svg`);

// Chat text and inline pages still ask for the service’s own addresses. Answer those before the browser does.
export function servePictures() {
  const redirect = (type, name, rewrite) => {
    const original = Object.getOwnPropertyDescriptor(type.prototype, name);
    Object.defineProperty(type.prototype, name, { ...original, set(value) { original.set.call(this, rewrite(String(value ?? ""))); } });
  };
  redirect(Element, "innerHTML", html => html.replace(/\/api\/shots\?f=([\w-]+)\.png/g, (_, key) => preview(key)));
  redirect(HTMLIFrameElement, "src", src => src.replace(/^\/api\/system\/threads\/[\w-]+\/html\/([\w-]+)/, (_, id) => recorded(`artifacts/${id}.html`)));
  // Scrolling over an inline page never reaches the chat, which would then pull the reader back to the newest step.
  addEventListener("message", ({ data, source, origin }) => {
    if (origin !== "null" || data?.jsonrpc !== "2.0" || data.method !== "demo/scroll") return;
    [...document.querySelectorAll("iframe.k-html-artifact-frame[sandbox]")].find(frame => frame.contentWindow === source)?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
  });
}
