type Section = { heading: string; paragraphs: string[] };
export type ArticleLink = { label: string; href: string };
export type ArticleCopy = {
  title: string;
  summary: string;
  /** Missing from what was saved before links could be edited. The repository's apply then. */
  links?: ArticleLink[];
  lead: string;
  frames: (Section & { caption: string })[];
  closing?: Section;
};
export type FullArticle = ArticleCopy & { links: ArticleLink[] };
