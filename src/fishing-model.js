import { Camera } from "ogl/core/Camera.js";
import { Mesh } from "ogl/core/Mesh.js";
import { Program } from "ogl/core/Program.js";
import { Renderer } from "ogl/core/Renderer.js";
import { Transform } from "ogl/core/Transform.js";
import { Sphere } from "ogl/extras/Sphere.js";
import { LAYERS } from "./engine.js";
import { matteColor } from "./matte-palette.js";

const columns = 9;
const cellWidth = 144;
const cellHeight = 88;
const spriteWidth = 3.2;
const spriteHeight = (spriteWidth * cellHeight) / cellWidth;
const palettes = LAYERS.filter(({ kind }) => kind === "fish");
const paletteRows = new Map(
  palettes.map(({ color, accent }, index) => [color + accent, index * 2]),
);

const vertex = `
  attribute vec3 position;
  attribute vec3 normal;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform mat3 normalMatrix;
  varying vec3 vNormal;
  varying float vHeight;
  void main() {
    vNormal = normalMatrix * normal;
    vHeight = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = `
  precision mediump float;
  uniform vec3 uColor;
  uniform float uBelly;
  varying vec3 vNormal;
  varying float vHeight;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 light = normalize(vec3(-0.45, 0.72, 0.56));
    float diffuse = max(dot(n, light), 0.0);
    float shine = pow(max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 18.0);
    float belly = uBelly * (1.0 - smoothstep(-0.8, 0.0, vHeight));
    vec3 base = mix(uColor, vec3(0.91, 0.88, 0.77), belly);
    gl_FragColor = vec4(base * (0.65 + 0.37 * diffuse) + shine * 0.12, 1.0);
  }
`;

function material(gl, hex, belly = 0) {
  const color = [1, 3, 5].map(
    (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  return new Program(gl, {
    vertex,
    fragment,
    uniforms: { uColor: { value: color }, uBelly: { value: belly } },
  });
}

function addFish(gl, sphere, materials, parent, wag, blink) {
  const rig = new Transform();
  rig.setParent(parent);
  rig.rotation.y = -0.13 + wag * 0.32;

  const part = (program, position, scale, angle = 0, root = rig) => {
    const mesh = new Mesh(gl, {
      geometry: sphere,
      program,
      frustumCulled: false,
    });
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.z = angle;
    mesh.setParent(root);
  };

  const { body, fin, eye, pupil } = materials;
  const tail = new Transform();
  tail.position.x = -0.69;
  tail.rotation.y = wag * 0.62;
  tail.setParent(rig);
  part(fin, [-0.28, 0.16, 0], [0.43, 0.13, 0.09], -0.58, tail);
  part(fin, [-0.28, -0.16, 0], [0.43, 0.13, 0.09], 0.58, tail);
  part(fin, [-0.25, 0.39, 0], [0.35, 0.16, 0.07], -0.33);
  part(body, [0.04, 0, 0], [0.94, 0.48, 0.31]);
  part(fin, [-0.16, -0.22, 0.25], [0.31, 0.12, 0.08], 0.39 + wag * 0.25);
  const eyeHeight = blink ? 0.026 : 0.12;
  part(eye, [0.53, 0.10, 0.245], [0.13, eyeHeight, 0.05]);
  part(pupil, [0.565, 0.10, 0.285], [0.059, eyeHeight * 0.63, 0.028]);
  part(pupil, [0.75, -0.12, 0.185], [0.087, 0.022, 0.024], 0.14);
}

export function createFishModel() {
  const canvas = document.createElement("canvas");
  const atlas = document.createElement("canvas");
  const rows = palettes.length * 2;
  atlas.width = columns * cellWidth;
  atlas.height = rows * cellHeight;
  const bitmap = atlas.getContext("2d");

  // Use Canvas artwork on browsers without an accelerated WebGL context.
  const attributes = {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  };
  const webgl2 = canvas.getContext("webgl2", attributes);
  const gl = webgl2 || canvas.getContext("webgl", attributes);
  if (!gl || !bitmap) return null;

  try {
    const renderer = new Renderer({
      canvas,
      width: atlas.width,
      height: atlas.height,
      alpha: true,
      antialias: true,
      webgl: webgl2 ? 2 : 1,
    });
    const right = (columns * spriteWidth) / 2;
    const top = (rows * spriteHeight) / 2;
    const camera = new Camera(gl, {
      left: -right,
      right,
      bottom: -top,
      top,
      near: 0.1,
      far: 10,
    });
    camera.position.z = 4;
    const scene = new Transform();
    const sphere = new Sphere(gl, { radius: 1, widthSegments: 16, heightSegments: 12 });
    const eye = material(gl, "#f9f4dd");
    const pupil = material(gl, "#293b48");

    for (const [index, palette] of palettes.entries()) {
      const materials = {
        body: material(gl, matteColor(palette.color), 0.48),
        fin: material(gl, matteColor(palette.accent)),
        eye,
        pupil,
      };
      for (let row = index * 2; row < index * 2 + 2; row++) {
        for (let column = 0; column < columns; column++) {
          const cell = new Transform();
          cell.position.set(
            (column + 0.5) * spriteWidth - right,
            top - (row + 0.5) * spriteHeight,
            0,
          );
          cell.setParent(scene);
          const wag = (column / (columns - 1)) * 2 - 1;
          addFish(gl, sphere, materials, cell, wag, row % 2 === 1);
        }
      }
    }
    gl.clearColor(0, 0, 0, 0);
    renderer.render({ scene, camera });
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return null;
    bitmap.drawImage(canvas, 0, 0);
  } finally {
    // Only the 2D atlas is needed during play.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  return (ctx, fish, size, pose) => {
    if (fish.boss || fish.bonus || fish.special || fish.kind !== "fish")
      return false;
    const row = paletteRows.get(fish.color + fish.accent);
    if (row === undefined) return false;
    const wag = Math.max(-1, Math.min(1, pose.tail / 0.16));
    const column = Math.round(((wag + 1) / 2) * (columns - 1));
    const frameRow = row + (pose.blink < 0.5 ? 1 : 0);
    const w = spriteWidth * size * pose.breathe;
    const h = spriteHeight * size * pose.breathe;
    ctx.save();
    ctx.rotate(pose.sway);
    ctx.drawImage(
      atlas,
      column * cellWidth,
      frameRow * cellHeight,
      cellWidth,
      cellHeight,
      -w / 2,
      -h / 2,
      w,
      h,
    );
    ctx.restore();
    return true;
  };
}
