import type { ArticleCopy } from "./github-publish";

// Keep React's original nodes intact, including the animated headings and gallery.
export function articleSurface(article: HTMLElement) {
  const title = article.querySelector<HTMLElement>(".article-header h1 > span")!;
  const summary = article.querySelector<HTMLElement>(".article-header > div:last-child > p")!;
  const lead = article.querySelector<HTMLElement>(".article-lead")!;
  const chapters = Array.from(article.querySelectorAll(".chapter"), chapter => {
    const heading = chapter.querySelector<HTMLElement>(".chapter-copy h2")!;
    const paragraphs = chapter.querySelector<HTMLElement>(".chapter-copy > div")!;
    const caption = chapter.querySelector<HTMLElement>("figcaption");
    return { heading, paragraphs, caption };
  });
  const copy: ArticleCopy = {
    title: title.textContent!,
    summary: summary.textContent!,
    lead: lead.textContent!,
    frames: [],
  };
  for (const { heading, paragraphs, caption } of chapters) {
    const section = {
      heading: heading.lastChild!.textContent!,
      paragraphs: Array.from(paragraphs.querySelectorAll("p"), p => p.textContent!),
    };
    if (caption) copy.frames.push({ ...section, caption: caption.textContent! });
    else copy.closing = section;
  }

  function matches(value: ArticleCopy) {
    return value.frames.length === copy.frames.length && !!value.closing === !!copy.closing;
  }

  function edit(initial: ArticleCopy, change: (value: ArticleCopy) => void) {
    const value = structuredClone(initial);
    const restore: (() => void)[] = [];
    function replace(host: HTMLElement, ...children: Node[]) {
      const original = Array.from(host.childNodes);
      host.replaceChildren(...children);
      restore.push(() => host.replaceChildren(...original));
    }

    function field(label: string, text: string, update: (text: string) => void) {
      const el = document.createElement("span");
      el.className = "admin-field";
      el.contentEditable = "plaintext-only";
      el.setAttribute("role", "textbox");
      el.setAttribute("aria-label", label);
      el.textContent = text;
      el.onkeydown = event => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          el.blur();
        }
      };
      el.oninput = () => {
        update(el.innerText.replace(/\s*\n+\s*/g, " ").replaceAll("\u00a0", " ").trim());
        change(structuredClone(value));
      };
      return el;
    }

    function button(label: string, run: () => void) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "admin-paragraph";
      el.textContent = label;
      el.onclick = run;
      return el;
    }

    replace(title, field("Title", value.title, text => value.title = text));
    replace(summary, field("Summary", value.summary, text => value.summary = text));
    replace(lead, field("Lead", value.lead, text => value.lead = text));
    chapters.forEach(({ heading, paragraphs, caption }, i) => {
      const section = value.frames[i] ?? value.closing!;
      const name = caption ? "Section " + (i + 1) : "Closing";
      const number = heading.querySelector("span")!;
      replace(heading, number, field(name + " heading", section.heading, text => section.heading = text));
      if (caption) {
        const frame = value.frames[i];
        replace(caption, field(name + " caption", frame.caption, text => frame.caption = text));
      }

      const list = section.paragraphs;
      function render() {
        const items = list.map((p, index) => {
          const row = document.createElement("p");
          const label = name + " paragraph " + (index + 1);
          const remove = button("Delete", () => {
            list.splice(index, 1);
            render();
            change(structuredClone(value));
          });
          remove.setAttribute("aria-label", "Delete " + label);
          row.append(field(label, p, text => list[index] = text), remove);
          return row;
        });
        const add = button("+ Add paragraph", () => {
          list.push("");
          render();
          change(structuredClone(value));
          paragraphs.querySelector<HTMLElement>("p:last-of-type .admin-field")?.focus();
        });
        paragraphs.replaceChildren(...items, add);
      }
      replace(paragraphs);
      render();
    });
    return () => restore.forEach(undo => undo());
  }
  return { copy, matches, edit };
}
