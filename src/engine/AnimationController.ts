import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimationName, FighterClipSpec, FighterConfig } from '../data/fighters';

export type { AnimationName };

const LOOPING_ANIMS = new Set<AnimationName>([
  'idle',
  'walk_forward',
  'walk_back',
  'run',
  'block',
  'dizzy_idle',
  'taunt',
  'victory',
  'roastality',
]);

const GROUNDED_FULL_CYCLE_ANIMS = new Set<AnimationName>([
  'idle',
  'walk_forward',
  'walk_back',
  'run',
  'block',
  'punch_light',
  'punch_heavy',
  'close_strike',
  'sweep',
  'spell_cast',
  'hit_head',
  'hit_body',
  'dizzy_idle',
  'taunt',
  'victory',
  'roastality',
]);

const GROUNDED_START_ANIMS = new Set<AnimationName>(['step_back', 'knockout']);

const DEFAULT_CROSSFADE_SECONDS = 0.12;
const SHARED_FALLBACK_MODEL_PATH = `${import.meta.env.BASE_URL}assets/fighters/shared_moves.glb`;
const DEFAULT_FALLBACK_CLIP_NAMES: Partial<Record<AnimationName, string>> = {
  walk_forward: 'Confident_Walk',
  step_back: 'Step_Back',
  block: 'Block10',
  hit_head: 'Face_Punch_Reaction',
  hit_body: 'Slap_Reaction',
  knockout: 'dying_backwards',
};

export interface LoadedClipEntry {
  clip: THREE.AnimationClip;
  defaultSpeed: number;
  isSharedFallback: boolean;
}

export interface LoadedFighterAssets {
  baseModel: THREE.Group;
  clips: Record<AnimationName, LoadedClipEntry>;
}

const glbCache = new Map<string, Promise<GLTF>>();

function preloadGLB(modelPath: string): Promise<GLTF> {
  const existing = glbCache.get(modelPath);
  if (existing) return existing;

  const promise = new Promise<GLTF>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      modelPath,
      (gltf) => resolve(gltf),
      undefined,
      (err) => reject(err),
    );
  });

  glbCache.set(modelPath, promise);
  return promise;
}

function findRestHipsPos(root: THREE.Object3D): { x: number; y: number; z: number } {
  let hipsX = 0;
  let hipsY = 0.94;
  let hipsZ = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name.toLowerCase().includes('hips')) {
      hipsX = obj.position.x;
      hipsY = obj.position.y;
      hipsZ = obj.position.z;
    }
  });
  return { x: hipsX, y: hipsY, z: hipsZ };
}

/**
 * Zeroes out horizontal root-motion drift (X and Z) on Hips position tracks while
 * keeping vertical Y bounce intact (optionally scaled/clamped for heavy launches),
 * and filters non-Hips position tracks so fighters stay locked on their 2.5D collider.
 */
function stripHorizontalRootMotion(
  clip: THREE.AnimationClip,
  restHips: { x: number; y: number; z: number },
  rootYScale?: number,
  maxRootYDelta?: number,
  sourceHipsYScale = 1,
): THREE.AnimationClip {
  const cloned = clip.clone();

  cloned.tracks = cloned.tracks.filter((track) => {
    const lowerName = track.name.toLowerCase();
    // Strip scale tracks so cross-rig animations cannot distort character proportions
    if (lowerName.endsWith('.scale')) {
      return false;
    }
    // Strip ToeBase / Toe_End rotation tracks so Mixamo toe-roll never creases rigid shoes
    if (
      lowerName.endsWith('.quaternion') &&
      (lowerName.includes('toebase') || lowerName.includes('toe_end'))
    ) {
      return false;
    }
    if (!lowerName.endsWith('.position')) {
      return true;
    }
    if (!lowerName.includes('hips')) {
      return false;
    }
    const values = track.values;
    for (let i = 0; i < values.length; i += 3) {
      values[i] = restHips.x;
      values[i + 2] = restHips.z;
      let y = values[i + 1] * sourceHipsYScale;
      if (rootYScale !== undefined || maxRootYDelta !== undefined) {
        let dy = y - restHips.y;
        if (dy > 0) {
          if (rootYScale !== undefined) dy *= rootYScale;
          if (maxRootYDelta !== undefined) dy = Math.min(dy, maxRootYDelta);
          y = restHips.y + dy;
        }
      }
      values[i + 1] = y;
    }
    return true;
  });

  return cloned;
}

function sampleTrackAtTime(track: THREE.KeyframeTrack, t: number): number[] {
  const valueSize = track.getValueSize();
  const times = track.times;
  const values = track.values;
  const count = times.length;
  if (count === 0) return new Array(valueSize).fill(0);
  if (t <= times[0] || count === 1) {
    return Array.from(values.slice(0, valueSize));
  }
  if (t >= times[count - 1]) {
    return Array.from(values.slice((count - 1) * valueSize, count * valueSize));
  }

  let lo = 0;
  let hi = count - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid;
  }

  const dt = times[hi] - times[lo];
  const alpha = dt > 1e-6 ? (t - times[lo]) / dt : 0;
  const off0 = lo * valueSize;
  const off1 = hi * valueSize;

  if (track instanceof THREE.QuaternionKeyframeTrack && valueSize === 4) {
    const q0 = new THREE.Quaternion(values[off0], values[off0 + 1], values[off0 + 2], values[off0 + 3]);
    const q1 = new THREE.Quaternion(values[off1], values[off1 + 1], values[off1 + 2], values[off1 + 3]);
    q0.slerp(q1, alpha);
    return [q0.x, q0.y, q0.z, q0.w];
  }

  const out: number[] = [];
  for (let k = 0; k < valueSize; k++) {
    out.push(values[off0 + k] + (values[off1 + k] - values[off0 + k]) * alpha);
  }
  return out;
}

/**
 * Slices a clip cleanly to [startSeconds, endSeconds] while interpolating boundary
 * values so every bone track is preserved (unlike AnimationUtils.subclip, which
 * can drop tracks that lack interior keyframes in the slice window).
 */
function sliceClipWindow(
  clip: THREE.AnimationClip,
  startSeconds?: number,
  endSeconds?: number,
): THREE.AnimationClip {
  if (startSeconds === undefined && endSeconds === undefined) {
    return clip;
  }

  const start = Math.max(0, Math.min(startSeconds ?? 0, clip.duration - 0.08));
  const end = Math.min(clip.duration, Math.max(start + 0.08, endSeconds ?? clip.duration));
  const duration = end - start;
  const eps = 1e-4;

  const slicedTracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const valueSize = track.getValueSize();
    const newTimes: number[] = [];
    const newValues: number[] = [];

    newTimes.push(0);
    newValues.push(...sampleTrackAtTime(track, start));

    for (let i = 0; i < track.times.length; i++) {
      const t = track.times[i];
      if (t > start + eps && t < end - eps) {
        newTimes.push(t - start);
        const offset = i * valueSize;
        for (let k = 0; k < valueSize; k++) {
          newValues.push(track.values[offset + k]);
        }
      }
    }

    newTimes.push(duration);
    newValues.push(...sampleTrackAtTime(track, end));

    const TrackCtor = track.constructor as new (
      name: string,
      times: ArrayLike<number>,
      values: ArrayLike<number>,
    ) => THREE.KeyframeTrack;
    slicedTracks.push(new TrackCtor(track.name, newTimes, newValues));
  }

  return new THREE.AnimationClip(clip.name, duration, slicedTracks);
}

function normalizeBoneKey(name: string): string {
  return name.replace(/:/g, '').replace(/^mixamorig\d+/i, 'mixamorig').toLowerCase();
}

function remapClipToSkeleton(
  clip: THREE.AnimationClip,
  boneNames: Set<string>,
): THREE.AnimationClip {
  const remapped = clip.clone();
  const normalizedLookup = new Map<string, string>();
  for (const name of boneNames) {
    normalizedLookup.set(normalizeBoneKey(name), name);
  }

  const boundTracks: THREE.KeyframeTrack[] = [];
  for (const track of remapped.tracks) {
    const dotIndex = track.name.indexOf('.');
    if (dotIndex === -1) continue;
    const rawNode = track.name.slice(0, dotIndex);
    const prop = track.name.slice(dotIndex);

    if (boneNames.has(rawNode)) {
      boundTracks.push(track);
      continue;
    }

    // PropertyBinding strips `mixamorig:` prefix from raw `mixamorig:Hips` strings;
    // try both normalized full key and raw-node lookup.
    const matched =
      normalizedLookup.get(normalizeBoneKey(rawNode)) ??
      normalizedLookup.get(`mixamorig${rawNode.toLowerCase()}`);
    if (matched) {
      track.name = `${matched}${prop}`;
      boundTracks.push(track);
    }
  }

  remapped.tracks = boundTracks;
  return remapped;
}

function findClipInList(
  animations: THREE.AnimationClip[],
  clipName: string,
): THREE.AnimationClip | undefined {
  const exact = animations.find((a) => a.name === clipName);
  if (exact) return exact;
  const lower = clipName.toLowerCase();
  return animations.find((a) => a.name.toLowerCase() === lower);
}

function computePosedYBounds(root: THREE.Object3D): { minY: number; maxY: number } {
  root.updateMatrixWorld(true);
  let minY = Infinity;
  let maxY = -Infinity;
  const v = new THREE.Vector3();

  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const skinned = obj as THREE.SkinnedMesh;
      skinned.skeleton.update();
      const posAttr = skinned.geometry.getAttribute('position');
      if (!posAttr) return;
      const step = posAttr.count > 12000 ? 2 : 1;
      for (let i = 0; i < posAttr.count; i += step) {
        skinned.getVertexPosition(i, v);
        v.applyMatrix4(skinned.matrixWorld);
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
    } else if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.min.y < minY) minY = box.min.y;
      if (box.max.y > maxY) maxY = box.max.y;
    }
  });

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return { minY: 0, maxY: 1.8 };
  }
  return { minY, maxY };
}

export async function loadFighterAssets(
  config: FighterConfig,
): Promise<LoadedFighterAssets> {
  const gltf = await preloadGLB(config.modelPath);
  const restHips = findRestHipsPos(gltf.scene);

  const entries = Object.entries(config.animations) as Array<[AnimationName, FighterClipSpec]>;

  // Preload any fallback GLBs required for missing hit-reaction or knockdown clips
  const fallbackPaths = new Set<string>();
  for (const [animName, spec] of entries) {
    if (spec.fallbackModelPath) {
      fallbackPaths.add(spec.fallbackModelPath);
    } else if (
      !findClipInList(gltf.animations, spec.clip) &&
      DEFAULT_FALLBACK_CLIP_NAMES[animName] &&
      config.modelPath !== SHARED_FALLBACK_MODEL_PATH
    ) {
      fallbackPaths.add(SHARED_FALLBACK_MODEL_PATH);
    }
  }

  const fallbackGlbs = new Map<string, GLTF>();
  const fallbackRestHips = new Map<string, { x: number; y: number; z: number }>();
  await Promise.all(
    Array.from(fallbackPaths).map(async (path) => {
      const fbGltf = await preloadGLB(path);
      fallbackGlbs.set(path, fbGltf);
      fallbackRestHips.set(path, findRestHipsPos(fbGltf.scene));
    }),
  );

  const clips = {} as Record<AnimationName, LoadedClipEntry>;

  for (const [animName, spec] of entries) {
    let rawClip = findClipInList(gltf.animations, spec.clip);
    let sourceHipsYScale = 1;
    let isSharedFallback = false;
    if (!rawClip) {
      const fbPath = spec.fallbackModelPath ?? SHARED_FALLBACK_MODEL_PATH;
      isSharedFallback = fbPath === SHARED_FALLBACK_MODEL_PATH;
      const fbGltf = fallbackGlbs.get(fbPath);
      const fbClipName = spec.clip || DEFAULT_FALLBACK_CLIP_NAMES[animName] || '';
      if (fbGltf) {
        rawClip =
          findClipInList(fbGltf.animations, fbClipName) ??
          (DEFAULT_FALLBACK_CLIP_NAMES[animName]
            ? findClipInList(fbGltf.animations, DEFAULT_FALLBACK_CLIP_NAMES[animName]!)
            : undefined);
        const fbHips = fallbackRestHips.get(fbPath);
        if (rawClip && fbHips && fbHips.y > 0.05) {
          sourceHipsYScale = restHips.y / fbHips.y;
        }
      }
    }
    if (!rawClip) {
      throw new Error(
        `Animation clip "${spec.clip}" not found in "${config.modelPath}" or fallback GLB. Available clips: ${gltf.animations
          .map((a) => a.name)
          .join(', ')}`,
      );
    }

    let processed = stripHorizontalRootMotion(
      rawClip,
      restHips,
      spec.rootYScale,
      spec.maxRootYDelta,
      sourceHipsYScale,
    );
    processed = sliceClipWindow(processed, spec.startTime, spec.endTime);
    processed = stripHorizontalRootMotion(
      processed,
      restHips,
      spec.rootYScale,
      spec.maxRootYDelta,
      1,
    );
    processed.name = animName;
    clips[animName] = {
      clip: processed,
      defaultSpeed: spec.speed ?? 1,
      isSharedFallback,
    };
  }

  return { baseModel: gltf.scene, clips };
}

export async function preloadRosterAssets(configs: FighterConfig[]): Promise<void> {
  await Promise.all([
    preloadGLB(SHARED_FALLBACK_MODEL_PATH),
    ...configs.map((cfg) => preloadGLB(cfg.modelPath)),
  ]);
}

export interface FighterInstanceOptions {
  targetHeight: number;
  isMirrorTint?: boolean;
  isBossAura?: boolean;
}

interface ClonedMaterialEntry {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
}

export class AnimationController {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<AnimationName, THREE.AnimationAction>();
  private readonly defaultSpeeds = new Map<AnimationName, number>();
  private readonly clipGroundY = new Map<AnimationName, number>();
  private idleGroundY = 0;
  private readonly clonedMaterials: ClonedMaterialEntry[] = [];
  private isMirrorTint = false;
  private isBossAura = false;
  private currentAnim: AnimationName | null = null;
  private leftHandBone: THREE.Object3D | null = null;
  private rightHandBone: THREE.Object3D | null = null;
  private spineBone: THREE.Object3D | null = null;
  private spine1Bone: THREE.Object3D | null = null;
  private bellyPulse = 0;
  private oneShotTimer = 0;
  private oneShotDuration = 0;
  private onOneShotComplete: (() => void) | null = null;

  constructor(assets: LoadedFighterAssets, options: FighterInstanceOptions) {
    this.isMirrorTint = options.isMirrorTint ?? false;
    this.isBossAura = options.isBossAura ?? false;
    const cloned = SkeletonUtils.clone(assets.baseModel);
    this.model = cloned;

    const boneNames = new Set<string>();
    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        boneNames.add(obj.name);
        const lower = obj.name.toLowerCase();
        if (lower.endsWith('lefthand')) this.leftHandBone = obj;
        if (lower.endsWith('righthand')) this.rightHandBone = obj;
        if (lower.endsWith('spine')) this.spineBone = obj;
        if (lower.endsWith('spine1')) this.spine1Bone = obj;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        mesh.material = this.prepareFighterMaterial(
          mesh.material,
          options.isMirrorTint ?? false,
        );
      }
    });

    this.root.add(cloned);
    this.mixer = new THREE.AnimationMixer(cloned);

    for (const [name, entry] of Object.entries(assets.clips) as Array<
      [AnimationName, LoadedClipEntry]
    >) {
      const boundClip = remapClipToSkeleton(entry.clip, boneNames);
      const action = this.mixer.clipAction(boundClip);

      if (LOOPING_ANIMS.has(name)) {
        action.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }

      this.actions.set(name, action);
      this.defaultSpeeds.set(name, entry.defaultSpeed);
    }

    this.mixer.addEventListener('finished', (event) => {
      if (!this.currentAnim) return;
      const activeAction = this.actions.get(this.currentAnim);
      if (event.action !== activeAction) return;

      const finishedAnim = this.currentAnim;
      if (finishedAnim === 'knockout' || finishedAnim === 'block') {
        return;
      }

      this.oneShotTimer = 0;
      this.oneShotDuration = 0;
      const cb = this.onOneShotComplete;
      this.onOneShotComplete = null;
      if (cb) {
        cb();
      } else {
        this.play('idle', DEFAULT_CROSSFADE_SECONDS);
      }
    });

    // Normalize scale in rest pose, then compute per-clip floor grounding offsets
    const restBounds = computePosedYBounds(cloned);
    const restHeight = Math.max(0.01, restBounds.maxY - restBounds.minY);
    const scale = options.targetHeight / restHeight;
    cloned.scale.setScalar(scale);

    this.computePerClipGroundOffsets(cloned, assets);
    this.idleGroundY = this.clipGroundY.get('idle') ?? 0;

    this.play('idle', 0, { forceRestart: true });
    this.mixer.update(0);
    cloned.position.y = this.idleGroundY;
  }

  private computePerClipGroundOffsets(
    cloned: THREE.Object3D,
    assets: LoadedFighterAssets,
  ): void {
    cloned.position.y = 0;
    for (const [name, action] of this.actions.entries()) {
      const clip = action.getClip();
      const dur = Math.max(0.01, clip.duration);

      for (const act of this.actions.values()) {
        act.stop();
      }
      action.enabled = true;
      action.setEffectiveTimeScale(1);
      action.setEffectiveWeight(1);
      action.reset().play();

      if (GROUNDED_FULL_CYCLE_ANIMS.has(name)) {
        let minY = Infinity;
        for (const frac of [0, 0.33, 0.66, 0.95]) {
          action.time = dur * frac;
          this.mixer.update(0);
          const b = computePosedYBounds(cloned);
          if (b.minY < minY) minY = b.minY;
        }
        this.clipGroundY.set(name, Number.isFinite(minY) ? -minY : 0);
      } else if (GROUNDED_START_ANIMS.has(name)) {
        action.time = 0;
        this.mixer.update(0);
        const b = computePosedYBounds(cloned);
        this.clipGroundY.set(name, -b.minY);
      }
      action.stop();
    }

    // For aerial jump clips (jump_attack, combo_finisher, special_strike), align to matching rig baseline
    const sharedBaseline =
      this.clipGroundY.get('walk_forward') ??
      this.clipGroundY.get('sweep') ??
      this.clipGroundY.get('idle') ??
      0;
    const nativeBaseline =
      this.clipGroundY.get('punch_heavy') ??
      this.clipGroundY.get('walk_back') ??
      this.clipGroundY.get('idle') ??
      0;

    for (const name of ['jump_attack', 'combo_finisher', 'special_strike'] as const) {
      if (!this.actions.has(name)) continue;
      const clipEntry = assets.clips[name];
      this.clipGroundY.set(
        name,
        clipEntry?.isSharedFallback ? sharedBaseline : nativeBaseline,
      );
    }
  }

  private prepareFighterMaterial(
    material: THREE.Material | THREE.Material[],
    isMirrorTint: boolean,
  ): THREE.Material | THREE.Material[] {
    const processSingle = (mat: THREE.Material): THREE.Material => {
      const clonedMat = mat.clone();
      if (clonedMat instanceof THREE.MeshStandardMaterial) {
        clonedMat.roughness = Math.min(0.85, Math.max(0.35, clonedMat.roughness));
        const entry: ClonedMaterialEntry = {
          mat: clonedMat,
          baseColor: clonedMat.color.clone(),
          baseEmissive: clonedMat.emissive.clone(),
          baseEmissiveIntensity: clonedMat.emissiveIntensity,
        };
        this.clonedMaterials.push(entry);
        this.applyMaterialAppearance(entry, isMirrorTint, this.isBossAura);
      }
      return clonedMat;
    };

    if (Array.isArray(material)) {
      return material.map(processSingle);
    }
    return processSingle(material);
  }

  private applyMaterialAppearance(
    entry: ClonedMaterialEntry,
    mirrorTint: boolean,
    bossAura: boolean,
  ): void {
    const { mat, baseColor, baseEmissive, baseEmissiveIntensity } = entry;
    mat.color.copy(baseColor);
    mat.emissive.copy(baseEmissive);
    mat.emissiveIntensity = baseEmissiveIntensity;
    if (mirrorTint) {
      mat.color.lerp(new THREE.Color(0x9e1b32), 0.56);
      mat.emissive = new THREE.Color(0x5a0a18);
      mat.emissiveIntensity = 0.42;
    } else if (bossAura) {
      mat.emissive = new THREE.Color(0xd97706);
      mat.emissiveIntensity = 0.11;
    }
    mat.needsUpdate = true;
  }

  setMirrorTint(enabled: boolean): void {
    this.isMirrorTint = enabled;
    for (const entry of this.clonedMaterials) {
      this.applyMaterialAppearance(entry, this.isMirrorTint, this.isBossAura);
    }
  }

  setBossAura(enabled: boolean): void {
    this.isBossAura = enabled;
    for (const entry of this.clonedMaterials) {
      this.applyMaterialAppearance(entry, this.isMirrorTint, this.isBossAura);
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    for (const entry of this.clonedMaterials) {
      entry.mat.dispose();
    }
    this.clonedMaterials.length = 0;
  }

  getCurrentAnimation(): AnimationName | null {
    return this.currentAnim;
  }

  getHandWorldPosition(side: 'left' | 'right', target: THREE.Vector3): boolean {
    const bone = side === 'left' ? this.leftHandBone : this.rightHandBone;
    if (!bone) return false;
    this.root.updateMatrixWorld(true);
    bone.getWorldPosition(target);
    return true;
  }

  play(
    name: AnimationName,
    fadeSeconds = DEFAULT_CROSSFADE_SECONDS,
    options?: {
      forceRestart?: boolean;
      speed?: number;
      maxDuration?: number;
      onComplete?: () => void;
    },
  ): void {
    const nextAction = this.actions.get(name);
    if (!nextAction) return;

    // Keep knocked-out fighters locked in falling_down until an explicit match reset
    if (this.currentAnim === 'knockout' && !(name === 'idle' && options?.forceRestart)) {
      return;
    }

    const forceRestart = options?.forceRestart ?? false;
    if (this.currentAnim === name && !forceRestart) {
      return;
    }

    const prevAction = this.currentAnim ? this.actions.get(this.currentAnim) : null;
    const speed = options?.speed ?? this.defaultSpeeds.get(name) ?? 1;

    // Stop any lingering third action from an interrupted crossfade so weights stay clean
    for (const action of this.actions.values()) {
      if (action !== nextAction && action !== prevAction) {
        action.stop();
      }
    }

    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(speed);
    nextAction.setEffectiveWeight(1);

    if (forceRestart || !LOOPING_ANIMS.has(name)) {
      nextAction.reset();
    }
    if (speed < 0 && nextAction.time <= 0) {
      nextAction.time = nextAction.getClip().duration;
    }

    if (fadeSeconds <= 0) {
      if (prevAction && prevAction !== nextAction) {
        prevAction.stop();
      }
      nextAction.setEffectiveWeight(1).play();
      this.model.position.y = this.clipGroundY.get(name) ?? this.idleGroundY;
    } else if (prevAction && prevAction !== nextAction) {
      prevAction.enabled = true;
      nextAction.play();
      prevAction.crossFadeTo(nextAction, fadeSeconds, false);
    } else {
      nextAction.fadeIn(fadeSeconds).play();
    }

    this.currentAnim = name;

    if (!LOOPING_ANIMS.has(name)) {
      const absSpeed = Math.max(0.05, Math.abs(speed));
      const clipDuration = nextAction.getClip().duration / absSpeed;
      this.oneShotDuration = options?.maxDuration
        ? Math.min(clipDuration, options.maxDuration)
        : clipDuration;
      this.oneShotTimer = 0;
      this.onOneShotComplete = options?.onComplete ?? null;
    } else {
      this.oneShotTimer = 0;
      this.oneShotDuration = 0;
      this.onOneShotComplete = null;
    }
  }

  setBellyPulse(amount: number): void {
    this.bellyPulse = Math.max(0, amount);
  }

  update(dt: number): void {
    this.mixer.update(dt);
    const targetGroundY = this.clipGroundY.get(this.currentAnim ?? 'idle') ?? this.idleGroundY;
    if (dt > 0) {
      const yAlpha = 1 - Math.exp(-22 * dt);
      this.model.position.y = THREE.MathUtils.lerp(this.model.position.y, targetGroundY, yAlpha);
    } else {
      this.model.position.y = targetGroundY;
    }
    if (this.spineBone) {
      if (this.bellyPulse > 0.001) {
        // Gentle waist bulge counter-scaled on Spine1 so chest, arms, neck & head never stretch
        const sx = 1 + this.bellyPulse * 0.2;
        const sz = 1 + this.bellyPulse * 0.28;
        this.spineBone.scale.set(sx, 1, sz);
        if (this.spine1Bone) {
          this.spine1Bone.scale.set(1 / sx, 1, 1 / sz);
        }
      } else {
        this.spineBone.scale.set(1, 1, 1);
        if (this.spine1Bone) {
          this.spine1Bone.scale.set(1, 1, 1);
        }
      }
    }

    if (this.oneShotDuration > 0 && this.currentAnim && !LOOPING_ANIMS.has(this.currentAnim)) {
      this.oneShotTimer += dt;
      if (this.oneShotTimer >= this.oneShotDuration) {
        const finishedAnim = this.currentAnim;
        const cb = this.onOneShotComplete;
        this.onOneShotComplete = null;
        this.oneShotDuration = 0;
        this.oneShotTimer = 0;

        if (cb) {
          cb();
        } else if (finishedAnim !== 'knockout' && finishedAnim !== 'block') {
          const fade =
            finishedAnim === 'hit_head' || finishedAnim === 'hit_body'
              ? 0.25
              : DEFAULT_CROSSFADE_SECONDS;
          this.play('idle', fade);
        }
      }
    }
  }
}
