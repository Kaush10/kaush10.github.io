type Section = { heading: string; paragraphs: string[] };
export type ArticleCopy = {
  title: string;
  summary: string;
  lead: string;
  frames: (Section & { caption: string })[];
  closing?: Section;
};
