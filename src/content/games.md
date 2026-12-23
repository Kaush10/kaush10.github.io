# Game library

[games.json](games.json) seeds the library. Use stable IDs, unique marks of up to three letters, six-digit hex colors and zero-based order. Assign featured ranks 1, 2 and 3 once each. Leave other ranks null.

The games wall shows ranks 1, 2 and 3 in the lit niches and the whole list in the drawer below. World Studio saves games, ranks, covers and hover audio to KV, and the wall uses those as soon as they load. This file is what a visitor sees until then, and what the directory without WebGL lists. A game needs `audioSrc` to play on hover and `coverUrl` to show a picture. Without them it stays silent and prints a cover of its own.
