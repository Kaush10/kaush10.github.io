// What the team learned, on the ticket where it came up.
export const lessons = [
  { ticket: "open-a-notebook", lesson: "The app forgets which notebook was open.", guard: "Reload on the second notebook, not the first." },
  { ticket: "keep-drafts-offline", lesson: "The server is a stand-in, so real network errors are still untested.", guard: "Drop the connection during a save, then close the page." },
  { ticket: "renamed-folders-in-search", lesson: "A release went live with 22 checks, because the browser tests never started.", guard: "Compare the number of checks with the version that is live." },
  { ticket: "save-a-place", lesson: "Two older tests ran out of time while the build machine was at 100 percent.", guard: "Release the same commit again before touching the code." },
  { ticket: "overnight-service-day", lesson: "The trains were right in all 45 cases. Only the label was wrong.", guard: "Print the real times before writing down what to expect." },
  { ticket: "announce-delays", lesson: "A delay that flips back and forth is read out every time.", guard: "Send 4, 5, 4, 5 and count the lines a screen reader gets." },
  { ticket: "several-drafts", lesson: "Two tabs on the same draft still overwrite each other.", guard: "Type in both tabs, then reload the first." },
  { ticket: "reading-list-spacing", lesson: "A row can look wrong because of alignment, not spacing.", guard: "Measure where the text starts against its cover." },
  { ticket: "larger-type", lesson: "With the notes beside the page, a small tablet held 21 characters a line.", guard: "Check 641 and 801 px as well as 360 and 960." },
  { ticket: "narrow-notebook-review", lesson: "With the keyboard open, the save button was 58 to 114 px below the edge.", guard: "Measure 24 cases, from 320 px wide to a phone on its side." },
  { ticket: "long-notebook-load", lesson: "1230 of 1253 ms went on waiting for three pages in a row.", guard: "Time the first rows and the last rows separately." },
  { ticket: "keep-last-open-notebook", lesson: "A saved scroll offset points at rows that haven’t loaded yet.", guard: "Reload on row 51 with 1200 ms for each page." },
  { ticket: "restore-drill", lesson: "One changed word in a published page takes a reader’s highlight away.", guard: "Keep a fingerprint of every published page." },
  { ticket: "copy-with-page", lesson: "A browser can refuse the clipboard, and the button said Copied anyway.", guard: "Block the clipboard, press Copy and look for the text to copy by hand." },
  { ticket: "jump-to-a-month", lesson: "The list went to the right month and the keyboard stayed behind.", guard: "Press Tab after every jump and read where it lands." },
  { ticket: "find-a-station", lesson: "A test file that passes says nothing about the screen it was added to.", guard: "Refuse a release until the whole suite has run on that commit." },
];

// Requests that began with something the team noticed. The rest came from you.
export const found = new Set(["overnight-service-day", "undo-removed-highlight", "reading-list-spacing", "page-count-line", "narrow-notebook-review", "notes-original-order",
  "duplicate-announcements", "trains-past-four", "short-title-after-page-one", "open-a-saved-place", "fewer-tests-than-before", "name-the-night", "larger-text-in-saved-places", "clocks-go-forward"]);

// Letters that handed work on, with the reason.
export const handovers = [
  ["S59-2-saved-places-layout", "The list works. The layout needs a designer"],
  ["S65-2-spacing-pass", "Screens that need a spacing pass"],
  ["S65-1-highlights-and-search", "Search moves to a second builder"],
  ["S62-1-service-day", "The hours around midnight need their own pass"],
  ["S75-3-check-the-shared-link", "Someone who hasn’t seen the link should try it"],
  ["S66-1-place-after-reload", "The cause is known. The fix is a builder’s"],
  ["S59-7-break-the-month-jump", "Someone who didn’t build it should try to get lost"],
];
