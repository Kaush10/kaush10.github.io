import { useState } from "react";
import { Choice, Choices } from "@/components/console/ui";

/** A list that a search and a row of pills narrow. A row that has just changed stays until one of them is used again. */
export function useNarrow<T, Name extends string>(items: T[], { idOf, words, filters, active, onNarrow }: {
  idOf(item: T): string;
  /** What a row answers to in the search. */
  words(item: T): string;
  /** Each pill after All, and which rows it leaves. */
  filters: Record<Name, (item: T) => boolean>;
  active?: string;
  onNarrow?(): void;
}) {
  type Filter = Name | "All";
  const [{ filter, query, kept }, look] = useState<{ filter: Filter; query: string; kept: string[] }>({ filter: "All", query: "", kept: [] });
  const tests: Record<"All", (item: T) => boolean> & typeof filters = { All: () => true, ...filters };
  const text = query.trim().toLowerCase();
  const matches = (item: T) => tests[filter](item) && words(item).toLowerCase().includes(text);
  const found = items.filter(item => kept.includes(idOf(item)) || matches(item));
  const present = kept.filter(id => found.some(item =>
    idOf(item) === id && (active === undefined || active === id || !matches(item))));
  if (present.length !== kept.length) look({ filter, query, kept: present });

  function narrow(filter: Filter, query: string) {
    look({ filter, query, kept: [] });
    onNarrow?.();
  }

  return {
    query, found, kept,
    /** Nothing is left out, so a row's place here is its place in the list. */
    whole: filter === "All" && !text,
    search: (query: string) => narrow(filter, query),
    widen: () => look({ filter: "All", query: "", kept: [] }),
    /** Only a row that is up can stay. */
    keep: (...ids: string[]) => look({ filter, query, kept: found.map(idOf).filter(id => kept.includes(id) || ids.includes(id)) }),
    none: (noun: string) => `No ${filter === "All" ? "" : filter.toLowerCase() + " "}${noun} matches${query && ` “${query}”`}.`,
    pills: <Choices label="Filter">{(Object.keys(tests) as Filter[]).map(name => <Choice key={name} pressed={filter === name} onClick={() => narrow(name, query)}>
      {name}<small>{items.filter(tests[name]).length}</small>
    </Choice>)}</Choices>,
  };
}
