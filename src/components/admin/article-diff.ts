import { summaryLimit } from "@/content/article-limits.mjs";
import type { ArticleCopy, ArticleLink, FullArticle } from "./github-publish";

type Section = NonNullable<ArticleCopy["closing"]>;

/**
 * Primitive field identifier so memoized field rows compare by value with zero object allocations:
 * - "title" | "summary" | "lead"
 * - "f:<frame>:heading" | "f:<frame>:caption" | "f:<frame>:p:<index>"
 * - "c:heading" | "c:p:<index>"
 */
export type FieldKey = string;

/** `repo` is missing when a saved override has more paragraphs than the repository. `prose` is what an unwritten page leaves out. */
export type TextField = {
  label: string;
  value: string;
  repo?: string;
  limit: number;
  hint?: string;
  optional?: boolean;
  prose?: boolean;
  fieldKey: FieldKey;
};

export type ArticleSection = { name?: string; texts: TextField[] };

export type ArticleAnalysis = {
  sections: ArticleSection[];
  totalFields: number;
  edited: Pick<TextField, "label" | "value" | "repo">[];
  missing: boolean;
  overLimit?: TextField;
};

export type MarkedSlices = [prefix: string, changed: string, suffix: string];
export type MarkedDiff = { repo: MarkedSlices | null; draft: MarkedSlices | null };

function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** An override saved before links could be edited, or before the site had all of its frames, has the repository's. */
export const withDefaults = (copy: ArticleCopy, base: FullArticle): FullArticle =>
  ({ links: base.links, ...copy, frames: base.frames.map((frame, i) => copy.frames[i] ?? frame) });

export const sameLinks = (a: ArticleLink[], b: ArticleLink[]) =>
  a.length === b.length && a.every(({ label, href }, i) => label === b[i].label && href === b[i].href);

/** One link a line, to read and compare as text. */
export const linkText = (links: ArticleLink[]) => links.map(({ label, href }) => `${label}: ${href}`).join("\n");

/** Structural equality for article copies with reference short-circuits to avoid JSON serialization. */
export function sameArticle(a: FullArticle, b: FullArticle): boolean {
  if (a === b) return true;
  if (a.title !== b.title || a.summary !== b.summary || a.lead !== b.lead || !sameLinks(a.links, b.links)) return false;
  if (a.frames !== b.frames) {
    if (a.frames.length !== b.frames.length) return false;
    for (let i = 0; i < a.frames.length; i++) {
      const fa = a.frames[i];
      const fb = b.frames[i];
      if (fa === fb) continue;
      if (fa.caption !== fb.caption || fa.heading !== fb.heading || !sameStrings(fa.paragraphs, fb.paragraphs)) {
        return false;
      }
    }
  }
  if (a.closing === b.closing) return true;
  if (!a.closing || !b.closing) return false;
  return a.closing.heading === b.closing.heading && sameStrings(a.closing.paragraphs, b.closing.paragraphs);
}

/** The saved overrides with one written, or taken off the site. */
export function withArticle(saved: Record<string, ArticleCopy>, slug: string, copy: ArticleCopy | null): Record<string, ArticleCopy> {
  const next = { ...saved };
  if (copy) next[slug] = copy;
  else delete next[slug];
  return next;
}

/** Updates a single field immutably while preserving references to untouched frames and arrays. */
export function setArticleField(copy: FullArticle, fieldKey: FieldKey, text: string): FullArticle {
  if (fieldKey === "title" || fieldKey === "summary" || fieldKey === "lead") {
    return copy[fieldKey] === text ? copy : { ...copy, [fieldKey]: text };
  }
  if (fieldKey === "c:heading") {
    if (!copy.closing || copy.closing.heading === text) return copy;
    return { ...copy, closing: { ...copy.closing, heading: text } };
  }
  if (fieldKey.startsWith("c:p:")) {
    if (!copy.closing) return copy;
    const index = Number(fieldKey.slice(4));
    if (copy.closing.paragraphs[index] === text) return copy;
    const paragraphs = copy.closing.paragraphs.slice();
    paragraphs[index] = text;
    return { ...copy, closing: { ...copy.closing, paragraphs } };
  }
  if (fieldKey.startsWith("f:")) {
    const parts = fieldKey.split(":");
    const frameIndex = Number(parts[1]);
    const frame = copy.frames[frameIndex];
    if (!frame) return copy;
    if (parts[2] === "heading" || parts[2] === "caption") {
      if (frame[parts[2]] === text) return copy;
      const frames = copy.frames.slice();
      frames[frameIndex] = { ...frame, [parts[2]]: text };
      return { ...copy, frames };
    }
    if (parts[2] === "p") {
      const index = Number(parts[3]);
      if (frame.paragraphs[index] === text) return copy;
      const paragraphs = frame.paragraphs.slice();
      paragraphs[index] = text;
      const frames = copy.frames.slice();
      frames[frameIndex] = { ...frame, paragraphs };
      return { ...copy, frames };
    }
  }
  return copy;
}

/** Single-pass section descriptor builder and validation/diff summary for an article. */
export function analyzeArticle(draft: FullArticle, base: FullArticle): ArticleAnalysis {
  const edited: ArticleAnalysis["edited"] = [];
  let totalFields = 0;
  let missing = false;
  let overLimit: TextField | undefined;

  const track = (field: TextField): TextField => {
    totalFields++;
    if (field.value !== field.repo) edited.push(field);
    if (!missing && !field.value.trim() && !(field.optional && field.value === "")) missing = true;
    if (!overLimit && field.value.length > field.limit) overLimit = field;
    return field;
  };

  const buildSection = (
    name: string,
    draftSection: Section,
    repoSection: Section,
    headingKey: FieldKey,
    paragraphPrefix: string,
    caption?: TextField,
  ): ArticleSection => {
    const texts: TextField[] = [
      track({
        label: name + " heading",
        value: draftSection.heading,
        repo: repoSection.heading,
        limit: 300,
        optional: repoSection.heading === "",
        prose: true,
        fieldKey: headingKey,
      }),
    ];
    if (caption) texts.push(track(caption));
    for (let i = 0; i < draftSection.paragraphs.length; i++) {
      texts.push(track({
        label: `${name} paragraph ${i + 1}`,
        value: draftSection.paragraphs[i],
        repo: repoSection.paragraphs[i],
        limit: 5000,
        prose: true,
        fieldKey: paragraphPrefix + i,
      }));
    }
    for (let i = draftSection.paragraphs.length; i < repoSection.paragraphs.length; i++) {
      totalFields++;
      edited.push({ label: `${name} paragraph ${i + 1}`, repo: repoSection.paragraphs[i], value: "" });
    }
    return { name, texts };
  };

  const title = track({ label: "Headline", value: draft.title, repo: base.title, limit: 200, fieldKey: "title" });
  const summary = track({
    label: "Summary",
    value: draft.summary,
    repo: base.summary,
    limit: summaryLimit,
    hint: `Up to ${summaryLimit} characters fit in Work on a 14-inch MacBook without scrolling.`,
    fieldKey: "summary",
  });
  totalFields++;
  if (!sameLinks(draft.links, base.links)) edited.push({ label: "Links", value: linkText(draft.links), repo: linkText(base.links) });
  const lead = track({ label: "Lead", value: draft.lead, repo: base.lead, limit: 5000, prose: true, fieldKey: "lead" });
  const sections: ArticleSection[] = [{ texts: [title, summary, lead] }];

  for (let i = 0; i < draft.frames.length; i++) {
    const name = "Section " + (i + 1);
    const draftFrame = draft.frames[i];
    const baseFrame = base.frames[i];
    sections.push(buildSection(
      name,
      draftFrame,
      baseFrame,
      `f:${i}:heading`,
      `f:${i}:p:`,
      {
        label: `Section ${i + 1} caption`,
        value: draftFrame.caption,
        repo: baseFrame.caption,
        limit: 1000,
        fieldKey: `f:${i}:caption`,
      },
    ));
  }

  if (draft.closing && base.closing) {
    sections.push(buildSection(
      "Closing",
      draft.closing,
      base.closing,
      "c:heading",
      "c:p:",
    ));
  }

  return { sections, totalFields, edited, missing, overLimit };
}

function isSpace(code: number): boolean {
  if (code <= 0x20) return code === 0x20 || (code >= 0x09 && code <= 0x0d);
  if (code < 0xa0) return false;
  return /\s/.test(String.fromCharCode(code));
}

/**
 * Computes word-boundary prefix/changed/suffix slices for both sides in one scan.
 * Matches splitting each side on /(\s+)/ and finding the first/last differing token,
 * without regex splitting or intermediate token arrays.
 */
export function diffMarked(repo: string, draft: string): MarkedDiff {
  if (!repo && !draft) return { repo: null, draft: null };
  if (!repo) return { repo: null, draft: ["", draft, ""] };
  if (!draft) return { repo: ["", repo, ""], draft: null };

  const repoLen = repo.length;
  const draftLen = draft.length;
  const minLen = Math.min(repoLen, draftLen);

  // Longest common character prefix, backed up to a token boundary when a token diverges mid-run.
  let start = 0;
  while (start < minLen && repo.charCodeAt(start) === draft.charCodeAt(start)) start++;

  if (start === repoLen && start === draftLen) {
    return { repo: [repo, "", ""], draft: [draft, "", ""] };
  }

  if (start > 0) {
    const ws = isSpace(repo.charCodeAt(start - 1));
    const repoContinues = start < repoLen && isSpace(repo.charCodeAt(start)) === ws;
    const draftContinues = start < draftLen && isSpace(draft.charCodeAt(start)) === ws;
    if (repoContinues || draftContinues) {
      while (start > 0 && isSpace(repo.charCodeAt(start - 1)) === ws) start--;
    }
  }

  // Longest common character suffix within the unconsumed tail, shrunk to a token boundary if split mid-token.
  const maxSuffix = Math.min(repoLen - start, draftLen - start);
  let suffix = 0;
  while (suffix < maxSuffix && repo.charCodeAt(repoLen - 1 - suffix) === draft.charCodeAt(draftLen - 1 - suffix)) {
    suffix++;
  }

  if (suffix > 0) {
    const ws = isSpace(repo.charCodeAt(repoLen - suffix));
    const repoExtends = repoLen - suffix > start && isSpace(repo.charCodeAt(repoLen - suffix - 1)) === ws;
    const draftExtends = draftLen - suffix > start && isSpace(draft.charCodeAt(draftLen - suffix - 1)) === ws;
    if (repoExtends || draftExtends) {
      while (suffix > 0 && isSpace(repo.charCodeAt(repoLen - suffix)) === ws) suffix--;
    }
  }

  const prefix = repo.slice(0, start);
  const tail = suffix ? repo.slice(repoLen - suffix) : "";
  return {
    repo: [prefix, repo.slice(start, repoLen - suffix), tail],
    draft: [prefix, draft.slice(start, draftLen - suffix), tail],
  };
}
