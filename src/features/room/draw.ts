import type { Activity } from "../../types";
import { atlas, scenes, frameAt, ease, type View } from "./scenes";

const walls = {
  home: "M24 159L385 10L747 166V376L437 503H294L24 388Z",
  office: "M24 159L385 10L749 166V376L437 503H294L24 388Z",
  gym: "M19 168L390 6L750 166V360L390 501L19 374Z",
  train: "M0 0H768V512H0Z",
};
const windows = {
  home: "M221 111L320 71L337 123L349 135L349 159L207 208L218 155Z",
  office: "M218 111L320 71L338 128L347 138L347 167L205 216L216 156Z",
  gym: "M186 137L279 94L301 143L302 174L166 224L181 181Z",
  train:
    "M180 134H570Q585 134 585 154V239Q585 258 568 258H194Q173 258 173 237V150Q173 134 180 134Z",
};
const loftWindows = {
  home: "M182 124L365 48V160L182 235Z",
  office: "M179 126L358 52V165L251 209L235 191L185 193L179 225Z",
  gym: "M155 144L299 82V171L155 235Z",
  train: windows.train,
};
type Ctx = CanvasRenderingContext2D;
function clip(c: Ctx, path: string, fn: () => void) {
  c.save();
  c.clip(new Path2D(path));
  fn();
  c.restore();
}
function glow(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function sprite(
  c: Ctx,
  image: CanvasImageSource,
  i: number,
  [x, y, size]: View,
  cols = atlas.columns,
  h = size,
) {
  const s = atlas.cell;
  c.drawImage(
    image,
    (i % cols) * s,
    Math.floor(i / cols) * s,
    s,
    s,
    x - size / 2,
    y - h,
    size,
    h,
  );
}
function steam(c: Ctx, x: number, y: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const p = (i / 3 + t * 0.55) % 1;
    c.beginPath();
    c.arc(x + Math.sin(p * 6) * 3, y - p * 25, 1 + p * 2, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,248,220," + (1 - p) * 0.67 + ")";
    c.fill();
  }
}
function display(c: Ctx, work: boolean, t: number, loft: boolean) {
  c.save();
  if (loft && !work) c.transform(0.84, -0.34, 0, 0.84, 557, 329);
  else if (loft) c.transform(0.58, 0.193, 0, 0.72, 434, 178);
  else if (work) c.transform(0.54, 0.205, 0, 0.69, 436, 175);
  else c.transform(0.8, -0.33, 0, 0.8, 598, 316);
  clip(c, "M0 0H78V53H0Z", () => {
    c.fillStyle = work ? "#22374e" : "#80b8d3";
    c.fillRect(0, 0, 78, 53);
    if (work) {
      c.fillStyle = "#465779";
      c.fillRect(0, 0, 78, 5);
      c.fillRect(0, 5, 12, 48);
      for (let i = 0; i < 8; i++) {
        c.fillStyle = ["#ffbc99", "#88dbc9", "#f2d9ae"][i % 3];
        c.fillRect(
          15 + (i % 3) * 4,
          9 + i * 5,
          i === 7 ? 1 + ((t * 16) % 40) : 13 + ((i * 11) % 34),
          2,
        );
      }
      c.save();
      c.translate(Math.sin(t * 2) * 16, Math.cos(t * 2) * 10);
      c.fillStyle = "white";
      c.fill(new Path2D("M48 20l2 11 3-4 4-1Z"));
      c.restore();
      c.fillRect(16 + ((t * 16) % 40), 44, 1, 4);
    } else {
      c.fillStyle = "#ffeaaf";
      c.beginPath();
      c.arc(61, 12, 6, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 6; i++) {
        const x = i * 21 - ((t * 8) % 21) - 20;
        c.fillStyle = "#438477";
        c.fill(new Path2D("M" + x + " 45l14 -23 16 23Z"));
      }
      c.fillStyle = "#a7ce76";
      c.fillRect(0, 41, 78, 12);
      const jump = Math.max(0, Math.sin(t * 4)) * 18;
      c.fillStyle = "#fff6df";
      c.fillRect(20, 33 - jump, 10, 8);
      c.fillRect(21, 29 - jump, 3, 5);
      c.fillRect(26, 29 - jump, 3, 5);
      c.fillStyle = "#4f3b42";
      c.fillRect(27, 35 - jump, 2, 2);
      c.fillStyle = "#f6c34b";
      c.fillRect(78 - ((t * 36) % 90), 31, 5, 6);
    }
  });
  c.restore();
}
export type Art = {
  loft: boolean;
  room: CanvasImageSource;
  actor: HTMLCanvasElement;
  props?: CanvasImageSource;
};
export function draw(
  c: Ctx,
  art: Art,
  a: Activity,
  t: number,
  phase: string,
  code: number,
  walk?: View,
) {
  const { loft } = art;
  const { room, foot } = scenes[a],
    sleep = a === "sleeping",
    night = phase === "night";
  const bg = () => c.drawImage(art.room, 0, 0, 764, 508, 2, 2, 764, 508);
  const front = (path: string) => clip(c, path, bg);
  const actor = (i: number, p: View) => sprite(c, art.actor, i, p);
  const shadow = (x: number, y: number, w: number) => {
    c.fillStyle = "#3219334d";
    c.beginPath();
    c.ellipse(x, y, w, w * 0.24, 0, 0, Math.PI * 2);
    c.fill();
  };
  clip(c, walls[room], () => {
    bg();
    if (room === "train") {
      clip(c, windows.train, () => {
        const dx = (t * 21) % 412;
        for (let k = 0; k < 2; k++)
          c.drawImage(
            art.room,
            174,
            133,
            412,
            124,
            173 - dx + 412 * k,
            133,
            413,
            126,
          );
      });
    }
    clip(c, loft ? loftWindows[room] : windows[room], () => {
      if (!night) {
        c.fillStyle = phase === "day" ? "#a8e6ff66" : "#f4b49a55";
        c.fillRect(0, 0, 768, 512);
      } else if (sleep) glow(c, 260, 150, 116, "#90c9ff66");
      if (code >= 51) {
        const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
        c.fillStyle = "#f6fcfff0";
        for (let i = 0; i < 94; i++) {
          c.fillRect(
            158 + ((i * 83) % 432) + Math.sin(t + i) * 4,
            54 + ((i * 29 + t * (snow ? 15 : 116)) % 206),
            snow ? 2 : 1,
            snow ? 2 : 7,
          );
        }
      }
    });
    if (!loft && a === "missing")
      clip(c, "M328 62L357 52V139L344 131Z", () =>
        c.drawImage(art.room, 2 + Math.sin(t * 1.6) * 2, 2),
      );
    if (a === "working") {
      display(c, true, t, loft);
      glow(c, 465, 210, 59, "#8cddff44");
    }
    if (a === "playing") {
      display(c, false, t, loft);
      glow(
        c,
        602,
        320,
        75,
        "rgba(132,207,255," + (0.22 + 0.08 * Math.sin(t * 4)) + ")",
      );
    }
    if (a === "studying" && art.props)
      sprite(c, art.props, 1, [469, 198, 58], 3, 39);
    const door = loft
      ? "M692 259L732 240V360L692 382Z"
      : "M692 260L731 243V366L692 383Z";
    const opening =
      a === "away" ? ease((t - 0.68) * 2) - ease((t - 1.72) * 2) : 0;
    if (opening > 0) {
      c.fillStyle = "#3e3040";
      c.fill(new Path2D(door));
      glow(c, 716, 354, 42, "#ffdb9666");
      c.save();
      c.translate(731, 366);
      c.transform(1 - opening * 0.9, opening * 0.54, 0, 1, 0, 0);
      c.translate(-731, -366);
      front(door);
      c.restore();
    }
    let [x, y, size] = walk ?? foot;
    if (loft && !walk) {
      if (a === "working") {
        x = 411;
        y = 303;
      }
      if (a === "eating") {
        x = 130;
        y = 404;
      }
      if (a === "studying") {
        x = 438;
        y = 230;
      }
    }
    const frame = walk ? 8 + 12 * (Math.floor(t * 7) % 2) : frameAt(a, t);
    if (a === "away") {
      x = 524 + 201 * ease(t / 1.72);
      y = 395 - 23 * ease(t / 1.72);
    }
    if (a !== "away" || t < 1.74) {
      c.save();
      if (a === "away") {
        c.clip(new Path2D("M0 0H730V510H0Z"));
        c.globalAlpha = 1 - ease((t - 1.38) * 3);
      }
      if (a === "working" && frame === 13 && t % 5 > 4)
        x += 5 * Math.sin(((t % 5) - 4) * Math.PI);
      if (a === "exercising" && !walk)
        size *= frame === 11 ? 0.79 : frame === 22 ? 0.91 : 1;
      if (!sleep || walk) shadow(x, y - 4, size * 0.26);
      if (sleep && !walk) {
        c.translate(214, 255);
        c.rotate(0.24);
        c.translate(-214, -255);
      } else if (!walk) {
        const tilt =
          a === "playing"
            ? 0.045 * Math.max(0, Math.sin(t * 4))
            : a === "studying"
              ? 0.03 * Math.sin(t * 2)
              : 0.012 * Math.sin(t * 1.4);
        c.translate(x, y);
        c.rotate(tilt);
        c.translate(-x, -y);
      }
      actor(frame, [
        x,
        y,
        size + (!walk && a !== "exercising" ? 1.4 * Math.sin(t * 2) : 0),
      ]);
      c.restore();
    }
    if (!walk) {
      if (sleep && loft) {
        c.save();
        c.translate(0, Math.sin(t * 2) * 1.4);
        front("M162 303Q224 266 301 248L358 279V333L236 361L162 330Z");
        c.restore();
      } else if (sleep && art.props) {
        sprite(
          c,
          art.props,
          2,
          [273, 347, 157],
          3,
          137 + Math.sin(t * 2) * 2.3,
        );
        front("M193 333L239 339L352 294L354 333L239 364Z");
      }
      if (a === "eating" && art.props) {
        front(
          loft
            ? "M137 381Q138 362 177 362Q216 362 218 381V419H137Z"
            : "M139 381Q142 360 183 360Q229 360 231 381V413H139Z",
        );
        sprite(c, art.props, 0, loft ? [179, 397, 63] : [188, 397, 69], 3, 45);
        steam(c, 184, 363, t);
      }
      if (a === "working") {
        front(
          loft
            ? "M361 245Q361 235 395 250L410 299L433 285L430 306L402 320L363 306Z"
            : "M359 249L399 262L413 310L442 292L441 312L402 323L360 309Z",
        );
      }
      if (a === "studying") {
        front(
          loft
            ? "M402 186L430 194L437 233L406 226Z"
            : "M404 188L430 199L444 234L409 231Z",
        );
        glow(c, 466, 190, 66, "#ffd07d41");
      }
      if (a === "relaxing" || a === "playing") {
        front(
          loft
            ? "M555 252L590 236L595 245V288L555 304Z"
            : "M565 268L585 249L610 258V298L566 319Z",
        );
        if (a === "relaxing") steam(c, 537, 218, t);
      }
      if (!loft && a === "missing") front("M349 141L359 137V197L349 201Z");
    }
    if (a === "away")
      front(
        loft
          ? "M527 382L553 371V324L626 294V343L654 351V409L551 442L527 429Z"
          : "M549 357L587 343L595 317L664 285L680 399L541 451Z",
      );
    if (sleep) {
      glow(c, 99, 251, 46, "#28203de0");
      glow(c, 244, 214, 18, "#28203db0");
    }
    if (sleep || night || phase !== "day") {
      c.fillStyle = sleep
        ? night
          ? "#161c48a8"
          : "#2929466e"
        : night
          ? "#2d285138"
          : phase === "sunset"
            ? "#ff965327"
            : "#ecaa9022";
      c.fillRect(0, 0, 768, 512);
      if (!sleep && night)
        glow(
          c,
          room === "gym" ? 390 : 113,
          room === "gym" ? 85 : 247,
          134,
          "#ffb55b57",
        );
    }
  });
}
