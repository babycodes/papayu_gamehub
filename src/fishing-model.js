import { Camera } from "ogl/core/Camera.js";
import { Geometry } from "ogl/core/Geometry.js";
import { Mesh } from "ogl/core/Mesh.js";
import { Program } from "ogl/core/Program.js";
import { Renderer } from "ogl/core/Renderer.js";
import { Transform } from "ogl/core/Transform.js";
import { Sphere } from "ogl/extras/Sphere.js";
import { buildFishingMesh } from "./fishing-meshes.js";
import { matteColor } from "./matte-palette.js";

const minAtlasBudget = 16 * 1024 * 1024;
const maxAtlasBudget = 48 * 1024 * 1024;
// Reserve room for two fish palettes and a blink pose for each species.
const ordinaryShares = {
  fish: 0.055,
  clock: 0.045,
  star: 0.07,
  puffer: 0.11,
  shark: 0.15,
  whale: 0.25,
};
const movingPoses = [5, 3, 1];
const fullWags = [-1, -0.5, 0, 0.5, 1];

function atlasLayout(
  modelWidth,
  modelHeight,
  density,
  frameCounts,
  budget,
  maxWidth,
  maxHeight,
) {
  const cellWidth = Math.ceil(modelWidth * density);
  const cellHeight = Math.ceil(modelHeight * density);
  for (const frames of frameCounts) {
    const columns = Math.min(frames, Math.floor(maxWidth / cellWidth));
    if (columns < 1) continue;
    const rows = Math.ceil(frames / columns);
    const width = columns * cellWidth;
    const height = rows * cellHeight;
    if (height <= maxHeight && width * height * 4 <= budget)
      return { frames, columns, rows, cellWidth, cellHeight, width, height };
  }

  // Keep one pose at the largest size that fits on this device.
  const scale = Math.min(
    maxWidth / cellWidth,
    maxHeight / cellHeight,
    Math.sqrt(budget / (cellWidth * cellHeight * 4)),
  );
  const width = Math.max(1, Math.floor(cellWidth * scale));
  const height = Math.max(1, Math.floor(cellHeight * scale));
  return {
    frames: 1,
    columns: 1,
    rows: 1,
    cellWidth: width,
    cellHeight: height,
    width,
    height,
  };
}

function describePoses(fish, row) {
  const blinking = row === 1 || row === 3;
  const poses = [];
  let halfWidth = 0;
  let halfHeight = 0;
  for (const wag of blinking ? [0] : fullWags) {
    const yaw = -0.08 + wag * 0.25;
    const yawCos = Math.cos(yaw);
    const yawSin = Math.sin(yaw);
    const parts = [];
    const supported = buildFishingMesh(
      (hex, x, y, z, sx, sy, sz, angle = 0, shape) => {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const finRadius = shape === "fin" ? 1.2 : 1;
        // Project the bounding ellipsoid of each part into the orthographic view.
        const horizontal = Math.hypot(
          yawCos * cos * sx,
          yawCos * sin * sy,
          yawSin * sz,
        );
        const vertical = Math.hypot(sin * sx, cos * sy);
        halfWidth = Math.max(
          halfWidth,
          Math.abs(yawCos * x + yawSin * z) + horizontal * finRadius,
        );
        halfHeight = Math.max(halfHeight, Math.abs(y) + vertical * finRadius);
        parts.push({ hex, x, y, z, sx, sy, sz, cos, sin, shape });
      },
      fish,
      {
        wag,
        blink: blinking,
        monster: row === 2 || row === 3 || row === 5,
        feeding: row >= 4,
      },
    );
    if (supported === false) return null;
    poses.push({ parts, yawCos, yawSin });
  }
  // Allow space for anti-aliasing around the outline.
  return { poses, width: 2 * halfWidth + 0.08, height: 2 * halfHeight + 0.08 };
}

function sphereAttributes(gl, widthSegments, heightSegments) {
  const sphere = new Sphere(gl, { radius: 1, widthSegments, heightSegments });
  const attributes = Object.fromEntries(
    ["position", "normal", "index"].map((name) => {
      const { size, data } = sphere.attributes[name];
      return [name, { size, data }];
    }),
  );
  sphere.remove();
  return attributes;
}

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
    width: 1,
    height: 1,
    alpha: true,
    antialias: true,
    webgl: webgl2 ? 2 : 1,
  });
  if (!renderer.vertexAttribDivisor || !renderer.bindVertexArray) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  const viewportLimit = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const bufferLimit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  const maxWidth = Math.min(viewportLimit[0], bufferLimit);
  const maxHeight = Math.min(viewportLimit[1], bufferLimit);
  const camera = new Camera(gl, { near: 0.1, far: 10 });
  camera.position.z = 4;
  const detailedSphere = sphereAttributes(gl, 26, 18);
  const shapes = {
    sphere: sphereAttributes(gl, 14, 10),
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
  const program = new Program(gl, { vertex, fragment });
  gl.clearColor(0, 0, 0, 0);

  const atlases = new Map();
  const pending = new Map();
  const keys = new WeakMap();
  let budget = minAtlasBudget;
  let bytes = 0;
  let frame = 0;
  let canBake = true;
  canvas.addEventListener("webglcontextlost", () => {
    canBake = false;
  });

  function bake({ fish, row, density, rowBudget }) {
    const hex = /^#[0-9a-f]{6}$/i;
    if (!hex.test(fish.color) || !hex.test(fish.accent)) return null;
    const model = describePoses(fish, row);
    if (!model) return null;
    const layout = atlasLayout(
      model.width,
      model.height,
      density,
      model.poses.length === 1 ? [1] : movingPoses,
      rowBudget,
      maxWidth,
      maxHeight,
    );
    const { frames, columns, rows, cellWidth, width, height } = layout;
    const right = (columns * model.width) / 2;
    const top = (rows * model.height) / 2;
    camera.orthographic({ left: -right, right, bottom: -top, top });
    const atlas = document.createElement("canvas");
    atlas.width = width;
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

    for (let i = 0; i < frames; i++) {
      const index =
        frames === 1
          ? Math.floor(model.poses.length / 2)
          : (i * 4) / (frames - 1);
      const pose = model.poses[index];
      const centerX = ((i % columns) + 0.5) * model.width - right;
      const centerY = top - (Math.floor(i / columns) + 0.5) * model.height;

      for (const { hex, x, y, z, sx, sy, sz, cos, sin, shape } of pose.parts) {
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
        batch.rotation.push(cos, sin, pose.yawCos, pose.yawSin);
        batch.center.push(centerX, centerY);
        batch.color.push(...colors.get(hex));
      }
    }
    const scene = new Transform();
    const geometries = [];
    try {
      // A single instanced draw per shape renders the entire atlas.
      for (const [shape, parts] of Object.entries(groups)) {
        if (!parts.origin.length) continue;
        const shapeAttributes =
          shape === "sphere" && cellWidth >= 384
            ? detailedSphere
            : shapes[shape];
        const base = Object.fromEntries(
          Object.entries(shapeAttributes).map(([name, attr]) => [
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
      if (renderer.width !== width || renderer.height !== height)
        renderer.setSize(width, height);
      renderer.render({ scene, camera });
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
        throw new Error("Unable to render fishing sprites");
      bitmap.drawImage(canvas, 0, 0);
    } finally {
      for (const geometry of geometries) geometry.remove();
      if (width * height >= 1024 * 1024) renderer.setSize(1, 1);
    }
    return {
      atlas,
      ...layout,
      modelWidth: model.width,
      modelHeight: model.height,
    };
  }

  function setViewport(pixelWidth, pixelHeight) {
    const size = pixelWidth * pixelHeight;
    const nextBudget = Math.min(
      maxAtlasBudget,
      Math.max(minAtlasBudget, size * 24),
    );
    if (nextBudget === budget) return;
    pending.clear();
    if (nextBudget < budget) {
      for (const [key, entry] of atlases)
        if (entry.size > entry.share * nextBudget) removeAtlas(key);
      while (bytes > nextBudget) removeAtlas(atlases.keys().next().value);
    }
    budget = nextBudget;
  }

  function prepareFrame() {
    // Bake at most one newly visible appearance per active frame.
    for (const [key, request] of pending)
      if (request.frame !== frame) pending.delete(key);
    const next = pending.entries().next().value;
    frame++;
    if (!canBake || !next) return;
    const [key, request] = next;
    pending.delete(key);
    let sprite;
    try {
      sprite = bake(request);
    } catch {
      canBake = false;
      return;
    }
    const size = sprite ? sprite.width * sprite.height * 4 : 0;
    removeAtlas(key);
    // A zero-size entry remembers an unsupported appearance from an old save.
    while (bytes + size > budget || atlases.size >= 64)
      removeAtlas(atlases.keys().next().value);
    atlases.set(key, {
      ...sprite,
      size,
      density: request.density,
      rowBudget: request.rowBudget,
      share: request.rowBudget / budget,
    });
    bytes += size;
  }

  function removeAtlas(key) {
    const entry = atlases.get(key);
    if (!entry) return;
    if (entry.atlas) entry.atlas.width = 0;
    bytes -= entry.size;
    atlases.delete(key);
  }

  function appearanceKey(fish) {
    const style = keys.get(fish);
    // A mutation updates the existing fish object in place.
    const mutation = fish.mutations;
    if (style && style.mutation === mutation && style.color === fish.color)
      return style.key;

    const key = appearance(fish);
    keys.set(fish, { key, mutation, color: fish.color });
    return key;
  }

  function requestRow(key, fish, size, pixelRatio, row) {
    const density = Math.max(24, Math.ceil((size * pixelRatio * 1.02) / 8) * 8);
    const blinking = row === 1 || row === 3;
    const share = fish.boss
      ? (row >= 4 ? 0.18 : blinking ? 0.08 : 0.72) /
        Math.max(1, fish.waveCount || 1)
      : (ordinaryShares[fish.kind] ?? ordinaryShares.fish) *
        (blinking ? 0.24 : 1);
    const rowBudget = budget * share;
    const entry = atlases.get(key);
    if (
      !canBake ||
      (entry &&
        (!entry.atlas ||
          (entry.density >= density && entry.rowBudget >= rowBudget)))
    )
      return;
    const request = pending.get(key);
    if (
      request &&
      request.density >= density &&
      request.rowBudget === rowBudget
    )
      request.frame = frame;
    else pending.set(key, { fish, row, density, rowBudget, frame });
  }

  function requestAtlas(fish, size, pixelRatio, spooky) {
    const row = spooky ? 2 : 0;
    requestRow(`${appearanceKey(fish)}:${row}`, fish, size, pixelRatio, row);
  }

  function draw(ctx, fish, size, pose, spooky, pixelRatio = 1) {
    const model = appearanceKey(fish);
    const monster = !!fish.boss && spooky && pose.friendly < 0.5;
    const normal = Number(monster) * 2;
    const blink = pose.blink < 0.5 ? 1 : 0;
    const row = fish.bonus
      ? 0
      : fish.boss && pose.mouth > 0
        ? 4 + Number(monster)
        : normal + blink;
    const key = `${model}:${row}`;
    requestRow(key, fish, size, pixelRatio, row);

    // Keep the previous size while it is upgraded, or show open eyes while an
    // expression is still baking. Both paths use the same OGL model.
    const cachedKey = atlases.has(key) ? key : `${model}:${normal}`;
    const entry = atlases.get(cachedKey);
    if (!entry?.atlas) return false;
    atlases.delete(cachedKey);
    atlases.set(cachedKey, entry);

    // The same game clock advances every pose, including the second hand.
    const motion = fish.bonus
      ? Math.sin(pose.time * 4.8)
      : fish.kind === "fish" || fish.kind === "shark" || fish.kind === "whale"
        ? pose.tail / (fish.boss ? 0.3 : 0.16)
        : pose.limb / 0.16;
    const wag = Math.max(-1, Math.min(1, motion));
    const index = Math.round(((wag + 1) / 2) * (entry.frames - 1));
    const w = entry.modelWidth * size * pose.breathe;
    const h = entry.modelHeight * size * pose.breathe;
    const tilt = entry.frames === 1 && !blink ? wag * 0.045 : 0;
    ctx.save();
    ctx.rotate(pose.sway + tilt);
    ctx.drawImage(
      entry.atlas,
      (index % entry.columns) * entry.cellWidth,
      Math.floor(index / entry.columns) * entry.cellHeight,
      entry.cellWidth,
      entry.cellHeight,
      -w / 2,
      -h / 2,
      w,
      h,
    );
    ctx.restore();
    return true;
  }

  return { draw, prepareFrame, requestAtlas, setViewport };
}
