import { draft, type Pen } from "./print";

/** The picture on a cover. Scenes are drawn in this space, whatever the size of the box. */
export const PANEL = { width: 812, height: 944 };
const { width: W, height: H } = PANEL;
const TURN = Math.PI * 2;

/** Small and repeatable, so a print looks the same on every visit. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Dust for flat ink, and a ramp of dots that thickens downwards for tone. Made once for every print. */
let screens: { grain: HTMLCanvasElement; ramp: HTMLCanvasElement } | undefined;
function getScreens() {
  if (screens) return screens;
  const random = dice(4242);
  const dots = (width: number, height: number, chance: (row: number) => number) => {
    const { canvas, pen } = draft(width, height);
    const image = pen.createImageData(width, height);
    for (let i = 0; i < width * height; i++) image.data[i * 4 + 3] = random() < chance(Math.floor(i / width) / height) ? 255 : 0;
    pen.putImageData(image, 0, 0);
    return canvas;
  };
  return (screens = { grain: dots(406, 472, () => 0.045), ramp: dots(406, 472, (row) => row) });
}

type Plate = {
  pen: Pen;
  /** Cut dots out of what is printed so far, few at one edge of the box and more towards the other. */
  fade(x: number, y: number, width: number, height: number, up?: boolean): void;
  /** Take ink away inside a shape. */
  cut(shape: () => void): void;
};

/**
 * One ink on one plate. Plates land a pixel or two off, and where inks overlap on pale paper they darken.
 * On dark paper the ink is opaque and covers.
 */
function print(to: Pen, ink: string, [dx, dy]: [number, number], blend: GlobalCompositeOperation, draw: (plate: Plate) => void) {
  const { grain, ramp } = getScreens();
  const { canvas, pen } = draft(W, H);
  pen.fillStyle = pen.strokeStyle = ink;
  pen.lineJoin = "round";
  const cut = (shape: () => void) => {
    pen.save();
    pen.globalCompositeOperation = "destination-out";
    shape();
    pen.restore();
  };
  draw({
    pen,
    cut,
    fade: (x, y, width, height, up = false) => cut(() => {
      pen.imageSmoothingEnabled = false;
      pen.translate(x, up ? y + height : y);
      if (up) pen.scale(1, -1);
      pen.drawImage(ramp, 0, 0, width, height);
    }),
  });
  cut(() => pen.drawImage(grain, 0, 0, W, H));
  to.save();
  to.globalCompositeOperation = blend;
  to.drawImage(canvas, dx, dy);
  to.restore();
}

function shape(pen: Pen, points: readonly (readonly [number, number])[]) {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.closePath();
  pen.fill();
}
function disc(pen: Pen, x: number, y: number, radius: number) {
  pen.beginPath();
  pen.arc(x, y, radius, 0, TURN);
  pen.fill();
}

type Scene = (print: (ink: number, offset: [number, number], draw: (plate: Plate) => void) => void) => void;
export type Edition = { stock: string; inks: string[]; /** The ink that sets the words. */ words: string; scene: Scene };

/** A stepped tower, widest at the foot. */
function ziggurat(pen: Pen, x: number, foot: number, width: number, tall: number, steps: number) {
  for (let i = 0; i < steps; i++) {
    const share = 1 - (i / steps) * 0.72;
    pen.fillRect(x - (width * share) / 2, foot - (tall * (i + 1)) / steps, width * share, tall / steps + 1);
  }
  pen.fillRect(x - 4, foot - tall * 1.16, 8, tall * 0.18);
}

/** Four lanes run through a deco city to a tower with a keyhole in it. */
const lanes: Scene = (print) => {
  const [cx, horizon] = [W / 2, 560];
  print(1, [2, 0], ({ pen, fade, cut }) => {
    pen.fillRect(0, 0, W, horizon + 40);
    cut(() => {
      for (let i = 0; i < 26; i += 2) {
        const [a, b] = [Math.PI + (i / 26) * Math.PI, Math.PI + ((i + 1) / 26) * Math.PI];
        shape(pen, [[cx, horizon], [cx + Math.cos(a) * 1200, horizon + Math.sin(a) * 1200], [cx + Math.cos(b) * 1200, horizon + Math.sin(b) * 1200]]);
      }
    });
    fade(0, 0, W, horizon * 0.8, true);
    disc(pen, cx, 330, 214);
  });
  print(2, [-2, 2], ({ pen, cut, fade }) => {
    disc(pen, cx, 330, 168);
    cut(() => disc(pen, cx, 330, 146));
    // The lanes come at the reader and lift over the edge
    for (const [near, far] of [[-0.86, -0.13], [-0.3, -0.045], [0.3, 0.045], [0.86, 0.13]]) {
      shape(pen, [[cx + near * W * 0.72 - 62, H], [cx + near * W * 0.72 + 62, H], [cx + far * W + 7, horizon + 26], [cx + far * W - 7, horizon + 26]]);
    }
    fade(0, horizon, W, 190, true);
  });
  print(0, [0, 0], ({ pen, cut, fade }) => {
    for (const side of [-1, 1]) {
      ziggurat(pen, cx + side * 262, horizon + 40, 150, 330, 6);
      ziggurat(pen, cx + side * 392, horizon + 60, 210, 470, 7);
      ziggurat(pen, cx + side * 168, horizon + 30, 86, 214, 5);
    }
    ziggurat(pen, cx, horizon + 40, 176, 452, 8);
    pen.fillRect(0, horizon + 28, W, 16);
    // Lit windows, floor by floor
    const random = dice(11);
    cut(() => {
      for (let y = 190; y < horizon + 10; y += 17) for (let x = 8; x < W; x += 13) if (random() < 0.24) pen.fillRect(x, y, 6, 10);
    });
    pen.fillRect(cx - 60, 322, 120, 170);
    cut(() => {
      disc(pen, cx, 382, 34);
      shape(pen, [[cx - 14, 398], [cx + 14, 398], [cx + 31, 474], [cx - 31, 474]]);
    });
    // Rails between the lanes, on posts that shrink with distance
    pen.lineWidth = 9;
    for (const x of [-0.63, 0, 0.63]) {
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) ** 1.7;
        const [px, py, tall] = [cx + x * W * (0.72 - 0.63 * (1 - t)), horizon + 40 + (H - horizon) * t * 1.05, 20 + 190 * t];
        if (x) pen.fillRect(px - 2 - 7 * t, py - tall, 4 + 14 * t, tall);
        if (x) pen.fillRect(px - 12 - 34 * t, py - tall, 24 + 68 * t, 4 + 9 * t);
      }
    }
    shape(pen, [[0, H], [0, H - 150], [190, H]]);
    shape(pen, [[W, H], [W, H - 150], [W - 190, H]]);
    fade(cx - 88, horizon - 60, 176, 110, false);
  });
};

/** A glider comes down on the last safe island, with the storm closing in. */
const storm: Scene = (print) => {
  const random = dice(29);
  print(0, [0, 0], ({ pen, fade, cut }) => {
    pen.fillRect(0, 0, W, H);
    fade(0, 60, W, 660);
    // Yellow prints on bare paper, or it would come out green
    cut(() => {
      disc(pen, 236, 250, 122);
      disc(pen, 476, 300, 190);
      shape(pen, [[96, 716], [300, 668], [470, 690], [610, 716], [470, 742], [240, 744]]);
      pen.fillRect(392, 600, 70, 90);
    });
    pen.fillRect(0, 806, W, 140);
    cut(() => {
      pen.lineWidth = 7;
      for (let i = 0; i < 15; i++) {
        const [x, y] = [random() * W, 822 + random() * 110];
        pen.fillRect(x, y, 50 + random() * 120, 6);
      }
    });
  });
  print(2, [-3, 2], ({ pen, cut }) => {
    disc(pen, 236, 250, 122);
    // Lit side of the island, the house and the canopy
    shape(pen, [[96, 716], [300, 668], [470, 690], [610, 716], [470, 742], [240, 744]]);
    shape(pen, [[392, 600], [462, 600], [462, 690], [392, 690]]);
    cut(() => pen.fillRect(418, 634, 20, 26));
    for (const [a, b] of [[-0.62, -0.2], [0.22, 0.64]]) {
      pen.beginPath();
      pen.moveTo(476, 300);
      pen.arc(476, 300, 190, -Math.PI / 2 + a, -Math.PI / 2 + b);
      pen.fill();
    }
  });
  print(1, [2, -1], ({ pen, cut, fade }) => {
    // The wall of the storm: rolls of cloud up the right side and along the top
    for (let i = 0; i < 34; i++) {
      const t = i / 33;
      const a = -2.15 + t * 2.75;
      disc(pen, 330 + Math.cos(a) * (520 + random() * 60), 470 + Math.sin(a) * (560 + random() * 50), 96 + random() * 58);
    }
    cut(() => {
      pen.lineWidth = 9;
      for (let i = 0; i < 9; i++) {
        pen.beginPath();
        pen.arc(330, 470, 470 + i * 34, -1.9 + 0.12 * (i % 3), 0.35 - 0.1 * (i % 4));
        pen.stroke();
      }
      shape(pen, [[742, 330], [676, 470], [722, 470], [664, 604], [790, 432], [738, 432], [790, 330]]);
    });
    fade(500, 640, W - 500, 300);
    // Cliffs under the island
    shape(pen, [[96, 716], [240, 744], [470, 742], [610, 716], [560, 800], [500, 790], [452, 872], [392, 822], [330, 900], [276, 818], [206, 842], [160, 774]]);
    cut(() => {
      for (let i = 0; i < 12; i++) shape(pen, [[150 + i * 38, 750], [160 + i * 38, 750], [172 + i * 36, 800 + (i % 4) * 16]]);
    });
    // Roof, pines and the rest of the canopy
    shape(pen, [[378, 604], [427, 556], [476, 604]]);
    for (const [x, y, s] of [[160, 712, 1], [206, 700, 1.35], [262, 690, 1.05], [326, 684, 1.5], [520, 700, 1.3], [566, 710, 0.95]]) {
      for (let k = 0; k < 3; k++) shape(pen, [[x - (26 - k * 5) * s, y - k * 22 * s], [x + (26 - k * 5) * s, y - k * 22 * s], [x, y - (42 + k * 24) * s]]);
      pen.fillRect(x - 4, y - 4, 8, 16);
    }
    for (const [a, b] of [[-1.12, -0.62], [-0.2, 0.22], [0.64, 1.12]]) {
      pen.beginPath();
      pen.moveTo(476, 300);
      pen.arc(476, 300, 190, -Math.PI / 2 + a, -Math.PI / 2 + b);
      pen.fill();
    }
    cut(() => {
      for (let i = -2; i <= 2; i++) {
        pen.beginPath();
        pen.ellipse(476 + i * 78, 222 + Math.abs(i) * 17, 44, 26, i * 0.32, 0, TURN);
        pen.fill();
      }
      pen.fillRect(300, 262, 352, 60);
    });
    pen.lineWidth = 4;
    for (const x of [306, 390, 476, 562, 646]) {
      pen.beginPath();
      pen.moveTo(x, x === 306 || x === 646 ? 218 : 236);
      pen.lineTo(476, 366);
      pen.stroke();
    }
    // Whoever hangs from it: a pack, legs that swing
    disc(pen, 476, 376, 15);
    pen.fillRect(462, 390, 28, 40);
    pen.lineWidth = 11;
    for (const [x, y] of [[452, 470], [492, 474]]) {
      pen.beginPath();
      pen.moveTo(476, 426);
      pen.quadraticCurveTo(x - 4, 440, x, y);
      pen.stroke();
    }
  });
};

/** A tower of old televisions, every one on a different channel. */
const channels: Scene = (print) => {
  const sets = [
    { x: 92, y: 560, w: 400, h: 300, turn: -0.03 }, { x: 470, y: 612, w: 262, h: 236, turn: 0.05 },
    { x: 190, y: 300, w: 330, h: 252, turn: 0.045 }, { x: 494, y: 392, w: 226, h: 206, turn: -0.06 }, { x: 262, y: 96, w: 246, h: 196, turn: -0.05 },
  ];
  const each = (pen: Pen, draw: (w: number, h: number, i: number) => void) =>
    sets.forEach(({ x, y, w, h, turn }, i) => {
      pen.save();
      pen.translate(x + w / 2, y + h / 2);
      pen.rotate(turn);
      draw(w, h, i);
      pen.restore();
    });
  const glass = (pen: Pen, w: number, h: number) => {
    pen.beginPath();
    pen.roundRect(-w * 0.43, -h * 0.4, w * 0.66, h * 0.76, 26);
  };
  print(2, [3, 1], ({ pen, cut, fade }) => {
    disc(pen, 430, 420, 372);
    fade(40, 40, 780, 800, true);
    // Hazard tape across the floor
    pen.fillRect(0, 868, W, 76);
    cut(() => {
      for (let x = -80; x < W; x += 92) shape(pen, [[x, 944], [x + 46, 944], [x + 122, 868], [x + 76, 868]]);
    });
  });
  print(1, [0, 0], ({ pen, cut }) => {
    each(pen, (w, h, i) => {
      pen.beginPath();
      pen.roundRect(-w / 2, -h / 2, w, h, 20);
      pen.fill();
      cut(() => {
        glass(pen, w, h);
        pen.fill();
        for (let k = 0; k < 6; k++) pen.fillRect(w * 0.29, h * (0.08 + k * 0.05), w * 0.14, 5);
        disc(pen, w * 0.36, -h * 0.27, h * 0.075);
        disc(pen, w * 0.36, -h * 0.07, h * 0.055);
      });
      pen.fillRect(-w * 0.36, h / 2 - 2, w * 0.1, 16);
      pen.fillRect(w * 0.24, h / 2 - 2, w * 0.1, 16);
      if (i === 4) {
        pen.lineWidth = 6;
        for (const side of [-1, 1]) {
          pen.beginPath();
          pen.moveTo(0, -h / 2);
          pen.lineTo(side * 92, -h / 2 - 92);
          pen.stroke();
          disc(pen, side * 92, -h / 2 - 92, 8);
        }
      }
    });
  });
  print(0, [-2, 2], ({ pen, cut, fade }) => {
    each(pen, (w, h, i) => {
      pen.save();
      glass(pen, w, h);
      pen.clip();
      const [left, top, wide, tall] = [-w * 0.43, -h * 0.4, w * 0.66, h * 0.76];
      pen.fillRect(left, top, wide, tall);
      cut(() => {
        if (i === 0) {
          // Two eyes that have seen you
          for (const side of [-1, 1]) {
            pen.beginPath();
            pen.ellipse(-w * 0.1 + side * w * 0.15, -h * 0.03, w * 0.085, h * 0.17, side * 0.12, 0, TURN);
            pen.fill();
          }
          pen.fillRect(-w * 0.2, h * 0.22, w * 0.2, 10);
        } else if (i === 1) {
          for (let k = 0; k < 9; k++) pen.fillRect(left + 14 + k * 18, top + tall * (0.3 + 0.28 * Math.abs(Math.sin(k * 1.9))), 10, tall);
        } else if (i === 2) {
          for (let k = -4; k < 10; k++) shape(pen, [[left + k * 46, top + tall], [left + k * 46 + 23, top + tall], [left + k * 46 + 113, top], [left + k * 46 + 90, top]]);
        } else if (i === 3) {
          for (let r = 4; r > 0; r--) {
            pen.lineWidth = 9;
            pen.beginPath();
            pen.arc(-w * 0.1, -h * 0.02, r * 20, 0, TURN);
            pen.stroke();
          }
        } else {
          shape(pen, [[-w * 0.24, -h * 0.2], [-w * 0.24, h * 0.18], [w * 0.1, -h * 0.01]]);
        }
      });
      if (i === 0) for (const side of [-1, 1]) disc(pen, -w * 0.1 + side * w * 0.15 + 9, -h * 0.05, 15);
      cut(() => {
        for (let y = top; y < top + tall; y += 9) pen.fillRect(left, y, wide, 2);
      });
      pen.restore();
    });
    // The lead that runs off to the socket
    pen.lineWidth = 9;
    pen.beginPath();
    pen.moveTo(98, 780);
    pen.bezierCurveTo(20, 800, 90, 872, 20, 860);
    pen.stroke();
    fade(0, 700, 60, 200);
  });
};

/** Far below ground, a bench and one lamp that somebody keeps lit. */
const lantern: Scene = (print) => {
  const random = dice(63);
  const [lx, ly] = [548, 430];
  /** Rock that closes in from both sides, with teeth. */
  const cave = (pen: Pen, reach: number, teeth: number, tall: number) => {
    for (const side of [0, 1]) {
      const at = (x: number) => (side ? W - x : x);
      const points: [number, number][] = [[at(-10), -10], [at(reach * 1.5), -10]];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        points.push([at(reach * (0.45 + 0.75 * (2 * t - 1) ** 2) + (i % 2 ? 26 : -18) * (0.5 + random())), t * H]);
      }
      shape(pen, [...points, [at(-10), H + 10]]);
    }
    for (let i = 0; i < teeth; i++) {
      const [x, w] = [random() * W, 16 + random() * 34];
      shape(pen, [[x - w, -5], [x + w, -5], [x + w * 0.2, tall * (0.3 + 0.7 * random())]]);
    }
  };
  print(1, [2, 1], ({ pen, cut, fade }) => {
    pen.fillRect(0, 0, W, H);
    cut(() => {
      for (let r = 0; r < 4; r++) disc(pen, lx, ly, 330 - r * 14);
    });
    pen.save();
    disc(pen, lx, ly, 330);
    pen.restore();
    fade(0, 0, W, 470, true);
    fade(0, 470, W, 480);
    // Old shells grown into the far wall
    cut(() => {
      pen.lineWidth = 7;
      for (const [x, y, s] of [[214, 330, 1], [330, 560, 0.62], [690, 200, 0.7]]) {
        pen.beginPath();
        for (let a = 0; a < 17; a += 0.15) pen.lineTo(x + Math.cos(a) * a * 6.6 * s, y + Math.sin(a) * a * 6.6 * s);
        pen.stroke();
      }
    });
  });
  print(0, [0, 0], ({ pen, cut, fade }) => {
    disc(pen, lx, ly, 196);
    fade(lx - 200, ly - 200, 400, 420, true);
    cut(() => disc(pen, lx, ly, 74));
    // Rim light on the floor, the bench and its iron back
    pen.beginPath();
    pen.ellipse(420, 824, 400, 26, 0, 0, TURN);
    pen.fill();
    pen.lineWidth = 9;
    pen.fillRect(140, 716, 290, 18);
    pen.fillRect(140, 744, 290, 10);
    for (const x of [166, 394]) {
      pen.beginPath();
      pen.moveTo(x, 742);
      pen.quadraticCurveTo(x + (x < 200 ? -26 : 26), 782, x, 820);
      pen.stroke();
      disc(pen, x + (x < 200 ? -30 : 30), 620, 13);
    }
    for (let i = 0; i < 5; i++) {
      pen.beginPath();
      pen.arc(170 + i * 57, 664, 25, 0, TURN);
      pen.stroke();
    }
    pen.fillRect(136, 624, 298, 10);
    // Lamp post
    pen.fillRect(lx - 7, ly + 92, 14, 300);
    pen.fillRect(lx - 30, 800, 60, 22);
    for (let i = 0; i < 38; i++) disc(pen, random() * W, 60 + random() * 700, 1.6 + random() * 3.4);
  });
  print(2, [-1, 1], ({ pen, cut }) => {
    disc(pen, lx, ly, 62);
    cut(() => {
      disc(pen, lx + 6, ly + 8, 20);
      pen.fillRect(lx - 4, ly - 62, 8, 124);
    });
    pen.fillRect(lx - 52, ly - 84, 104, 14);
    shape(pen, [[lx - 40, ly - 84], [lx + 40, ly - 84], [lx, ly - 128]]);
    pen.fillRect(lx - 46, ly + 68, 92, 16);
  });
  print(3, [0, 0], ({ pen }) => {
    cave(pen, 104, 15, 190);
    pen.fillRect(0, 850, W, 100);
    for (let x = 0; x < W; x += 46) shape(pen, [[x - 34, 856], [x + 34, 856], [x + 8, 826 - random() * 34]]);
  });
};

/** A needle draws its thread between the bell towers, up towards the light. */
const thread: Scene = (print) => {
  const path = (pen: Pen) => {
    pen.beginPath();
    pen.moveTo(-20, 868);
    pen.bezierCurveTo(260, 820, 330, 560, 170, 470);
    pen.bezierCurveTo(30, 390, 70, 236, 260, 262);
    pen.bezierCurveTo(500, 296, 690, 470, 560, 612);
    pen.bezierCurveTo(456, 720, 330, 600, 470, 470);
  };
  print(2, [2, 0], ({ pen, cut, fade }) => {
    disc(pen, 520, 300, 248);
    cut(() => {
      pen.lineWidth = 6;
      for (let r = 40; r < 250; r += 24) {
        pen.beginPath();
        pen.arc(520, 300, r, 0, TURN);
        pen.stroke();
      }
    });
    fade(270, 300, 500, 260);
    pen.fillRect(0, 880, W, 70);
  });
  /** A tower that hangs from its own bell. */
  const tower = (pen: Pen, cut: (shape: () => void) => void, x: number, top: number, w: number) => {
    pen.beginPath();
    pen.moveTo(x - w, top + w * 1.7);
    pen.bezierCurveTo(x - w * 0.8, top + w * 1.2, x - w * 0.86, top + w * 0.2, x, top);
    pen.bezierCurveTo(x + w * 0.86, top + w * 0.2, x + w * 0.8, top + w * 1.2, x + w, top + w * 1.7);
    pen.fill();
    pen.fillRect(x - w * 0.56, top + w * 1.6, w * 1.12, H);
    pen.fillRect(x - 5, top - w * 0.55, 10, w * 0.6);
    disc(pen, x, top - w * 0.55, w * 0.1);
    cut(() => {
      pen.fillRect(x - w * 0.94, top + w * 1.38, w * 1.88, w * 0.07);
      for (let y = top + w * 2.2; y < H; y += w * 1.15) {
        pen.beginPath();
        pen.arc(x, y, w * 0.2, Math.PI, TURN);
        pen.rect(x - w * 0.2, y - 1, w * 0.4, w * 0.42);
        pen.fill();
      }
    });
  };
  print(1, [0, 0], ({ pen, cut, fade }) => {
    tower(pen, cut, 668, 330, 104);
    tower(pen, cut, 420, 560, 66);
    fade(300, 640, 512, 420);
    tower(pen, cut, 156, 520, 124);
    shape(pen, [[0, H], [0, 860], [180, 892], [430, 868], [640, 900], [W, 862], [W, H]]);
    // Coral along the ground
    const random = dice(8);
    pen.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 94;
      for (let k = -2; k < 3; k++) {
        pen.lineWidth = 11 - Math.abs(k) * 2;
        pen.beginPath();
        pen.moveTo(x, 900);
        pen.quadraticCurveTo(x + k * 8, 860, x + k * (16 + random() * 10), 838 - random() * 56);
        pen.stroke();
      }
    }
  });
  print(0, [-2, 2], ({ pen, cut }) => {
    pen.lineCap = "round";
    pen.lineWidth = 15;
    path(pen);
    pen.stroke();
    cut(() => {
      // Twist in the thread
      pen.lineWidth = 3;
      pen.setLineDash([5, 17]);
      path(pen);
      pen.stroke();
    });
    pen.save();
    pen.translate(516, 424);
    pen.rotate(0.72);
    pen.beginPath();
    pen.moveTo(0, -396);
    pen.quadraticCurveTo(30, -60, 17, 58);
    pen.quadraticCurveTo(0, 88, -17, 58);
    pen.quadraticCurveTo(-30, -60, 0, -396);
    pen.fill();
    cut(() => {
      pen.beginPath();
      pen.ellipse(0, 42, 6, 25, 0, 0, TURN);
      pen.fill();
      pen.fillRect(-2, -330, 3, 330);
    });
    pen.restore();
  });
};

/** Towers from the pavement up, seen through a set that is losing the signal. */
const signal: Scene = (print) => {
  const random = dice(2077);
  const vx = 470;
  /** A slab that leans towards the vanishing point overhead. */
  const slab = (pen: Pen, x: number, w: number, top: number) => {
    const at = (px: number, y: number): [number, number] => [px + (vx - px) * (1 - y / H) * 0.62, y];
    shape(pen, [at(x, top), at(x + w, top), at(x + w, H), at(x, H)]);
    return at;
  };
  const bands = Array.from({ length: 7 }, (_, i) => ({ y: 210 + i * 96 + random() * 40, tall: 10 + random() * 26, slip: (random() - 0.5) * 120 }));
  const glitch = (pen: Pen) => {
    for (const { y, tall, slip } of bands) {
      const strip = draft(W, tall);
      strip.pen.drawImage(pen.canvas, 0, y, W, tall, 0, 0, W, tall);
      pen.clearRect(0, y, W, tall);
      pen.drawImage(strip.canvas, slip, y);
    }
  };
  print(2, [4, 0], ({ pen, cut, fade }) => {
    disc(pen, 500, 300, 226);
    cut(() => [0.1, 0.24, 0.37, 0.49, 0.6, 0.7, 0.79, 0.87].forEach((t, i) => pen.fillRect(250, 300 + 226 * t, 500, 5 + i * 2.4)));
    fade(270, 80, 460, 420, true);
    for (const [x, y, w, h] of [[92, 420, 62, 230], [664, 520, 88, 64], [330, 680, 118, 42], [690, 300, 40, 150]]) pen.fillRect(x, y, w, h);
    glitch(pen);
  });
  print(1, [-4, 2], ({ pen, cut, fade }) => {
    slab(pen, 300, 190, 330);
    slab(pen, 520, 150, 250);
    slab(pen, -150, 210, 150);
    fade(0, 200, W, 760);
    // Traffic in the air
    pen.lineWidth = 6;
    for (let i = 0; i < 5; i++) {
      pen.beginPath();
      pen.moveTo(-10, 560 - i * 62);
      pen.quadraticCurveTo(vx - 60, 470 - i * 64, W + 10, 330 - i * 70);
      pen.stroke();
    }
    cut(() => pen.fillRect(0, 0, 40, 40));
    glitch(pen);
  });
  print(0, [0, 0], ({ pen, cut, fade }) => {
    for (const [x, w, top] of [[-240, 250, 40], [60, 150, 396], [664, 330, 120], [430, 120, 520], [240, 120, 590]]) {
      const at = slab(pen, x, w, top);
      cut(() => {
        for (let y = top + 26; y < H; y += 24 + (y - top) * 0.02) {
          if (random() < 0.2) continue;
          const [a, b] = [0.1 + random() * 0.3, 0.55 + random() * 0.35];
          const [l, m] = [at(x + w * a, y), at(x + w * b, y)];
          pen.fillRect(l[0], y, m[0] - l[0], 5 + (y / H) * 5);
        }
      });
    }
    // Signs without words: three made-up glyphs on a tall board
    pen.fillRect(84, 408, 78, 252);
    cut(() => {
      for (let i = 0; i < 3; i++) {
        const y = 424 + i * 78;
        pen.fillRect(98, y, 50, 9);
        pen.fillRect(98 + i * 20, y, 9, 58);
        pen.fillRect(98, y + 26 + (i % 2) * 10, 50, 9);
        if (i !== 1) pen.fillRect(98, y + 50, 34, 9);
      }
    });
    // A craft with its lamps on
    shape(pen, [[350, 356], [396, 330], [476, 328], [520, 350], [532, 372], [500, 382], [372, 382]]);
    cut(() => shape(pen, [[404, 338], [440, 336], [440, 352], [392, 354]]));
    // Whoever is walking home
    pen.fillRect(0, 908, W, 40);
    disc(pen, 468, 770, 15);
    shape(pen, [[446, 792], [490, 792], [502, 870], [436, 870]]);
    for (const x of [450, 474]) pen.fillRect(x, 866, 13, 50);
    fade(0, 900, 1, 1);
    glitch(pen);
  });
};

/** The mark, set twice as wide as the sheet, one letter to an ink. */
export const letters = (mark: string): Scene => (print) => {
  [...mark].slice(0, 3).forEach((glyph, i, { length }) => {
    print(i % 2, [i * 3 - 3, 2 - i], ({ pen, fade }) => {
      pen.font = `900 ${H * 0.86}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      pen.textAlign = "center";
      const step = length > 1 ? i / (length - 1) : 0.5;
      pen.fillText(glyph, W * (0.2 + step * 0.6), H * (0.62 + step * 0.34));
      fade(0, H * 0.1, W, H * 0.8, i % 2 === 1);
    });
  });
};

/** Prints drawn for one game, by the mark on its case. */
export const editions: Record<string, Edition> = {
  DL: { stock: "#efdfbf", inks: ["#14343a", "#f0932b", "#c23d1c"], words: "#14343a", scene: lanes },
  FN: { stock: "#f4eee0", inks: ["#2fa4f0", "#5b2fb8", "#ffcf33"], words: "#4a26a0", scene: storm },
  ZZZ: { stock: "#17171b", inks: ["#c9ed49", "#f1ead9", "#f0502a"], words: "#c9ed49", scene: channels },
  HK: { stock: "#0f1828", inks: ["#a9cdea", "#35608f", "#f6f1e2", "#080d17"], words: "#b6d5ee", scene: lantern },
  SS: { stock: "#f5dccb", inks: ["#cf2340", "#331431", "#e2a53c"], words: "#a81a33", scene: thread },
  CP: { stock: "#f5d844", inks: ["#121216", "#0fa7bd", "#e8325e"], words: "#121216", scene: signal },
};

/** Print an edition into the panel at (x, y). */
export function impress(pen: Pen, { stock, inks, scene }: Edition, x: number, y: number) {
  const { canvas, pen: sheet } = draft(W, H);
  sheet.fillStyle = stock;
  sheet.fillRect(0, 0, W, H);
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(stock.slice(at, at + 2), 16));
  const blend = r + g + b > 382 ? "multiply" : "source-over";
  scene((ink, offset, draw) => print(sheet, inks[ink % inks.length], offset, blend, draw));
  pen.drawImage(canvas, x, y);
}
