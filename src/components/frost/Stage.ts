import * as THREE from "three";
import { BOTTOM, CUP_SCALE, H, PIVOT, R_BOT, R_TOP, rAt, STRAW, strawAt, TOP, moundY } from "./cup";
import { bgFrag, bgVert, matteFrag } from "./shaders";
import { condensationMaps, iceGeometry, iceMaps, studioScene } from "./studio";

/**
 * Where the cup sits for one section. x, y are fractions of the half view
 * (so they hold on any screen size), rotations in radians, s = scale.
 * focus: where the halftone field gathers (0..1 of the screen) and its radius.
 */
type Pose = { x: number; y: number; rx: number; ry: number; rz: number; s: number; focus: [number, number]; focusR: number };

const WIDE: Pose[] = [
  { x: 0.5, y: -0.3, rx: 0.12, ry: -0.25, rz: -0.05, s: 1.45, focus: [0.74, 0.45], focusR: 0.6 },
  { x: 0.44, y: -0.2, rx: 0.16, ry: 0.7, rz: 0.08, s: 1.24, focus: [0.72, 0.5], focusR: 0.55 },
  { x: -0.44, y: -0.2, rx: 0.14, ry: 2.5, rz: -0.1, s: 1.22, focus: [0.28, 0.45], focusR: 0.55 },
  { x: 0, y: -0.34, rx: 0.1, ry: 6.03, rz: 0, s: 1.24, focus: [0.5, 0.45], focusR: 0.7 },
];

// tall screens: text sits on top, the cup below it
const TALL: Pose[] = [
  { x: 0.04, y: -0.5, rx: 0.12, ry: -0.25, rz: -0.05, s: 0.95, focus: [0.55, 0.3], focusR: 0.45 },
  { x: 0.04, y: -0.56, rx: 0.16, ry: 0.7, rz: 0.06, s: 0.78, focus: [0.55, 0.3], focusR: 0.42 },
  { x: -0.04, y: -0.56, rx: 0.14, ry: 2.5, rz: -0.08, s: 0.78, focus: [0.45, 0.3], focusR: 0.42 },
  { x: 0, y: -0.46, rx: 0.1, ry: 6.03, rz: 0, s: 0.88, focus: [0.5, 0.4], focusR: 0.5 },
];

export const SECTION_COUNT = WIDE.length;

const CAM_Z = 10;
const FOV = 34;
const HALF_H = CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const ICE = 56; // a pool: the heap uses as many as the screen needs
const SHARDS = 44;
const CRUMBS = 520;
const G = 22; // gravity, scene units per second squared
const HOP = 3.6; // upward speed as the cup leaves the loader

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoother = (f: number) => f * f * f * (f * (f * 6 - 15) + 10);
/** frame-rate independent ease toward a target */
const damp = (a: number, b: number, lambda: number, dt: number) => a + (b - a) * (1 - Math.exp(-lambda * dt));
/** raw screen colour for the background shader */
const rawVec = (hex: string) => {
  const c = new THREE.Color();
  c.setStyle(hex, THREE.SRGBColorSpace);
  c.convertLinearToSRGB();
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** a little seeded random, so the cup looks the same every visit */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export type StageOptions = {
  reducedMotion: boolean;
  name: string;
  fonts: { display: string; mono: string };
  colors: { white: string; frost: string; pink: string; cyan: string; deep: string };
  onImpact?: () => void;
};

type Ice = {
  shape: number; // which melt shape (one instanced mesh per shape)
  shown: boolean;
  row: number;
  base: THREE.Vector3; // scale on a wide screen
  scale: THREE.Vector3; // scale on this screen
  core: THREE.Vector3; // the cloudy core's shape
  home: THREE.Vector3;
  homeRot: THREE.Euler;
  off: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  spinVel: THREE.Vector3;
};

type Shard = { pos: THREE.Vector3; vel: THREE.Vector3; life: number; size: number };

/** The drink seen through the cup: frosty cream, pink syrup down the walls and pooled at the bottom. */
function drawDrink(c: StageOptions["colors"]) {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 1024;
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const Hh = cv.height;
  const rand = seeded(11);
  // canvas y runs top -> bottom; texture v runs bottom -> top (flipY)
  const grad = g.createLinearGradient(0, 0, 0, Hh);
  grad.addColorStop(0, c.white);
  grad.addColorStop(0.18, c.frost);
  grad.addColorStop(0.62, c.frost);
  grad.addColorStop(0.8, c.pink);
  grad.addColorStop(1, c.pink);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, Hh);

  // blended ice: soft cyan clouds and bright crystals
  for (let i = 0; i < 260; i++) {
    const x = rand() * W;
    const y = rand() * Hh * 0.78;
    const r = 10 + rand() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(0,163,217,0.14)");
    gr.addColorStop(1, "rgba(0,163,217,0)");
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = c.white;
  for (let i = 0; i < 2600; i++) {
    g.globalAlpha = 0.4 + rand() * 0.6;
    g.fillRect(rand() * W, rand() * Hh * 0.85, 1 + rand() * 2.5, 1 + rand() * 2.5);
  }
  g.globalAlpha = 1;

  // syrup running down the inside of the cup
  g.strokeStyle = c.pink;
  g.lineCap = "round";
  for (let i = 0; i < 22; i++) {
    const x = rand() * W;
    const y0 = Hh * (0.08 + rand() * 0.12);
    const len = Hh * (0.25 + rand() * 0.45);
    g.lineWidth = 6 + rand() * 16;
    g.globalAlpha = 0.55 + rand() * 0.35;
    g.beginPath();
    g.moveTo(x, y0);
    for (let k = 0; k <= len; k += 12) g.lineTo(x + Math.sin(k * 0.02 + i) * 8, y0 + k);
    g.stroke();
    g.beginPath();
    g.arc(x + Math.sin(len * 0.02 + i) * 8, y0 + len, g.lineWidth * 0.8, 0, Math.PI * 2);
    g.fillStyle = c.pink;
    g.fill();
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Chiffon crumbs: pale gold sponge with darker baked bits and a few pink sprinkles. */
function drawCrumbs(pink: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d")!;
  const rand = seeded(5);
  g.fillStyle = "#f7dfae";
  g.fillRect(0, 0, 512, 512);
  const tones = ["#f2cf8e", "#fcebc6", "#e7b56d", "#fff4dc", "#d4964f"];
  for (let i = 0; i < 4200; i++) {
    g.fillStyle = tones[(rand() * tones.length) | 0];
    const s = 2 + rand() * 7;
    g.beginPath();
    g.ellipse(rand() * 512, rand() * 512, s, s * (0.6 + rand() * 0.5), rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = pink;
  for (let i = 0; i < 90; i++) {
    g.save();
    g.translate(rand() * 512, rand() * 512);
    g.rotate(rand() * Math.PI);
    g.fillRect(-5, -1.5, 10, 3);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/** A paper straw: white with a pink spiral. */
function drawStraw(pink: string) {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = pink;
  for (let y = -256; y < 512; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y + 128);
    g.lineTo(128, y + 152);
    g.lineTo(0, y + 24);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.anisotropy = 8;
  return tex;
}

/** The shop sticker on the front of the cup. Everything else stays clear. */
function drawSticker(opts: StageOptions, bandH: number) {
  const cv = document.createElement("canvas");
  cv.width = 2048;
  cv.height = Math.round((2048 * bandH) / (Math.PI * 2 * rAt(1.1)));
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const Hh = cv.height;
  const w = 560;
  const h = Hh * 0.7;
  const x = W / 2 - w / 2;
  const y = Hh / 2 - h / 2;
  g.fillStyle = opts.colors.deep;
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.fill();
  // halftone dots fading across the sticker
  g.save();
  g.clip();
  g.fillStyle = opts.colors.cyan;
  for (let yy = y; yy < y + h; yy += 18) {
    for (let xx = x + ((yy / 18) % 2) * 9; xx < x + w; xx += 18) {
      const f = clamp01((xx - x) / w - 0.35);
      if (f <= 0) continue;
      g.beginPath();
      g.arc(xx, yy, 7 * Math.sqrt(f), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
  g.fillStyle = opts.colors.white;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const display = opts.fonts.display || "sans-serif";
  g.font = `800 100px ${display}`;
  const size = (100 * w * 0.74) / g.measureText(opts.name).width;
  g.font = `800 ${size}px ${display}`;
  g.fillText(opts.name, W / 2, Hh / 2 - size * 0.12);
  g.font = `500 ${Math.round(size * 0.24)}px ${opts.fonts.mono || "monospace"}`;
  g.fillText("cream frost", W / 2, Hh / 2 + size * 0.42);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  private bg: THREE.ShaderMaterial;
  // everything is drawn here first, then finished on screen with a matte grade.
  // 8-bit sRGB keeps the darks smooth at a quarter of the cost of float; edges are smoothed in the matte pass
  private target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
  private matte: THREE.ShaderMaterial;
  private matteScene = new THREE.Scene();
  private matteCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private holder = new THREE.Group(); // posed by scroll
  private cup = new THREE.Group(); // the model
  private textures: THREE.Texture[] = [];
  private ice: Ice[] = [];
  private iceGroup = new THREE.Group();
  // every cube of one shape is drawn in one call: dozens of separate cubes made the hero slow
  private iceNear: THREE.InstancedMesh[] = [];
  private iceCores?: THREE.InstancedMesh;
  private shards: Shard[] = [];
  private shardMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  private halfW = HALF_H;
  private poses = WIDE;

  private scroll = 0;
  private smooth = 0;
  private prevSmooth = 0;
  private lean = 0;
  private pointer = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private time = 0;
  private last = 0;
  private raf = 0;
  private running = true;
  private ready = false; // shaders compiled; no drawing before that
  private warming = false; // warm-up frame: draw the cup where it will land
  private ro: ResizeObserver;
  private cssH = 1;

  // intro: the cup waits exactly under the loader drawing, hops out of it and falls into the ice
  private phase: "wait" | "fly" | "landed" = "wait";
  private handoff = { px: 27.5, tilt: 0 }; // css px per cup unit in the drawing, its tilt (radians, clockwise)
  private flyStart = 0;
  private flyS0 = 0.2;
  private impactAt = -1;
  private impactSpeed = 0;
  private settle = 0; // 0 until landed, then 1: pointer and float fade in
  private cur = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, s: 1, fx: 0.64, fy: 0.36, fr: 0.6, glow: 0 };
  // damped springs on top of the pose: how the cup rocks after it hits the ice
  private spring = { y: 0, vy: 0, rx: 0, vrx: 0, rz: 0, vrz: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: StageOptions,
  ) {
    // no antialias on the canvas: the matte pass smooths edges and does the tone mapping
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the refraction pass (ice, the clear cup) is the heaviest: render what it sees at half size
    this.renderer.transmissionResolutionScale = 0.4;


    this.camera.position.set(0, 0, CAM_Z);

    const c = opts.colors;
    this.bg = new THREE.ShaderMaterial({
      vertexShader: bgVert,
      fragmentShader: bgFrag,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uCell: { value: 8 },
        uTime: { value: 0 },
        uFocus: { value: new THREE.Vector2(0.64, 0.36) },
        uFocusR: { value: 0.6 },
        uGlow: { value: 0 },
        uBg: { value: rawVec(c.white) },
        uLight: { value: rawVec(c.frost) },
        uCyan: { value: rawVec(c.cyan) },
        uDeep: { value: rawVec(c.deep) },
        uPink: { value: rawVec(c.pink) },
      },
    });
    this.matte = new THREE.ShaderMaterial({
      vertexShader: bgVert,
      fragmentShader: matteFrag,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tScene: { value: this.target.texture },
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uPaper: { value: rawVec(c.frost) },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.matte);
    quad.frustumCulled = false;
    this.matteScene.add(quad);

    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bg);
    bg.frustumCulled = false;
    bg.renderOrder = -100;
    this.scene.add(bg);

    // key light matches the big softbox, and throws the cup's shadow onto the ice
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-5, 7, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 6;
    const rim = new THREE.DirectionalLight(0xdff2ff, 1.4);
    rim.position.set(6, 2, -5);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xcfe6ff, 0.5));

    this.holder.add(this.cup);
    this.scene.add(this.holder);
    this.scene.add(this.iceGroup);

    this.shardMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.06, 0),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.85 }),
      SHARDS,
    );
    for (let i = 0; i < SHARDS; i++) this.shards.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, size: 1 });
    this.shardMesh.count = 0;
    this.scene.add(this.shardMesh);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  private makeCup() {
    const c = this.opts.colors;
    const keep = <T extends THREE.Texture>(t: T) => {
      this.textures.push(t);
      return t;
    };

    // clear cup, with a few ribs near the base and a rolled lip
    const pts: [number, number][] = [
      [0, BOTTOM + 0.05],
      [R_BOT - 0.05, BOTTOM + 0.04],
      [R_BOT - 0.02, BOTTOM],
      [R_BOT, BOTTOM + 0.06],
    ];
    for (let k = 1; k <= 3; k++) {
      const y = BOTTOM + 0.12 + k * 0.08;
      pts.push([rAt(y) + 0.012, y - 0.03], [rAt(y), y]);
    }
    for (let k = 1; k <= 12; k++) {
      const y = BOTTOM + 0.4 + ((H - 0.4) * k) / 12;
      pts.push([rAt(y), y]);
    }
    pts.push([R_TOP + 0.04, TOP + 0.015], [R_TOP + 0.04, TOP + 0.045], [R_TOP - 0.01, TOP + 0.05]);
    const dew = condensationMaps(1024, 1024);
    keep(dew.bump);
    keep(dew.roughness);
    const shell = new THREE.Mesh(
      new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        128,
      ),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transmission: 1,
        thickness: 0.12,
        ior: 1.5,
        roughness: 0.25,
        roughnessMap: dew.roughness,
        bumpMap: dew.bump,
        bumpScale: 1.4,
        specularIntensity: 1,
        side: THREE.DoubleSide,
      }),
    );
    shell.renderOrder = 2;

    // the drink inside, a hair smaller than the cup
    const fill = TOP - 0.06;
    const dpts: THREE.Vector2[] = [new THREE.Vector2(0, BOTTOM + 0.07)];
    for (let k = 0; k <= 20; k++) {
      const y = BOTTOM + 0.07 + ((fill - BOTTOM - 0.07) * k) / 20;
      dpts.push(new THREE.Vector2(rAt(y) * 0.965 - (k === 0 ? 0.03 : 0), y));
    }
    dpts.push(new THREE.Vector2(0, fill));
    const drink = new THREE.Mesh(
      new THREE.LatheGeometry(dpts, 96),
      new THREE.MeshPhysicalMaterial({
        map: keep(drawDrink(c)),
        roughness: 0.55,
        sheen: 0.5,
        sheenColor: new THREE.Color(c.frost),
        clearcoat: 0.2,
      }),
    );
    drink.castShadow = true;

    // heaped chiffon crumbs, lumpy, spilling just past the rim
    const crumbTex = keep(drawCrumbs(c.pink));
    const mpts: THREE.Vector2[] = [];
    const rm = R_TOP * 1.0;
    for (let k = 0; k <= 24; k++) {
      const r = rm * (1 - k / 24);
      const y = moundY(r);
      mpts.push(new THREE.Vector2(r, y));
    }
    const moundGeo = new THREE.LatheGeometry(mpts, 96);
    const mp = moundGeo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < mp.count; i++) {
      v.fromBufferAttribute(mp, i);
      const lift = v.y - TOP;
      const n =
        Math.sin(v.x * 9.1 + v.z * 3.3) * Math.cos(v.z * 8.7 - v.x * 2.1) * 0.05 +
        Math.sin(v.x * 23 + v.z * 19) * 0.015;
      mp.setY(i, v.y + n * clamp01(lift * 3));
    }
    moundGeo.computeVertexNormals();
    const mound = new THREE.Mesh(
      moundGeo,
      new THREE.MeshStandardMaterial({ map: crumbTex, bumpMap: crumbTex, bumpScale: 1.5, roughness: 0.92 }),
    );
    mound.castShadow = true;
    mound.receiveShadow = true;

    // loose crumbs on top of the mound
    const crumbGeo = new THREE.DodecahedronGeometry(0.038, 0);
    const crumbs = new THREE.InstancedMesh(crumbGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), CRUMBS);
    const rand = seeded(23);
    const col = new THREE.Color();
    for (let i = 0; i < CRUMBS; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * rm * 0.98;
      const y = moundY(r);
      this.dummy.position.set(Math.cos(a) * r, y + 0.015, Math.sin(a) * r);
      this.dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      this.dummy.scale.set(0.6 + rand() * 1.4, 0.5 + rand(), 0.6 + rand() * 1.2);
      this.dummy.updateMatrix();
      crumbs.setMatrixAt(i, this.dummy.matrix);
      col.setHSL(0.075 + rand() * 0.03, 0.7 + rand() * 0.2, 0.68 + rand() * 0.16, THREE.SRGBColorSpace);
      crumbs.setColorAt(i, col);
    }
    crumbs.castShadow = true;

    // the sticker, a thin band just outside the cup wall
    const y0 = 0.8; // just under the rim, so it shows above the ice
    const y1 = 1.4;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(rAt(y1) * 1.004, rAt(y0) * 1.004, y1 - y0, 96, 1, true, -Math.PI),
      new THREE.MeshPhysicalMaterial({
        map: keep(drawSticker(this.opts, y1 - y0)),
        transparent: true,
        alphaTest: 0.4,
        roughness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
      }),
    );
    band.position.y = (y0 + y1) / 2;
    band.renderOrder = 3;

    // a wide paper straw, pushed down through the crumbs into the drink
    const strawMat = new THREE.MeshPhysicalMaterial({
      map: keep(drawStraw(c.pink)),
      roughness: 0.38,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
    });
    const straw = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(STRAW.r, STRAW.r, STRAW.len, 40, 1, true), strawMat);
    tube.castShadow = true;
    const inside = new THREE.Mesh(
      new THREE.CylinderGeometry(STRAW.r * 0.84, STRAW.r * 0.84, STRAW.len, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(c.pink).multiplyScalar(0.55), roughness: 0.6, side: THREE.BackSide }),
    );
    const rim = new THREE.Mesh(new THREE.RingGeometry(STRAW.r * 0.84, STRAW.r, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = STRAW.len / 2;
    straw.add(tube, inside, rim);
    const mid = strawAt(STRAW.len / 2);
    straw.position.set(mid.x, mid.y, mid.z);
    straw.rotation.z = -STRAW.tilt;

    this.cup.add(drink, mound, crumbs, shell, band, straw);
    this.cup.scale.setScalar(CUP_SCALE);
    this.cup.position.y = -PIVOT * CUP_SCALE; // turn round the middle of the whole thing
  }

  private makeIce() {
    const maps = iceMaps();
    this.textures.push(maps.bump, maps.roughness);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xf6fbff,
      transmission: 1,
      thickness: 1.4,
      roughness: 1,
      roughnessMap: maps.roughness,
      bumpMap: maps.bump,
      bumpScale: 3,
      ior: 1.31,
      specularIntensity: 1,
      attenuationColor: new THREE.Color("#e2f2ff"),
      attenuationDistance: 6,
    });
    const shapes = Array.from({ length: 6 }, (_, i) => iceGeometry(i * 3.7)); // a few melt shapes, shared
    const perShape = Math.ceil(ICE / shapes.length);
    const instanced = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const im = new THREE.InstancedMesh(geo, m, n);
      im.frustumCulled = false; // they move about; the group is always in view
      im.receiveShadow = true;
      im.count = 0;
      this.iceGroup.add(im);
      return im;
    };
    this.iceNear = shapes.map((g) => instanced(g, mat, perShape));
    // a cloudy core, like ice from a real freezer
    this.iceCores = instanced(
      new THREE.IcosahedronGeometry(0.26, 2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.22, depthWrite: false }),
      ICE,
    );
    this.iceCores.receiveShadow = false;
    this.iceCores.renderOrder = 4;
    const rand = seeded(41);
    for (let i = 0; i < ICE; i++) {
      const size = 0.72 + rand() * 0.32;
      const base = new THREE.Vector3(size, size * (0.85 + rand() * 0.2), size * (0.9 + rand() * 0.15));
      this.ice.push({
        shape: i % shapes.length,
        shown: false,
        row: 0,
        base,
        scale: base.clone(),
        core: new THREE.Vector3(1 + rand() * 0.4, 0.7 + rand() * 0.4, 1),
        home: new THREE.Vector3(),
        homeRot: new THREE.Euler(rand() * 0.9 - 0.45, rand() * 1.6, rand() * 0.6 - 0.3),
        off: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        spinVel: new THREE.Vector3(),
      });
    }
  }

  /**
   * A heap of ice along the bottom of the view, four rows deep, rising round the cup
   * so the lower part of the cup sits buried in it. Laid out as seen on screen, then
   * pushed back to each row's depth.
   */
  private layIce() {
    const hero = this.poses[0];
    const cs = CUP_SCALE * hero.s;
    const cupX = hero.x * this.halfW;
    const bottom = hero.y * HALF_H + (BOTTOM - PIVOT) * cs;
    const cover = bottom + H * cs * 0.75; // the cup sits almost buried in the ice // the ice in front reaches this high
    const cupR = R_TOP * cs;
    const fit = this.halfW < HALF_H * 0.85 ? 0.6 : 1; // smaller cubes on narrow screens
    const low = -HALF_H + 0.5 * fit;
    const reach = cupR * 2.2 + 0.8 * fit;
    const top = (x: number) => low + (cover - low) * Math.exp(-(((x - cupX) / reach) ** 2));
    // front rows first, so a very wide screen runs out of cubes at the back
    // (no row behind the cup: it was hardly seen and cost a tenth of the frame)
    type Row = { z: number; dy: number; gap: number; size: number; clear?: boolean; fill?: boolean };
    const rows: Row[] = [
      { z: 2.8, dy: -0.9, gap: 1.0, size: 0.92 },
      { z: 1.75, dy: -0.52, gap: 0.92, size: 1 },
      { z: 2.3, dy: -2.0, gap: 0.95, size: 1, fill: true }, // fills under the raised ice in front of the cup
      { z: 0, dy: -0.25, gap: 0.95, size: 1, clear: true },
    ];
    const rand = seeded(7);
    const widen = Math.max(1, this.halfW / 5.5);
    let i = 0;
    rows.forEach((row, r) => {
      const depth = (CAM_Z - row.z) / CAM_Z;
      const step = row.gap * fit * widen;
      const span = this.halfW + step;
      const n = Math.round((span * 2) / step) + 1;
      for (let k = 0; k < n && i < this.ice.length; k++) {
        const x = -span + k * step + (r % 2 ? step / 2 : 0) + (rand() - 0.5) * 0.16 * fit;
        const jitter = (rand() - 0.5) * 0.14 * fit;
        // the row level with the cup leaves room for it
        if (row.clear && Math.abs(x - cupX) < cupR + 0.42 * fit) continue;
        if (row.fill && Math.abs(x - cupX) > reach) continue;
        const c = this.ice[i++];
        c.row = r;
        c.shown = true;
        c.home.set(x * depth, (top(x) + row.dy * fit + jitter) * depth, row.z);
        c.scale.copy(c.base).multiplyScalar(fit * row.size);
      }
    });
    for (; i < this.ice.length; i++) this.ice[i].shown = false;
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.halfW = HALF_H * (w / h);
    this.cssH = h;
    this.target.setSize(Math.round(w * dpr), Math.round(h * dpr));
    this.matte.uniforms.uRes.value.set(w * dpr, h * dpr);
    this.poses = w / h < 0.85 ? TALL : WIDE;
    this.bg.uniforms.uRes.value.set(w * dpr, h * dpr);
    this.bg.uniforms.uCell.value = (w / h < 0.85 ? 6 : 7.5) * dpr;
    this.layIce();
    if (!this.raf && this.ready) this.render(0);
  }

  /** Compile and upload everything while the loader shows, so the fall never stutters. */
  async prepare() {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    // build in pieces, one per frame, so the loader never freezes
    await frame();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(studioScene(), 0.02).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.9;
    await frame();
    this.makeCup();
    await frame();
    this.makeIce();
    this.layIce();
    await frame();
    // Warm up one piece per frame. Some drivers only finish a shader, or upload a
    // texture, the first time it is drawn, and doing it all at once froze the loader.
    for (const tex of this.textures) {
      this.renderer.initTexture(tex);
      await frame();
    }
    this.ready = true;
    this.warming = true; // the cup sits where it will land
    const meshes: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o);
    });
    const shown = meshes.map((m) => m.visible);
    this.shardMesh.count = SHARDS;
    const seen = new Set<THREE.Material>();
    for (const m of meshes) {
      const mat = (m as THREE.Mesh).material as THREE.Material;
      if (seen.has(mat)) continue;
      seen.add(mat);
      meshes.forEach((o, i) => (o.visible = o === m || (shown[i] && o.renderOrder === -100)));
      this.render(0);
      await frame();
    }
    meshes.forEach((o, i) => (o.visible = shown[i]));
    // then everything together, for the shadow and refraction passes
    this.render(0);
    await frame();
    this.shardMesh.count = 0;
    this.warming = false;
    this.render(0);
    await frame();
  }

  /** Scroll position in screens: 0 is the hero. */
  setScroll(s: number) {
    this.scroll = s;
  }

  /** Pointer in normalised device coords (-1..1). */
  setPointer(x: number, y: number) {
    this.pointer.set(x, y);
  }

  setRunning(on: boolean) {
    this.running = on;
    if (on && !this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  start() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /**
   * Where the loader drawing is: css px per cup unit, and its tilt (radians, clockwise
   * on screen). Until the drop, the model sits exactly under it, the same size and angle.
   */
  setHandoff(px: number, tilt: number) {
    this.handoff = { px, tilt };
  }

  /** Size that makes the model match the drawing. */
  private handoffScale() {
    return (this.handoff.px * 2 * HALF_H) / (CUP_SCALE * this.cssH);
  }

  /** Hop out of the drawing and fall into the ice. */
  drop() {
    if (this.opts.reducedMotion) {
      this.phase = "landed";
      this.impactAt = 0;
      this.settle = 1;
      this.cur.glow = 1;
      this.opts.onImpact?.();
      return;
    }
    this.phase = "fly";
    this.flyStart = performance.now();
    this.flyS0 = this.handoffScale();
  }

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.render(dt);
    this.raf = this.running ? requestAnimationFrame(this.frame) : 0;
  };

  private pose(s: number): Pose {
    const p = this.poses;
    const max = p.length - 1;
    const c = Math.min(max, Math.max(0, s));
    const i = Math.min(max - 1, Math.floor(c));
    // hold a beat at each section, then travel
    const t = smoother(clamp01((c - i - 0.1) / 0.8));
    const a = p[i];
    const b = p[i + 1];
    const m = (x: number, y: number) => x + (y - x) * t;
    return {
      x: m(a.x, b.x),
      y: m(a.y, b.y),
      rx: m(a.rx, b.rx),
      ry: m(a.ry, b.ry),
      rz: m(a.rz, b.rz),
      s: m(a.s, b.s),
      focus: [m(a.focus[0], b.focus[0]), m(a.focus[1], b.focus[1])],
      focusR: m(a.focusR, b.focusR),
    };
  }

  /** The cup lands: knock the ice about and throw up some shards. */
  private impact(at: THREE.Vector3, speed: number) {
    this.impactAt = this.time;
    this.impactSpeed = speed;
    const rand = Math.random;
    const hit = speed / 10; // a harder landing throws the ice further
    for (const c of this.ice) {
      if (!c.shown) continue;
      const d = new THREE.Vector3().subVectors(c.home, at);
      const near = Math.exp(-d.lengthSq() / 5);
      d.normalize();
      // pushed out from under the cup, a little up, and set spinning
      c.vel.set(d.x * 3.4, 1.2 + rand() * 1.4, d.z * 1.6).multiplyScalar(near * hit);
      c.spinVel.set((rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 6).multiplyScalar(near * hit);
    }
    this.shards.forEach((f) => {
      const a = rand() * Math.PI * 2;
      const sp = 1.5 + rand() * 3;
      f.pos.copy(at).add(new THREE.Vector3((rand() - 0.5) * 1.4, 0, (rand() - 0.5) * 0.6));
      f.vel.set(Math.cos(a) * sp * 0.8, (3 + rand() * 4) * hit, Math.sin(a) * sp * 0.3);
      f.life = 0.7 + rand() * 0.6;
      f.size = 0.5 + rand() * 1.3;
    });
    this.shardMesh.count = SHARDS;
    this.opts.onImpact?.();
  }

  private render(dt: number) {
    this.time += dt;
    const rm = this.opts.reducedMotion;
    const t = this.time;

    // smoothed scroll, and how fast it moves (the cup leans into it)
    this.smooth = rm ? this.scroll : damp(this.smooth, this.scroll, 6, dt);
    const vel = dt > 0 ? (this.smooth - this.prevSmooth) / dt : 0;
    this.prevSmooth = this.smooth;
    this.lean = damp(this.lean, THREE.MathUtils.clamp(vel * 0.3, -0.35, 0.35), 5, dt);
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointer.x, 3, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointer.y, 3, dt);
    // no pointer drift until the cup has landed: before that it must sit exactly under the drawing
    this.settle = damp(this.settle, this.phase === "landed" ? 1 : 0, 2.5, dt);
    const px = rm ? 0 : this.pointerSmooth.x * this.settle;
    const py = rm ? 0 : this.pointerSmooth.y * this.settle;

    const s = this.smooth;
    const p = this.pose(s);
    const inIce = 1 - clamp01(s * 1.4); // 1 while sitting in the ice

    // target pose from scroll, with a gentle float once out of the ice
    const float = rm ? 0 : (1 - inIce) * this.settle;
    const target = {
      x: p.x * this.halfW,
      y: p.y * HALF_H + Math.sin(t * 0.9) * 0.08 * float,
      rx: p.rx + py * 0.1 + Math.sin(t * 0.6) * 0.03 * float,
      ry: p.ry + px * 0.35 + (rm ? 0 : t * 0.1 * float),
      rz: p.rz + this.lean * (1 - inIce * 0.8) + Math.sin(t * 0.7) * 0.025 * float,
      s: p.s,
    };

    const cur = this.cur;
    const sp = this.spring;
    if (this.phase === "wait") {
      // under the loader drawing: screen centre, its size, its tilt
      if (this.warming) Object.assign(cur, target);
      else Object.assign(cur, { x: 0, y: 0, rx: 0, ry: 0, rz: -this.handoff.tilt, s: this.handoffScale() });
    } else if (this.phase === "fly") {
      // a real throw: up at HOP, pulled down by G, straight across, landing on the pose
      const tau = (performance.now() - this.flyStart) / 1000;
      const T = (HOP + Math.sqrt(HOP * HOP + 2 * G * -target.y)) / G;
      const k = Math.min(tau, T);
      const f = k / T;
      const rz0 = -this.handoff.tilt;
      cur.x = target.x * f;
      cur.y = HOP * k - 0.5 * G * k * k;
      cur.rx = target.rx * f;
      cur.ry = target.ry * f;
      cur.rz = rz0 + (target.rz - rz0) * f;
      // coming toward the camera on the way up: grows from the drawing to full size
      cur.s = this.flyS0 + (target.s - this.flyS0) * smoother(Math.sqrt(f));
      if (tau >= T) {
        this.phase = "landed";
        const vy = HOP - G * T; // downward speed on contact
        const vx = target.x / T;
        // the ice soaks up most of it: the cup sinks in, then rocks the way it was going
        sp.vy = vy * 0.3;
        sp.vrz = -vx * 0.3 + ((target.rz - rz0) / T) * 0.5;
        sp.vrx = -vy * 0.08;
        this.impact(new THREE.Vector3(cur.x, cur.y + (BOTTOM - PIVOT) * CUP_SCALE * cur.s, 0), -vy);
      }
    } else {
      // follow the scroll
      const k = 9;
      cur.x = damp(cur.x, target.x, k, dt);
      cur.y = damp(cur.y, target.y, k, dt);
      cur.rx = damp(cur.rx, target.rx, k, dt);
      cur.ry = damp(cur.ry, target.ry, k, dt);
      cur.rz = damp(cur.rz, target.rz, k, dt);
      cur.s = rm ? target.s : damp(cur.s, target.s, k, dt);
      if (rm) Object.assign(cur, target);
    }
    // the springs, stepped finely so they behave the same at any frame rate
    for (let left = dt; left > 1e-6; ) {
      const h = Math.min(left, 1 / 240);
      left -= h;
      sp.vy += (-160 * sp.y - 10.5 * sp.vy) * h;
      sp.y += sp.vy * h;
      sp.vrx += (-90 * sp.rx - 6 * sp.vrx) * h;
      sp.rx += sp.vrx * h;
      sp.vrz += (-90 * sp.rz - 5.5 * sp.vrz) * h;
      sp.rz += sp.vrz * h;
    }
    this.holder.position.set(cur.x, cur.y + sp.y, 0);
    this.holder.rotation.set(cur.rx + sp.rx, cur.ry, cur.rz + sp.rz);
    this.holder.scale.setScalar(cur.s);

    // the field grows in when the cup lands, then follows the sections
    const landed = this.phase === "landed";
    cur.glow = rm ? (landed ? 1 : 0) : damp(cur.glow, landed ? 1 : 0, 2, dt);
    cur.fx = damp(cur.fx, p.focus[0], 4, dt);
    cur.fy = damp(cur.fy, p.focus[1], 4, dt);
    cur.fr = damp(cur.fr, p.focusR, 4, dt);
    const u = this.bg.uniforms;
    u.uTime.value = rm ? 0 : t;
    u.uFocus.value.set(cur.fx + px * 0.01, cur.fy + py * 0.01);
    u.uFocusR.value = cur.fr;
    u.uGlow.value = cur.glow;

    // ice: sinks away as the cup lifts out, springs back after being knocked
    this.iceGroup.position.y = -smoother(clamp01(s * 1.1)) * HALF_H * 1.3;
    this.iceGroup.visible = s < 1.05;
    if (this.iceGroup.visible && this.iceCores) {
      const near = this.iceNear;
      near.forEach((m) => (m.count = 0));
      let cores = 0;
      const d = this.dummy;
      for (const c of this.ice) {
        if (!c.shown) continue;
        if (dt > 0) {
          c.vel.addScaledVector(c.off, -70 * dt).multiplyScalar(Math.exp(-7 * dt));
          c.off.addScaledVector(c.vel, dt);
          c.spinVel.addScaledVector(c.spin, -50 * dt).multiplyScalar(Math.exp(-6 * dt));
          c.spin.addScaledVector(c.spinVel, dt);
        }
        d.position.copy(c.home).add(c.off);
        d.position.x += px * 0.08 * (c.row <= 1 ? 1 : 0.5);
        d.rotation.set(c.homeRot.x + c.spin.x, c.homeRot.y + c.spin.y, c.homeRot.z + c.spin.z);
        d.scale.copy(c.scale);
        d.updateMatrix();
        const m = near[c.shape];
        m.setMatrixAt(m.count++, d.matrix);
        d.scale.multiply(c.core);
        d.updateMatrix();
        this.iceCores.setMatrixAt(cores++, d.matrix);
      }
      for (const m of [...near, this.iceCores]) m.instanceMatrix.needsUpdate = true;
      this.iceCores.count = cores;
    }

    // shards flying off the impact
    if (this.shardMesh.count) {
      let alive = 0;
      this.shards.forEach((f, i) => {
        f.life -= dt;
        f.vel.y -= G * 0.6 * dt;
        f.pos.addScaledVector(f.vel, dt);
        if (f.life > 0) alive++;
        this.dummy.position.copy(f.pos);
        this.dummy.rotation.set(f.life * 6, f.life * 4, 0);
        this.dummy.scale.setScalar(Math.max(0, f.life) * f.size);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.shardMesh.instanceMatrix.needsUpdate = true;
      if (!alive) this.shardMesh.count = 0;
    }

    // a small jolt on landing
    const jolt = this.impactAt >= 0 && !rm ? Math.exp(-12 * (t - this.impactAt)) * (this.impactSpeed / 10) : 0;
    this.camera.position.set(px * 0.25 + Math.sin(t * 60) * 0.025 * jolt, py * 0.15 - jolt * 0.05, CAM_Z);
    this.camera.lookAt(0, 0, 0);

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.matte.uniforms.uTime.value = t;
    this.renderer.render(this.matteScene, this.matteCam);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    this.scene.environment?.dispose();
    this.target.dispose();
    this.renderer.dispose();
  }
}
