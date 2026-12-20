type Section = { heading: string; paragraphs: string[] };
export type ArticleCopy = {
  title: string;
  summary: string;
  lead: string;
  frames: (Section & { caption: string })[];
  closing?: Section;
};
export type Revision = { copy: ArticleCopy; sha: string | null };

export const repository = "Kaush10/kaush10.github.io";
const api = "https://api.github.com/repos/" + repository;
export const tokenKey = "paper.admin.token";
export const draftKey = (slug: string) => "paper.draft." + slug;

function isSection(value: unknown): value is Section {
  return !!value && typeof value === "object" && "heading" in value && typeof value.heading === "string"
    && "paragraphs" in value && Array.isArray(value.paragraphs) && value.paragraphs.every(p => typeof p === "string");
}

function onlyKeys(value: object, keys: string[]) {
  return Object.keys(value).every(key => keys.includes(key));
}

function parseCopy(value: unknown): ArticleCopy {
  if (value && typeof value === "object"
    && onlyKeys(value, ["title", "summary", "lead", "frames", "closing"])
    && "title" in value && typeof value.title === "string"
    && "summary" in value && typeof value.summary === "string"
    && "lead" in value && typeof value.lead === "string"
    && "frames" in value && Array.isArray(value.frames)
    && value.frames.every(frame => isSection(frame) && onlyKeys(frame, ["heading", "paragraphs", "caption"])
      && "caption" in frame && typeof frame.caption === "string")
    && (!("closing" in value) || (isSection(value.closing) && onlyKeys(value.closing, ["heading", "paragraphs"])))) {
    return value as ArticleCopy;
  }
  throw new Error("Unrecognized article format.");
}

export function readDraft(raw: string | null): Revision | null {
  if (!raw) return null;
  const { copy, sha } = JSON.parse(raw);
  if (sha !== null && typeof sha !== "string") throw new Error("Invalid draft revision.");
  return { copy: parseCopy(copy), sha };
}

function path(slug: string) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Invalid project.");
  return "/contents/src/content/projects/" + slug + "/copy.json";
}

export class Conflict extends Error {}

async function request(token: string, signal: AbortSignal, endpoint = "", body?: object) {
  const res = await fetch(api + endpoint, {
    signal, cache: "no-store", redirect: "error", credentials: "omit",
    method: body ? "PUT" : "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: JSON.stringify(body),
  });
  if (body && (res.status === 409 || res.status === 422)) throw new Conflict();
  if (!body && endpoint && res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new Error("Check token expiry and repository permissions.");
  if (!res.ok) throw new Error("GitHub request failed (" + res.status + ").");
  return res.json();
}

export async function verifyToken(token: string, signal: AbortSignal) {
  const repo = await request(token, signal);
  if (repo?.permissions?.push !== true) throw new Error("This token needs push access to " + repository + ".");
}

export async function loadCopy(slug: string, token: string, signal: AbortSignal): Promise<Revision | null> {
  const file = await request(token, signal, path(slug) + "?ref=main");
  if (!file) return null;
  if (!file.sha || typeof file.sha !== "string" || file.encoding !== "base64" || typeof file.content !== "string") {
    throw new Error("Invalid GitHub file.");
  }
  const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
  return { copy: parseCopy(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))), sha: file.sha };
}

export async function publishCopy(slug: string, token: string, { copy, sha }: Revision, signal: AbortSignal) {
  const json = JSON.stringify(copy, null, 2) + "\n";
  if (json.includes(token)) throw new Error("Remove the token from the article.");
  const bytes = new TextEncoder().encode(json);
  const content = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
  const result = await request(token, signal, path(slug), {
    message: "Edit " + slug + " article", branch: "main", content, ...(sha && { sha }),
  });
  const shaAfter = result?.content?.sha;
  const commit = result?.commit?.sha;
  if (!shaAfter || typeof shaAfter !== "string" || !commit || typeof commit !== "string") {
    throw new Error("Missing commit confirmation.");
  }
  return { sha: shaAfter, commit };
}
