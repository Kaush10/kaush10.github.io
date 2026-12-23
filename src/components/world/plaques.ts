import copy from "./plaques.json";

type Action = { label: string; href: string };
export type Plaque = {
  eyebrow: string;
  title: string;
  caption: string;
  detail?: string;
  primaryAction?: Partial<Action> & Pick<Action, "label">;
  secondaryAction?: Action;
};

export type ArtifactId = keyof typeof copy.artifacts;
export type StopId = "overview" | ArtifactId;

/** Every word on the page. Edit plaques.json, not the components. */
export const { page, hud, artifacts } = copy;
export const plaque = (id: ArtifactId): Plaque => artifacts[id];

/** The rail, in the order the camera travels it. */
export const STOPS = [
  "overview",
  "keyboard",
  "riduMonitor",
  "thorHandheld",
  "turntable",
  "gamesShelf",
  "deskIndex",
] as const satisfies readonly StopId[];

export const stopLabel = (id: StopId) => (id === "overview" ? hud.overview.label : artifacts[id].title);

/** `#turntable` to its stop. Anything unknown is the overview. */
export const stopFromHash = (hash: string): StopId => STOPS.find((id) => hash === `#${id}`) ?? "overview";
