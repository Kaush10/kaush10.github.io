// The chat shows a page once it says it’s ready, and gives it the height it asks for.
const send = (method, params) => parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
new ResizeObserver(() => send("ui/notifications/size-changed", { height: document.body.offsetHeight })).observe(document.body);
send("kos/html-ready");
for (const type of ["wheel", "touchmove"]) addEventListener(type, () => send("demo/scroll"), { passive: true });
