// Model coordinates are in units of the same size used by the fishing Canvas.
// Each part is an ellipsoid, a tapered fin, or a bevelled star.
export function buildFishingMesh(part, fish, { wag, blink, monster, feeding }) {
  const water = "#e9e6d5";
  const dark = "#293745";
  const gold = "#f4cb76";
  const color = fish.color;
  const accent = fish.accent;
  const eye = (x, y, z, size = 0.12) => {
    const height = size * (blink ? 0.24 : monster ? 0.68 : 1);
    part(monster ? gold : water, x, y, z, size, height, size * 0.42);
    part(
      dark,
      x + size * 0.18,
      y,
      z + size * 0.34,
      size * (monster ? 0.26 : 0.45),
      height * 0.74,
      size * 0.22,
    );
    if (monster && !blink)
      part(
        accent,
        x,
        y + height * 0.69,
        z + size * 0.32,
        size,
        size * 0.18,
        size * 0.18,
        -0.26,
      );
  };
  const smile = (x, y, z, size = 0.11) => {
    part(
      dark,
      x,
      y,
      z,
      size * (feeding ? 1.35 : 1),
      size * (feeding ? 0.78 : 0.18),
      size * 0.25,
      0.14,
    );
    if (feeding)
      part(
        "#d99595",
        x,
        y - size * 0.29,
        z + size * 0.22,
        size * 0.75,
        size * 0.24,
        size * 0.1,
      );
  };
  const fin = (x, y, z, sx, sy, sz, angle = 0) =>
    part(accent, x, y, z, sx, sy, sz, angle, "fin");
  const link = (a, b, width, shade = accent, z = 0.05) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    part(
      shade,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      z,
      Math.hypot(dx, dy) / 2 + width * 0.62,
      width,
      width,
      Math.atan2(dy, dx),
    );
  };
  const chain = (points, radius, shade, z) => {
    for (let i = 1; i < points.length; i++)
      link(
        points[i - 1],
        points[i],
        radius * (1 - ((i - 1) / points.length) * 0.55),
        shade,
        z,
      );
  };
  const tail = (x, width = 0.43) => {
    for (const side of [-1, 1])
      fin(
        x - width * 0.58,
        side * (0.16 + wag * 0.025),
        -0.08,
        width,
        0.16,
        0.09,
        side * -0.67 + wag * 0.21,
      );
  };
  const star = (x, y, z, radius, shade = gold, angle = 0) =>
    part(shade, x, y, z, radius, radius, radius * 0.3, angle, "star");

  if (fish.special || fish.kind === "star") {
    star(0, 0, 0, 1.04, color, Math.PI / 2 + wag * 0.18);
    star(0, 0, 0.14, 0.84, gold, Math.PI / 2 + wag * 0.18);
    eye(-0.19, 0.02, 0.34);
    eye(0.19, 0.02, 0.34);
    smile(0, -0.19, 0.33);
    return;
  }
  if (fish.bonus || fish.kind === "clock") {
    part(accent, 0, 0, 0, 0.76, 0.76, 0.2);
    part(color, 0, 0, 0.12, 0.7, 0.7, 0.15);
    part(water, 0, 0, 0.21, 0.58, 0.58, 0.12);
    part(gold, 0, 0.75, 0, 0.18, 0.12, 0.1);
    for (let hour = 0; hour < 12; hour++) {
      const angle = (hour * Math.PI) / 6;
      part(
        accent,
        Math.cos(angle) * 0.46,
        Math.sin(angle) * 0.46,
        0.3,
        0.055,
        0.026,
        0.022,
        angle,
      );
    }
    link([0, 0], [0, 0.34], 0.028, dark, 0.345);
    link([0, 0], [0.27, -0.08 + wag * 0.18], 0.032, dark, 0.35);
    part(gold, 0, 0, 0.37, 0.051, 0.051, 0.026);
    return;
  }

  switch (fish.kind) {
    case "fish":
    case "shark":
    case "whale": {
      const shark = fish.kind === "shark";
      const whale = fish.kind === "whale";
      tail(whale ? -0.92 : -0.78, whale ? 0.52 : 0.43);
      const height = shark ? 0.36 : whale ? 0.51 : 0.48;
      part(color, 0.04, 0, 0, whale ? 1.03 : 0.94, height, 0.31, 0, "belly");
      if (!whale)
        fin(
          -0.22,
          height * 0.83,
          -0.02,
          shark ? 0.27 : 0.33,
          shark ? 0.47 : 0.18,
          0.09,
          0.34,
        );
      fin(
        -0.15,
        -height * 0.56,
        0.25,
        whale ? 0.45 : 0.32,
        0.17,
        0.09,
        0.47 + wag * 0.22,
      );
      if (shark)
        for (let i = 0; i < 3; i++)
          part(
            accent,
            0.09 + i * 0.1,
            -0.057,
            0.307,
            0.018,
            0.11,
            0.018,
            -0.24,
          );
      if (whale)
        for (let i = 0; i < 10; i++)
          part(
            water,
            -0.54 + (i % 5) * 0.19,
            i < 5 ? 0.12 : 0.25,
            0.27,
            0.039,
            0.027,
            0.025,
          );
      eye(0.55, 0.09, 0.24);
      smile(0.73, -0.13, 0.2);
      break;
    }
    case "puffer":
      tail(-0.68, 0.29);
      for (let i = 0; i < 14; i++) {
        const angle = (i * Math.PI) / 7;
        fin(
          Math.cos(angle) * 0.63,
          Math.sin(angle) * 0.57,
          0,
          0.22,
          0.09,
          0.09,
          angle,
        );
      }
      part(color, 0, 0, 0, 0.72, 0.66, 0.42, 0, "belly");
      fin(-0.32, -0.24, 0.35, 0.25, 0.12, 0.08, 0.3 + wag * 0.32);
      for (let i = 0; i < 6; i++)
        part(
          accent,
          -0.35 + (i % 3) * 0.19,
          0.16 + Math.floor(i / 3) * 0.18,
          0.35,
          0.046,
          0.041,
          0.035,
        );
      eye(0.4, 0.11, 0.35, 0.15);
      smile(0.54, -0.19, 0.27);
      break;
    case "crocodile":
      chain(
        [
          [-1.55, 0.04 + wag * 0.15],
          [-1.05, -0.07],
          [-0.49, -0.13],
        ],
        0.18,
        color,
        -0.05,
      );
      part(color, -0.28, -0.14, 0, 0.83, 0.38, 0.35, 0, "belly");
      part(color, 0.38, 0.08, 0.05, 0.44, 0.32, 0.34);
      part(color, 0.87, -0.03, 0.12, 0.59, 0.19, 0.3);
      part(
        accent,
        0.84,
        feeding ? -0.31 : -0.19,
        0.09,
        0.55,
        0.12,
        0.27,
        feeding ? -0.12 : 0,
      );
      for (let i = 0; i < 5; i++) {
        fin(-0.93 + i * 0.22, 0.17, -0.02, 0.11, 0.14, 0.13, -0.3);
        if (monster)
          part(water, 0.54 + i * 0.17, -0.17, 0.34, 0.036, 0.075, 0.031);
      }
      for (const x of [-0.62, 0.02])
        fin(x, -0.46, 0.24, 0.25, 0.14, 0.11, 0.4 + wag * 0.3);
      eye(0.46, 0.19, 0.31);
      part(dark, 1.19, 0.047, 0.3, 0.038, 0.027, 0.023);
      break;
    case "octopus":
    case "jellyfish": {
      const jelly = fish.kind === "jellyfish";
      for (let i = 0; i < 8; i++) {
        const x = (i - 3.5) / 5;
        const curl = Math.sin(i * 1.8 + wag * 1.6) * 0.21;
        chain(
          [
            [x * 0.66, -0.12],
            [x * 1.22 + curl, -0.55],
            [x * (jelly ? 1.27 : 1.77) - curl, -0.84],
            [x * (jelly ? 1.3 : 1.89) + curl, jelly ? -1.07 : -0.78],
          ],
          jelly ? 0.069 : 0.13,
          i % 2 ? color : accent,
          0.04 + (i % 2) * 0.11,
        );
      }
      part(
        color,
        0,
        0.27,
        0,
        jelly ? 0.93 : 0.72,
        jelly ? 0.45 : 0.58,
        0.43,
        0,
        "belly",
      );
      if (jelly) part(accent, 0, -0.02, 0.05, 0.89, 0.16, 0.38);
      for (const x of [-0.24, 0.26]) eye(x, 0.23, 0.42, 0.14);
      smile(0.025, 0.01, 0.42, 0.16);
      break;
    }
    case "turtle":
      fin(-0.92, -0.19, 0, 0.37, 0.13, 0.14, 0.33);
      for (const x of [-0.51, 0.43])
        fin(
          x,
          -0.42,
          0.23,
          0.42,
          0.16,
          0.12,
          (x < 0 ? 0.55 : -0.84) + wag * 0.3,
        );
      part(color, 0.03, -0.14, 0, 0.93, 0.41, 0.36, 0, "belly");
      part(accent, -0.14, 0.12, 0.02, 0.89, 0.57, 0.38);
      for (let i = 0; i < 5; i++)
        part(
          color,
          -0.65 + (i % 3) * 0.32,
          i < 3 ? 0.24 : 0.47,
          0.32,
          0.18,
          0.12,
          0.07,
          -0.17,
        );
      part(color, 0.83, 0.07, 0.06, 0.49, 0.34, 0.31);
      eye(0.98, 0.15, 0.32);
      smile(1.16, -0.05, 0.26);
      break;
    case "ray":
      chain(
        [
          [-0.56, -0.1],
          [-1.15, -0.25],
          [-1.49, -0.19 + wag * 0.23],
        ],
        0.11,
        accent,
        -0.04,
      );
      fin(-0.24, 0.33, -0.16, 0.85, 0.33, 0.2, -0.49 + wag * 0.23);
      fin(-0.25, -0.39, 0.17, 0.88, 0.33, 0.18, 0.56 + wag * 0.24);
      part(color, 0.05, 0, 0.12, 1.06, 0.34, 0.3, 0, "belly");
      for (let i = 0; i < 6; i++)
        part(
          water,
          -0.48 + (i % 3) * 0.26,
          i < 3 ? 0.12 : -0.15,
          0.36,
          0.047,
          0.04,
          0.032,
        );
      eye(0.55, 0.16, 0.37);
      smile(0.78, -0.075, 0.33);
      break;
    case "crab":
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = side * (0.61 + i * 0.21);
          chain(
            [
              [side * 0.46, -0.12],
              [x, -0.23],
              [x + side * 0.13, -0.56 + wag * 0.07],
            ],
            0.077,
            accent,
            i * 0.06,
          );
        }
        const claw = side * 1.04;
        const lift = side * wag * 0.12;
        link([side * 0.47, -0.02], [claw, 0.29 + lift], 0.12, accent, 0.16);
        part(color, claw, 0.31 + lift, 0.22, 0.27, 0.29, 0.19);
        fin(
          claw - side * 0.13,
          0.58 + lift,
          0.23,
          0.14,
          0.26,
          0.11,
          -side * 0.48,
        );
        fin(
          claw + side * 0.16,
          0.51 + lift,
          0.23,
          0.14,
          0.22,
          0.11,
          side * 0.13,
        );
        link([side * 0.25, 0.25], [side * 0.29, 0.47], 0.073, color, 0.18);
        eye(side * 0.29, 0.49, 0.23, 0.14);
      }
      part(color, 0, 0.01, 0, 0.77, 0.43, 0.34, 0, "belly");
      smile(0, -0.08, 0.35, 0.16);
      break;
    case "serpent":
      chain(
        [
          [-1.49, -0.34],
          [-1.12, -0.5 + wag * 0.18],
          [-0.74, -0.34],
          [-0.45, 0.13],
          [-0.04, 0.14 + wag * 0.14],
          [0.28, -0.23],
          [0.58, -0.12],
          [0.78, 0.28],
        ],
        0.26,
        color,
        0.04,
      );
      for (let i = 0; i < 5; i++)
        fin(
          -0.69 + i * 0.13,
          0.13 + Math.sin(i * 0.9) * 0.15,
          0,
          0.09,
          0.16,
          0.1,
          0.28,
        );
      part(color, 0.9, 0.31, 0.1, 0.43, 0.32, 0.29);
      fin(0.68, 0.56, 0.09, 0.1, 0.26, 0.1, 0.44);
      eye(0.98, 0.37, 0.34);
      smile(1.15, 0.18, 0.27);
      break;
    case "angler":
      tail(-0.67, 0.36);
      part(color, 0.02, 0, 0, 0.89, 0.62, 0.42, 0, "belly");
      chain(
        [
          [0.09, 0.45],
          [0.24, 0.89],
          [0.65, 1.03],
          [0.91, 0.81 + wag * 0.11],
        ],
        0.065,
        accent,
        0.1,
      );
      part(gold, 0.91, 0.77 + wag * 0.11, 0.12, 0.16, 0.16, 0.15);
      part(water, 0.92, 0.8 + wag * 0.11, 0.23, 0.085, 0.083, 0.055);
      eye(0.44, 0.24, 0.37, 0.16);
      smile(0.59, -0.22, 0.33, 0.18);
      if (monster)
        for (let i = 0; i < 4; i++)
          part(
            water,
            0.37 + i * 0.13,
            -0.2 - (i % 2) * 0.09,
            0.38,
            0.031,
            0.066,
            0.027,
            -0.12,
          );
      break;
    case "seahorse":
      chain(
        [
          [-0.04, -0.23],
          [0.19, -0.58],
          [-0.04, -0.88],
          [-0.45, -0.81 + wag * 0.075],
          [-0.5, -0.56],
          [-0.25, -0.51],
        ],
        0.16,
        color,
        0,
      );
      part(color, -0.07, -0.02, 0, 0.39, 0.62, 0.28, 0.2, "belly");
      part(color, 0.14, 0.53, 0, 0.49, 0.35, 0.3, -0.22);
      part(color, 0.53, 0.43, 0.09, 0.32, 0.14, 0.16, -0.11);
      fin(-0.42, 0.06, 0.05, 0.31, 0.13, 0.09, 0.6 + wag * 0.33);
      fin(-0.2, 0.78, 0, 0.23, 0.16, 0.09, 0.45);
      eye(0.29, 0.59, 0.28);
      smile(0.73, 0.39, 0.19, 0.066);
      break;
    case "kaiju":
      chain(
        [
          [-1.51, -0.43 + wag * 0.2],
          [-0.96, -0.48],
          [-0.47, -0.25],
        ],
        0.23,
        color,
      );
      for (let i = 0; i < 5; i++)
        fin(-0.77 + i * 0.16, -0.01 + i * 0.18, -0.1, 0.16, 0.26, 0.12, 0.58);
      part(color, -0.13, -0.03, 0, 0.55, 0.68, 0.4, -0.34, "belly");
      part(color, 0.35, 0.61, 0.07, 0.53, 0.34, 0.32);
      part(color, 0.63, 0.49, 0.1, 0.42, 0.22, 0.24);
      for (const x of [-0.38, 0.19]) {
        part(accent, x, -0.59, 0.2, 0.18, 0.31, 0.17, 0.3 + wag * x);
        part(color, x + 0.11, -0.81, 0.21, 0.26, 0.13, 0.15);
      }
      link([0.21, 0.18], [0.64, 0.02 + wag * 0.13], 0.11, accent, 0.29);
      eye(0.48, 0.69, 0.34);
      smile(0.83, 0.42, 0.29);
      break;
    case "hydra":
      chain(
        [
          [-1.42, -0.66 + wag * 0.12],
          [-0.91, -0.61],
          [-0.4, -0.42],
        ],
        0.2,
        accent,
      );
      part(color, -0.32, -0.43, 0, 0.83, 0.41, 0.36, 0, "belly");
      for (let i = 0; i < 3; i++) {
        const x = -0.61 + i * 0.61;
        const y = (i === 1 ? 0.82 : 0.56) + wag * (i - 1) * 0.14;
        const z = i === 2 ? 0.17 : 0.07;
        chain(
          [
            [x * 0.5 - 0.23, -0.39],
            [x - 0.18, 0.13],
            [x, y],
          ],
          0.25,
          i === 0 ? accent : color,
          z,
        );
        part(color, x + 0.12, y, z, 0.34, 0.25, 0.22);
        fin(x - 0.05, y + 0.2, z, 0.09, 0.16, 0.08, 0.35);
        eye(x + 0.22, y + 0.045, z + 0.2, 0.095);
        smile(x + 0.35, y - 0.08, z + 0.16, 0.08);
      }
      break;
    default:
      return false;
  }
  if (!fish.boss) return;

  const traits = fish.mutations || [];
  if (
    fish.hybrid === "tentacles" ||
    traits.some((trait) => ["octopus", "jellyfish"].includes(trait))
  ) {
    for (let i = 0; i < 3; i++)
      chain(
        [
          [-0.65 + i * 0.3, -0.24],
          [-0.84 + i * 0.3, -0.59],
          [-0.94 + i * 0.36 + wag * 0.14, -0.83],
        ],
        0.085,
        accent,
        0.17,
      );
  }
  if (
    fish.hybrid === "fins" ||
    traits.some((trait) => ["whale", "shark", "ray"].includes(trait))
  )
    fin(-0.39, -0.29, 0.37, 0.4, 0.16, 0.1, 0.74 + wag * 0.2);
  if (
    fish.hybrid === "horns" ||
    traits.some((trait) => ["serpent", "crocodile", "kaiju"].includes(trait))
  )
    for (let i = 0; i < 3; i++)
      part(
        water,
        -0.58 + i * 0.22,
        0.43 + i * 0.035,
        0.16,
        0.093,
        0.25,
        0.09,
        0.41,
        "fin",
      );
  if (traits.includes("turtle"))
    part(accent, -0.32, 0.03, 0.32, 0.39, 0.28, 0.16);
  if (traits.includes("crab"))
    fin(-0.63, -0.38, 0.29, 0.3, 0.14, 0.1, -0.53 + wag * 0.2);
  if (traits.includes("seahorse"))
    chain(
      [
        [-0.44, -0.24],
        [-0.78, -0.53],
        [-0.65, -0.79],
        [-0.39, -0.64],
      ],
      0.12,
      color,
      0.26,
    );
  if (traits.includes("hydra")) {
    link([-0.23, 0.07], [-0.61, 0.54], 0.13, color, 0.27);
    part(color, -0.57, 0.55, 0.27, 0.22, 0.18, 0.16);
    eye(-0.5, 0.57, 0.41, 0.072);
  }
  const crests = fish.crest || (fish.kind === "shark" ? 3 : 0);
  if (fish.hybrid === "stars" || crests) {
    for (let i = 0; i < (fish.hybrid === "stars" ? 3 : crests); i++) {
      const x = -0.49 + i * 0.24;
      if (fish.hybrid === "stars")
        star(x, 0.14 + i * 0.11, 0.43, 0.115, gold, 0.5);
      else
        part(
          fish.pattern % 2 ? water : gold,
          x,
          0.3 + i * 0.07,
          0.34,
          0.069,
          0.13,
          0.075,
          0.22,
          "fin",
        );
    }
  }
}
