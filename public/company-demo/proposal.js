import desks from "./recorded/desks.js";

// Proposals open as their own page in the app. Here they open over the chat.
export async function openProposal(path) {
  const slug = path.split("/").at(-1).replace(".html", ""), proposal = Object.values(desks).map(desk => desk.proposal).find(row => row?.slug === slug);
  if (!proposal) return false;
  const { md } = await import("./vendor/static/md.js"), dialog = document.createElement("dialog");
  dialog.className = "demo-proposal";
  dialog.setAttribute("aria-label", proposal.title);
  dialog.innerHTML = `<header><p class="k-eyebrow">Proposal</p><button type="button" class="k-btn sm ghost" autofocus>Close</button></header>
    <div class="k-prose">${md([`# ${proposal.title}`, proposal.summary, "## Why", proposal.why, "## What changes", proposal.what, "## Cost", proposal.cost].join("\n\n"))}</div>`;
  dialog.addEventListener("click", event => { if (event.target === dialog || event.target.closest("button")) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return true;
}
