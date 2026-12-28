/**
 * SeoulWalk's film: one Wednesday from the plan to the way home, in a single take. scripts/shoot-stages.mjs films it and
 * scripts/render-seoulwalk.mjs puts it in a phone. Times are in seconds, and `cues` are what scripts/shoot-stages.mjs calls cues.
 */
export const film = {
  seconds: 33.4,
  cues: [
    [-2, "click", ".stops button >> nth=3"], [1.2, "click", ".stops button >> nth=3"], [3.2, "click", "#plan .primary"],
    [5.7, "click", "#route .primary"],
    [7.7, "play", "stop"], [10, "click", "#stop .primary"],
    [13.3, "play", "listen"], [16.5, "click", ".done"],
    [21.5, "play", "walk"], [22.9, "click", "button.pin"],
    [25.6, "play", "home"], [31, "click", ".naver"],
  ],
};
/**
 * What the stage shows of it, as [from, seconds]: out on the square as in the stage's picture, the way home, the question at
 * the gate, and the square again up to where it started. The first and the last share half a second, so the loop has no seam.
 */
export const glimpse = [[24.4, 1.15], [27.7, 4.9], [14.9, 4.4], [22, 2.9]];
/** What is going on, under the phone in the article. Each line stays until the next. */
export const chapters = [
  [0, "Pick stops, hours and a budget"],
  [3.2, "Check the route before saving it"],
  [7.7, "See how long the palace is open"],
  [13.3, "Ask out loud about a photo"],
  [21.5, "Tap a place to ask about it"],
  [25.6, "Get the Korean name for Naver Map"],
];
