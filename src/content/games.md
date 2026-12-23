# Game library

[games.json](games.json) seeds the library. Use stable IDs, unique marks of up to three letters, six-digit hex colors and zero-based order. Assign featured ranks 1, 2 and 3 once each. Leave other ranks null.

The current 3D shelf reads the first three bundled entries. World Studio saves the full library and its featured ranks to KV for the World data client. The bundled shelf and directory change on rebuild.
