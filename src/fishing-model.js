import { Camera } from "ogl/core/Camera.js";
import { Geometry } from "ogl/core/Geometry.js";
import { Mesh } from "ogl/core/Mesh.js";
import { Program } from "ogl/core/Program.js";
import { Renderer } from "ogl/core/Renderer.js";
import { Transform } from "ogl/core/Transform.js";
import { Sphere } from "ogl/extras/Sphere.js";
import { buildFishingMesh } from "./fishing-meshes.js";
import { matteColor } from "./matte-palette.js";

const columns = 5;
const cellWidth = 152;
const cellHeight = 108;
const spriteWidth = 3.85;
const spriteHeight = (spriteWidth * cellHeight) / cellWidth;
const atlasBudget = 16 * 1024 * 1024;
const atlasWidth = columns * cellWidth;
const atlasHeight = 6 * cellHeight;

const vertex = `
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec4 partOrigin;
  attribute vec3 partSize;
  attribute vec4 rotation;
  attribute vec2 spriteCenter;
  attribute vec3 color;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  varying vec3 vNormal;
  varying vec3 vColor;
  varying float vBelly;

  vec3 turn(vec3 v, vec3 translation) {
    vec3 rolled = vec3(
      rotation.x * v.x - rotation.y * v.y,
      rotation.y * v.x + rotation.x * v.y,
      v.z
    ) + translation;
    return vec3(
      rotation.z * rolled.x + rotation.w * rolled.z,
      rolled.y,
      -rotation.w * rolled.x + rotation.z * rolled.z
    );
  }

  void main() {
    vec3 point = turn(position * partSize, partOrigin.xyz);
    point.xy += spriteCenter;
    vNormal = turn(normal / partSize, vec3(0.0));
    vColor = color;
    vBelly = partOrigin.w * (1.0 - smoothstep(-0.8, 0.0, position.y));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
  }
`;

const fragment = `
  precision mediump float;
  varying vec3 vNormal;
  varying vec3 vColor;
  varying float vBelly;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 light = normalize(vec3(-0.45, 0.72, 0.56));
    float diffuse = max(dot(n, light), 0.0);
    float shine = pow(max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 18.0);
    vec3 base = mix(vColor, vec3(0.91, 0.88, 0.77), vBelly);
    gl_FragColor = vec4(base * (0.65 + 0.37 * diffuse) + shine * 0.12, 1.0);
  }
`;

function solid(outline) {
  const positions = [];
  const normals = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < outline.length; i++) {
      const [ax, ay] = outline[i];
      const [bx, by] = outline[(i + 1) % outline.length];
      positions.push(0, 0, side);
      normals.push(0, 0, side);
      const rim =
        side === 1
          ? [
              [ax, ay],
              [bx, by],
            ]
          : [
              [bx, by],
              [ax, ay],
            ];
      for (const [x, y] of rim) {
        positions.push(x, y, 0);
        normals.push(x * 0.48, y * 0.48, side);
      }
    }
  }
  return {
    position: { size: 3, data: new Float32Array(positions) },
    normal: { size: 3, data: new Float32Array(normals) },
  };
}

function instanceAttributes(parts) {
  const attribute = (size, values) => ({
    size,
    instanced: 1,
    data: new Float32Array(values),
  });
  return {
    partOrigin: attribute(4, parts.origin),
    partSize: attribute(3, parts.size),
    rotation: attribute(4, parts.rotation),
    spriteCenter: attribute(2, parts.center),
    color: attribute(3, parts.color),
  };
}

function appearance(fish) {
  return JSON.stringify([
    fish.kind,
    fish.boss,
    fish.bonus,
    fish.special,
    fish.color,
    fish.accent,
    fish.hybrid,
    fish.crest,
    fish.pattern,
    fish.mutations,
  ]);
}

export function createFishModel() {
  const canvas = document.createElement("canvas");
  const attributes = {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  };
  const webgl2 = canvas.getContext("webgl2", attributes);
  const gl = webgl2 || canvas.getContext("webgl", attributes);
  if (!gl) return null;

  const renderer = new Renderer({
    canvas,
    width: atlasWidth,
    height: atlasHeight,
    alpha: true,
    antialias: true,
    webgl: webgl2 ? 2 : 1,
  });
  if (!renderer.vertexAttribDivisor || !renderer.bindVertexArray) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  const right = (columns * spriteWidth) / 2;
  const top = ((atlasHeight / cellHeight) * spriteHeight) / 2;
  const camera = new Camera(gl, {
    left: -right,
    right,
    bottom: -top,
    top,
    near: 0.1,
    far: 10,
  });
  camera.position.z = 4;
  const sphere = new Sphere(gl, {
    radius: 1,
    widthSegments: 14,
    heightSegments: 10,
  });
  const shapes = {
    sphere: Object.fromEntries(
      ["position", "normal", "index"].map((name) => {
        const { size, data } = sphere.attributes[name];
        return [name, { size, data }];
      }),
    ),
    fin: solid([
      [1, 0],
      [0.12, 0.67],
      [-0.71, 0.92],
      [-1, 0],
      [-0.71, -0.83],
      [0.12, -0.55],
    ]),
    star: solid(
      Array.from({ length: 10 }, (_, index) => {
        const angle = (index * Math.PI) / 5;
        const radius = index % 2 === 0 ? 1 : 0.48;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      }),
    ),
  };
  sphere.remove();
  const program = new Program(gl, { vertex, fragment });
  gl.clearColor(0, 0, 0, 0);

  const atlases = new Map();
  const pending = new Map();
  const keys = new WeakMap();
  let bytes = 0;
  let canBake = true;
  canvas.addEventListener("webglcontextlost", () => {
    canBake = false;
  });

  function bake(fish) {
    const hex = /^#[0-9a-f]{6}$/i;
    if (!hex.test(fish.color) || !hex.test(fish.accent)) return null;
    const height = (fish.boss ? 6 : fish.bonus ? 1 : 2) * cellHeight;
    const atlas = document.createElement("canvas");
    atlas.width = atlasWidth;
    atlas.height = height;
    const bitmap = atlas.getContext("2d");
    if (!bitmap) return null;
    const colors = new Map();
    const groups = Object.fromEntries(
      Object.keys(shapes).map((shape) => [
        shape,
        { origin: [], size: [], rotation: [], center: [], color: [] },
      ]),
    );

    for (let row = 0; row < height / cellHeight; row++) {
      for (let column = 0; column < columns; column++) {
        const wag = (column / (columns - 1)) * 2 - 1;
        const centerX = (column + 0.5) * spriteWidth - right;
        const centerY = top - (row + 0.5) * spriteHeight;
        const yaw = -0.08 + wag * 0.25;
        const yawCos = Math.cos(yaw);
        const yawSin = Math.sin(yaw);

        const part = (hex, x, y, z, sx, sy, sz, angle = 0, shape) => {
          if (!colors.has(hex)) {
            const matte = matteColor(hex);
            colors.set(
              hex,
              [1, 3, 5].map(
                (offset) => parseInt(matte.slice(offset, offset + 2), 16) / 255,
              ),
            );
          }
          const batch = groups[shape] || groups.sphere;
          batch.origin.push(x, y, z, shape === "belly" ? 0.48 : 0);
          batch.size.push(sx, sy, sz);
          batch.rotation.push(Math.cos(angle), Math.sin(angle), yawCos, yawSin);
          batch.center.push(centerX, centerY);
          batch.color.push(...colors.get(hex));
        };

        if (
          buildFishingMesh(part, fish, {
            wag,
            blink: row === 1 || row === 3,
            monster: row === 2 || row === 3 || row === 5,
            feeding: row >= 4,
          }) === false
        )
          return null;
      }
    }

    const scene = new Transform();
    const geometries = [];
    try {
      // A single instanced draw per shape renders the entire atlas.
      for (const [shape, parts] of Object.entries(groups)) {
        if (!parts.origin.length) continue;
        const base = Object.fromEntries(
          Object.entries(shapes[shape]).map(([name, attr]) => [
            name,
            { ...attr },
          ]),
        );
        const geometry = new Geometry(gl, {
          ...base,
          ...instanceAttributes(parts),
        });
        geometries.push(geometry);
        const mesh = new Mesh(gl, { geometry, program, frustumCulled: false });
        mesh.setParent(scene);
      }
      renderer.render({ scene, camera });
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
        throw new Error("Unable to render fishing sprites");
      bitmap.drawImage(
        canvas,
        0,
        0,
        atlasWidth,
        height,
        0,
        0,
        atlasWidth,
        height,
      );
    } finally {
      for (const geometry of geometries) geometry.remove();
    }
    return atlas;
  }

  function prepareFrame() {
    // Bake at most one newly visible appearance per active frame.
    const next = pending.entries().next().value;
    pending.clear();
    if (!canBake || !next) return;
    const [key, fish] = next;
    let atlas;
    try {
      atlas = bake(fish);
    } catch {
      canBake = false;
      return;
    }
    const size = atlas ? atlas.width * atlas.height * 4 : 0;
    while (bytes + size > atlasBudget) {
      const [oldest, entry] = atlases.entries().next().value;
      bytes -= entry.size;
      atlases.delete(oldest);
    }
    // A zero-size entry remembers that an old save used an unsupported model.
    if (atlases.size >= 32) {
      const [oldest, entry] = atlases.entries().next().value;
      bytes -= entry.size;
      atlases.delete(oldest);
    }
    atlases.set(key, { atlas, size });
    bytes += size;
  }

  function requestAtlas(fish) {
    const style = keys.get(fish);
    // A mutation updates the existing fish object in place.
    const mutation = fish.mutations;
    const key =
      style && style.mutation === mutation && style.color === fish.color
        ? style.key
        : appearance(fish);
    if (key !== style?.key)
      keys.set(fish, { key, mutation, color: fish.color });
    if (canBake && !atlases.has(key)) pending.set(key, fish);
    return key;
  }

  function draw(ctx, fish, size, pose, spooky) {
    const key = requestAtlas(fish);
    const entry = atlases.get(key);
    if (!entry) return false;
    atlases.delete(key);
    atlases.set(key, entry);
    if (!entry.atlas) return false;

    const monster = !!fish.boss && spooky && pose.friendly < 0.5;
    const blink = pose.blink < 0.5 ? 1 : 0;
    const row = fish.bonus
      ? 0
      : fish.boss && pose.mouth > 0
        ? 4 + Number(monster)
        : Number(monster) * 2 + blink;
    // The same game clock advances every pose, including the second hand.
    const motion = fish.bonus
      ? Math.sin(pose.time * 4.8)
      : fish.kind === "fish" || fish.kind === "shark" || fish.kind === "whale"
        ? pose.tail / (fish.boss ? 0.3 : 0.16)
        : pose.limb / 0.16;
    const wag = Math.max(-1, Math.min(1, motion));
    const column = Math.round(((wag + 1) / 2) * (columns - 1));
    const w = spriteWidth * size * pose.breathe;
    const h = spriteHeight * size * pose.breathe;
    ctx.save();
    ctx.rotate(pose.sway);
    ctx.drawImage(
      entry.atlas,
      column * cellWidth,
      row * cellHeight,
      cellWidth,
      cellHeight,
      -w / 2,
      -h / 2,
      w,
      h,
    );
    ctx.restore();
    return true;
  }

  return { draw, prepareFrame, requestAtlas };
}
