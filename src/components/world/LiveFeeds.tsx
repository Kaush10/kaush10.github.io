"use client";

import { useEffect } from "react";
import { useCatalog, type Disc, type Game } from "./catalog";
import { useMusic, type Deck } from "./music";

export default function LiveFeeds({ onDeck, onCatalog }: {
  onDeck(deck: Deck): void;
  onCatalog(catalog: { games: Game[]; discs: Disc[] }): void;
}) {
  const deck = useMusic();
  const { games, discs } = useCatalog();
  useEffect(() => onDeck(deck), [deck, onDeck]);
  useEffect(() => onCatalog({ games, discs }), [games, discs, onCatalog]);
  return null;
}
