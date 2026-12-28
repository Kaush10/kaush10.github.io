// Every release attempt from the sample apps' own release line, failures included.
const releases = [
 { "ticket": "station-departures", "commit": "e7cc0674", "outcome": "shipped", "ms": 11439, "wait": 0, "steps": { "build": 427, "tests": 9842, "routes": 484, "going live": 0, "health": 26 }, "total": 21, "passed": 21
 },
 { "ticket": "pick-up-where-you-left-off", "commit": "782fca18", "outcome": "shipped", "ms": 7880, "wait": 1, "steps": { "build": 426, "tests": 7006, "routes": 176, "going live": 0, "health": 16 }, "total": 11, "passed": 11
 },
 { "ticket": "open-a-notebook", "commit": "483d2e70", "outcome": "shipped", "ms": 10133, "wait": 1, "steps": { "build": 351, "tests": 8897, "routes": 449, "going live": 1, "health": 18 }, "total": 12, "passed": 12
 },
 { "ticket": "quiet-hour-times", "commit": "95b45853", "outcome": "shipped", "ms": 61929, "wait": 2, "steps": { "build": 2256, "tests": 58631, "routes": 389, "going live": 1, "health": 64 }, "total": 36, "passed": 36
 },
 { "ticket": "restore-folded-sections", "commit": "f24dddc7", "outcome": "shipped", "ms": 17595, "wait": 1, "steps": { "build": 382, "tests": 16203, "routes": 362, "going live": 1, "health": 105 }, "total": 20, "passed": 20
 },
 { "ticket": "highlight-a-passage", "commit": "3ba158d0", "outcome": "shipped", "ms": 19902, "wait": 0, "steps": { "build": 650, "tests": 18228, "routes": 212, "going live": 1, "health": 85 }, "total": 31, "passed": 31
 },
 { "ticket": "keep-drafts-offline", "commit": "8581a7ad", "outcome": "shipped", "ms": 102732, "wait": 1, "steps": { "build": 687, "tests": 96567, "routes": 1247, "going live": 0, "health": 472 }, "total": 32, "passed": 32
 },
 { "ticket": "import-bookmarks", "commit": "de71f9ba", "outcome": "shipped", "ms": 92477, "wait": 0, "steps": { "build": 547, "tests": 90641, "routes": 440, "going live": 1, "health": 137 }, "total": 45, "passed": 45
 },
 { "ticket": "open-a-stop-from-the-map", "commit": "d39cec0f", "outcome": "failed", "ms": 139445, "wait": 1, "steps": { "build": 812, "tests": 138632 }, "total": 49, "passed": 47, "failures": [{ "file": "map.spec.ts", "name": "the map opens from the list, draws every stop and opens one" }, { "file": "quiet-hours.spec.ts", "name": "the switch appears for late evening only, set to the timetable that runs tonight" } ], "failedStep": "tests", "message": "map.spec.ts: the map opens from the list, draws every stop and opens one quiet-hours.spec.ts: the switch appears for late evening only, set to the timetable that runs tonight", "why": "2 older browser tests ran out of time on a busy build machine. The previous version stayed live."
 },
 { "ticket": "save-a-place", "commit": "f73785c9", "outcome": "failed", "ms": 238893, "wait": 0, "steps": { "build": 1255, "tests": 237637 }, "total": 42, "passed": 40, "failures": [{ "file": "folds.spec.ts", "name": "folding from the middle of a month keeps its header in view" }, { "file": "offline.spec.ts", "name": "a draft waiting in another notebook is marked in the list and does not lose its place in the queue" } ], "failedStep": "tests", "message": "folds.spec.ts: folding from the middle of a month keeps its header in view offline.spec.ts: a draft waiting in another notebook is marked in the list and does not lose its place in the queue", "why": "2 older browser tests ran out of time on a busy build machine. The previous version stayed live."
 },
 { "ticket": "renamed-folders-in-search", "commit": "807ac91f", "outcome": "shipped", "ms": 141770, "wait": 0, "steps": { "build": 404, "tests": 59952, "routes": 30444, "going live": 1, "health": 246 }, "total": 22, "passed": 22
 },
 { "ticket": "renamed-folders-in-search", "commit": "807ac91f", "outcome": "shipped", "ms": 19690, "wait": 1, "steps": { "build": 373, "tests": 17952, "routes": 272, "going live": 1, "health": 166 }, "total": 56, "passed": 56
 },
 { "ticket": "open-a-stop-from-the-map", "commit": "d39cec0f", "outcome": "shipped", "ms": 19508, "wait": 1, "steps": { "build": 702, "tests": 17876, "routes": 250, "going live": 1, "health": 69 }, "total": 49, "passed": 49
 },
 { "ticket": "save-a-place", "commit": "f73785c9", "outcome": "shipped", "ms": 42036, "wait": 1, "steps": { "build": 579, "tests": 40089, "routes": 346, "going live": 0, "health": 225 }, "total": 42, "passed": 42
 },
 { "ticket": "overnight-service-day", "commit": "622cfd15", "outcome": "shipped", "ms": 25094, "wait": 1, "steps": { "build": 302, "tests": 22988, "routes": 863, "going live": 0, "health": 92 }, "total": 59, "passed": 59
 },
 { "ticket": "search-highlights", "commit": "a071f8dc", "outcome": "shipped", "ms": 31955, "wait": 0, "steps": { "build": 237, "tests": 30028, "routes": 416, "going live": 3, "health": 199 }, "total": 65, "passed": 65
 },
 { "ticket": "readable-export-names", "commit": "4fb2d3e9", "outcome": "shipped", "ms": 48050, "wait": 1, "steps": { "build": 203, "tests": 46725, "routes": 235, "going live": 1, "health": 193 }, "total": 53, "passed": 53
 },
 { "ticket": "announce-delays", "commit": "7743883b", "outcome": "shipped", "ms": 32412, "wait": 0, "steps": { "build": 618, "tests": 30816, "routes": 288, "going live": 1, "health": 73 }, "total": 74, "passed": 74
 },
 { "ticket": "keep-map-position", "commit": "60c2bf4e", "outcome": "shipped", "ms": 20236, "wait": 0, "steps": { "build": 246, "tests": 18938, "routes": 256, "going live": 1, "health": 88 }, "total": 81, "passed": 81
 },
 { "ticket": "undo-removed-highlight", "commit": "bf641a14", "outcome": "shipped", "ms": 21547, "wait": 1, "steps": { "build": 241, "tests": 20183, "routes": 252, "going live": 1, "health": 138 }, "total": 75, "passed": 75
 },
 { "ticket": "share-a-filtered-view", "commit": "ee1f8e63", "outcome": "shipped", "ms": 40972, "wait": 1, "steps": { "build": 205, "tests": 39500, "routes": 316, "going live": 0, "health": 224 }, "total": 69, "passed": 69
 },
 { "ticket": "reorder-favourites", "commit": "2b82477f", "outcome": "shipped", "ms": 38870, "wait": 1, "steps": { "build": 512, "tests": 36726, "routes": 469, "going live": 0, "health": 118 }, "total": 91, "passed": 91
 },
 { "ticket": "reading-list-spacing", "commit": "d00b2c71", "outcome": "shipped", "ms": 98505, "wait": 1, "steps": { "build": 832, "tests": 95068, "routes": 484, "going live": 1, "health": 227 }, "total": 77, "passed": 77
 },
 { "ticket": "take-your-notes-with-you", "commit": "506a9dea", "outcome": "shipped", "ms": 72280, "wait": 3071, "steps": { "build": 596, "tests": 70129, "routes": 470, "going live": 1, "health": 153 }, "total": 92, "passed": 92
 },
 { "ticket": "several-drafts", "commit": "5d3f5788", "outcome": "shipped", "ms": 75416, "wait": 1, "steps": { "build": 589, "tests": 72263, "routes": 704, "going live": 0, "health": 220 }, "total": 84, "passed": 84
 },
 { "ticket": "plain-text-export", "commit": "54a13944", "outcome": "shipped", "ms": 56932, "wait": 25620, "steps": { "build": 410, "tests": 53326, "routes": 778, "going live": 0, "health": 326 }, "total": 89, "passed": 89
 },
 { "ticket": "saved-places-by-region", "commit": "537c2953", "outcome": "shipped", "ms": 50240, "wait": 1, "steps": { "build": 742, "tests": 47109, "routes": 500, "going live": 1, "health": 216 }, "total": 95, "passed": 95
 },
 { "ticket": "page-count-line", "commit": "9b3021e7", "outcome": "shipped", "ms": 28788, "wait": 1, "steps": { "build": 324, "tests": 26769, "routes": 464, "going live": 1, "health": 203 }, "total": 94, "passed": 94
 },
 { "ticket": "larger-type", "commit": "9a58972b", "outcome": "shipped", "ms": 41378, "wait": 0, "steps": { "build": 257, "tests": 39734, "routes": 275, "going live": 0, "health": 158 }, "total": 101, "passed": 101
 },
 { "ticket": "empty-notebook-action", "commit": "ff224e96", "outcome": "shipped", "ms": 48409, "wait": 0, "steps": { "build": 257, "tests": 45763, "routes": 524, "going live": 1, "health": 221 }, "total": 103, "passed": 103
 },
 { "ticket": "larger-type", "commit": "9c1b0f40", "outcome": "shipped", "ms": 35125, "wait": 1, "steps": { "build": 416, "tests": 33419, "routes": 294, "going live": 0, "health": 143 }, "total": 103, "passed": 103
 },
 { "ticket": "narrow-notebook-review", "commit": "098ffec3", "outcome": "shipped", "ms": 96916, "wait": 1, "steps": { "build": 5868, "tests": 86691, "routes": 600, "going live": 0, "health": 784 }, "total": 111, "passed": 111
 },
 { "ticket": "notes-original-order", "commit": "2331603f", "outcome": "shipped", "ms": 67059, "wait": 0, "steps": { "build": 1435, "tests": 62588, "routes": 1917, "going live": 1, "health": 240 }, "total": 108, "passed": 108
 },
 { "ticket": "duplicate-announcements", "commit": "be721ef8", "outcome": "shipped", "ms": 106332, "wait": 1, "steps": { "build": 614, "tests": 104295, "routes": 426, "going live": 1, "health": 78 }, "total": 97, "passed": 97
 },
 { "ticket": "next-departure-in-row", "commit": "1c873a94", "outcome": "shipped", "ms": 89329, "wait": 1, "steps": { "build": 471, "tests": 85174, "routes": 1206, "going live": 0, "health": 332 }, "total": 112, "passed": 112
 },
 { "ticket": "trains-past-four", "commit": "6af3c4d5", "outcome": "shipped", "ms": 139558, "wait": 0, "steps": { "build": 656, "tests": 137650, "routes": 339, "going live": 1, "health": 120 }, "total": 116, "passed": 116
 },
 { "ticket": "shared-link-review", "commit": "651a337c", "outcome": "shipped", "ms": 140810, "wait": 1, "steps": { "build": 2387, "tests": 135459, "routes": 688, "going live": 0, "health": 255 }, "total": 118, "passed": 118
 },
 { "ticket": "restore-drill", "commit": "cc8a3997", "outcome": "rolled back", "ms": 95595, "wait": 1, "steps": { "build": 512, "tests": 62872, "routes": 651, "going live": 1, "health": 30229 }, "total": 108, "passed": 108, "failedStep": "health", "message": "page.waitForSelector: Timeout 30000ms exceeded. Call log: - waiting for locator('mark:text-is(\"On Thursdays she practises the cello.\")') to be visible", "restored": "2331603f", "why": "The health check opens the app as a returning reader. Their highlight was gone, so the line put the previous version back."
 },
 { "ticket": "restore-drill", "commit": "bec6b902", "outcome": "shipped", "ms": 31529, "wait": 0, "steps": { "build": 373, "tests": 29773, "routes": 293, "going live": 1, "health": 144 }, "total": 110, "passed": 110
 },
 { "ticket": "keep-last-open-notebook", "commit": "3b3e6873", "outcome": "shipped", "ms": 86803, "wait": 0, "steps": { "build": 373, "tests": 80956, "routes": 1536, "going live": 1, "health": 1064 }, "total": 138, "passed": 138
 },
 { "ticket": "short-title-after-page-one", "commit": "230dee96", "outcome": "shipped", "ms": 80403, "wait": 0, "steps": { "build": 380, "tests": 78053, "routes": 335, "going live": 1, "health": 318 }, "total": 112, "passed": 112
 },
 { "ticket": "open-a-saved-place", "commit": "da076b2f", "outcome": "shipped", "ms": 159271, "wait": 0, "steps": { "build": 346, "tests": 152656, "routes": 1784, "going live": 0, "health": 240 }, "total": 150, "passed": 150
 },
 { "ticket": "changed-platform", "commit": "5e19c7d2", "outcome": "shipped", "ms": 34127, "wait": 1, "steps": { "build": 611, "tests": 32908, "routes": 402, "going live": 1, "health": 204 }, "total": 93, "passed": 93 },
 { "ticket": "copy-with-page", "commit": "c40d1b7e", "outcome": "shipped", "ms": 38344, "wait": 1, "steps": { "build": 548, "tests": 37126, "routes": 433, "going live": 1, "health": 235 }, "total": 105, "passed": 105 },
 { "ticket": "jump-to-a-month", "commit": "a1f6032b", "outcome": "shipped", "ms": 41268, "wait": 1, "steps": { "build": 702, "tests": 39827, "routes": 498, "going live": 1, "health": 239 }, "total": 113, "passed": 113 },
 { "ticket": "find-a-station", "commit": "4b1d88c6", "outcome": "failed", "ms": 35490, "wait": 0, "steps": { "build": 604, "tests": 34886 }, "total": 95, "passed": 94, "failures": [{ "file": "favourites.spec.ts", "name": "the first star can be pressed at 360 px" }], "failedStep": "tests", "message": "favourites.spec.ts: the first star can be pressed at 360 px", "why": "The new search field covered the first star on a phone. The previous version stayed live." },
 { "ticket": "find-a-station", "commit": "9b27e5f4", "outcome": "shipped", "ms": 36018, "wait": 1, "steps": { "build": 593, "tests": 34771, "routes": 417, "going live": 1, "health": 236 }, "total": 95, "passed": 95 },
 { "ticket": "word-count", "commit": "7d3e90ac", "outcome": "shipped", "ms": 39402, "wait": 1, "steps": { "build": 657, "tests": 38015, "routes": 488, "going live": 1, "health": 241 }, "total": 115, "passed": 115 },
 { "ticket": "reading-left", "commit": "f18b62d5", "outcome": "shipped", "ms": 37155, "wait": 1, "steps": { "build": 529, "tests": 35981, "routes": 409, "going live": 1, "health": 235 }, "total": 106, "passed": 106 },
 { "ticket": "start-from-an-entry", "commit": "4c7a90e1", "outcome": "shipped", "ms": 61240, "wait": 1, "steps": { "build": 688, "tests": 59790, "routes": 512, "going live": 1, "health": 249 }, "total": 154, "passed": 154 },
 { "ticket": "place-after-resize", "commit": "e2b6d1f4", "outcome": "shipped", "ms": 47733, "wait": 1, "steps": { "build": 561, "tests": 46490, "routes": 438, "going live": 1, "health": 243 }, "total": 114, "passed": 114 }
];

export default releases;
