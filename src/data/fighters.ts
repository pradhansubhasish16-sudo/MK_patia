export type AnimationName =
  | 'idle'
  | 'walk_forward'
  | 'walk_back'
  | 'step_back'
  | 'run'
  | 'punch_light'
  | 'punch_heavy'
  | 'close_strike'
  | 'jump_attack'
  | 'sweep'
  | 'combo_finisher'
  | 'special_strike'
  | 'spell_cast'
  | 'block'
  | 'hit_head'
  | 'hit_body'
  | 'dizzy_idle'
  | 'knockout'
  | 'taunt'
  | 'victory'
  | 'roastality';

export interface FighterClipSpec {
  clip: string;
  fallbackModelPath?: string;
  speed?: number;
  startTime?: number;
  endTime?: number;
  rootYScale?: number;
  maxRootYDelta?: number;
}

export interface MoveConfig {
  name: string;
  damage: number;
  chipDamage: number;
  startup: number;
  active: number;
  recovery: number;
  range: number;
  lungeDistance: number;
  knockback: number;
  hitStopMs: number;
  meterGain: number;
  hasSuperArmor?: boolean;
}

export type SpecialKind = 'dash' | 'projectile' | 'flurry' | 'spin_launcher' | 'slam';
export type SpellKind = 'court_paper' | 'sonic_scream' | 'piglets' | 'belly_unleash' | 'bhanga_ladu';

export interface SpecialMoveConfig extends MoveConfig {
  kind?: SpecialKind;
  description: string;
  meterCost: number;
  dashSpeed: number;
  dashDuration: number;
  unstoppable: boolean;
  guardFatigueGain?: number;
}

export interface SpellMoveConfig extends MoveConfig {
  kind: SpellKind;
  description: string;
  meterCost: number;
}

export type ComboInputButton = 'light' | 'heavy';

export interface ComboStepSpec extends MoveConfig {
  input: ComboInputButton;
  anim: 'punch_light' | 'close_strike' | 'punch_heavy' | 'jump_attack' | 'combo_finisher';
  animSpeed?: number;
  launchUp?: boolean;
  selfLaunchVy?: number;
  guardFatigueGain?: number;
}

export interface ComboRouteConfig {
  id: string;
  name: string;
  notation: string;
  tag: string;
  steps: ComboStepSpec[];
}

export interface FighterConfig {
  id: string;
  name: string;
  nickname: string;
  displayName: string;
  archetype: string;
  modelPath: string;
  portraitUrl?: string;
  targetHeight: number;
  animations: Record<AnimationName, FighterClipSpec>;
  stats: {
    maxHp: number;
    maxRoastMeter: number;
    walkForwardSpeed: number;
    walkBackSpeed: number;
    hurtboxWidth: number;
    hurtboxHeight: number;
  };
  passive: {
    name: string;
    description: string;
    superArmorOnHeavy: boolean;
    armorDamageMultiplier: number;
  };
  moves: {
    light: MoveConfig;
    heavy: MoveConfig;
    special: SpecialMoveConfig;
    spell: SpellMoveConfig;
  };
  combos: ComboRouteConfig[];
  roastality: {
    name: string;
    headline: string;
    triggerRange: number;
    roastLines?: string[];
  };
  palette: {
    accentHex: string;
    rimColor: number;
  };
}

const assetUrl = (relPath: string): string => `${import.meta.env.BASE_URL}${relPath}`;

const SHARED_MOVES_GLB = assetUrl('assets/fighters/shared_moves.glb');
const SHARED_66_BONE_FALLBACK_GLB = assetUrl('assets/fighters/arijit/model.glb');
const PADHY_MODEL_GLB = assetUrl('assets/fighters/padhy/model.glb');
const PULLOCK_MODEL_GLB = assetUrl('assets/fighters/pullock/model.glb');

export const SIDHANT_CONFIG: FighterConfig = {
  id: 'sidhant',
  name: 'Sidhant',
  nickname: 'Hondu',
  displayName: 'HONDU',
  archetype: 'Heavy Tank / Brawler',
  modelPath: assetUrl('assets/fighters/sidhant/model.glb'),
  portraitUrl: assetUrl('assets/fighters/sidhant/portrait.png'),
  targetHeight: 1.8,
  animations: {
    idle: { clip: 'Idle_13', fallbackModelPath: PADHY_MODEL_GLB },
    walk_forward: { clip: 'Confident_Walk', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.15 },
    walk_back: { clip: 'Walking', speed: -1.0 },
    step_back: { clip: 'Step_Back', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.45 },
    run: { clip: 'Running', speed: 1.25 },
    punch_light: { clip: 'Right_Uppercut_from_Guard', startTime: 0.28, endTime: 0.95, speed: 1.45 },
    punch_heavy: { clip: 'High_Kick', startTime: 0.4, endTime: 1.45, speed: 1.65 },
    close_strike: { clip: 'Left_Short_Hook_from_Guard', startTime: 0.15, endTime: 0.95, speed: 1.6 },
    jump_attack: { clip: 'Jumping_Punch', startTime: 0.48, endTime: 1.75, speed: 1.55 },
    sweep: { clip: 'Leg_Sweep', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.25, endTime: 1.25, speed: 1.65 },
    combo_finisher: { clip: 'Roundhouse_Kick', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.1, endTime: 1.35, speed: 1.7 },
    special_strike: { clip: 'Jumping_Punch', startTime: 0.48, endTime: 1.75, speed: 1.55 },
    spell_cast: { clip: 'Left_Short_Hook_from_Guard', startTime: 0.15, endTime: 0.95, speed: 1.45 },
    block: { clip: 'Block1', fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB },
    hit_head: {
      clip: 'Face_Punch_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.85,
      speed: 1.7,
    },
    hit_body: {
      clip: 'Slap_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.75,
      speed: 1.75,
    },
    dizzy_idle: {
      clip: 'Axe_Breathe_and_Look_Around',
      fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB,
    },
    knockout: { clip: 'dying_backwards', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    taunt: { clip: 'bicep_curl', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    victory: { clip: 'Love_You_Pop_Dance', fallbackModelPath: SHARED_MOVES_GLB },
    roastality: { clip: 'Love_You_Pop_Dance', fallbackModelPath: SHARED_MOVES_GLB },
  },
  stats: {
    maxHp: 110,
    maxRoastMeter: 100,
    walkForwardSpeed: 3.1,
    walkBackSpeed: 2.35,
    hurtboxWidth: 0.68,
    hurtboxHeight: 1.75,
  },
  passive: {
    name: 'No-Neck Armor',
    description: 'Grants super-armor during Heavy Punch, powering through incoming hits.',
    superArmorOnHeavy: true,
    armorDamageMultiplier: 0.7,
  },
  moves: {
    light: {
      name: 'Quick Jab',
      damage: 6,
      chipDamage: 1,
      startup: 0.12,
      active: 0.14,
      recovery: 0.24,
      range: 1.38,
      lungeDistance: 0.18,
      knockback: 0.72,
      hitStopMs: 38,
      meterGain: 18,
    },
    heavy: {
      name: 'Hondu Haymaker',
      damage: 13,
      chipDamage: 3,
      startup: 0.21,
      active: 0.16,
      recovery: 0.31,
      range: 1.58,
      lungeDistance: 0.32,
      knockback: 1.25,
      hitStopMs: 52,
      meterGain: 28,
      hasSuperArmor: true,
    },
    special: {
      kind: 'dash',
      name: 'Cold-Call Charge',
      description: 'Unstoppable forward dash tackle that closes the gap and crushes guards.',
      meterCost: 50,
      damage: 19,
      chipDamage: 7,
      startup: 0.14,
      active: 0.44,
      recovery: 0.56,
      range: 1.58,
      lungeDistance: 0,
      knockback: 1.75,
      hitStopMs: 58,
      meterGain: 0,
      dashSpeed: 7.4,
      dashDuration: 0.44,
      unstoppable: true,
      hasSuperArmor: true,
      guardFatigueGain: 52,
    },
    spell: {
      kind: 'belly_unleash',
      name: 'Belly Unleash',
      description: 'Unleashes his chubby belly forward in an armored shockwave bump.',
      meterCost: 35,
      damage: 14,
      chipDamage: 4,
      startup: 0.14,
      active: 0.22,
      recovery: 0.34,
      range: 1.75,
      lungeDistance: 0.26,
      knockback: 1.7,
      hitStopMs: 56,
      meterGain: 0,
      hasSuperArmor: true,
    },
  },
  combos: [
    {
      id: 'hondu_gote_mutha',
      name: 'Gote Mutha',
      notation: 'J·J·K',
      tag: 'HIGH ROAST METER',
      steps: [
        {
          input: 'light',
          anim: 'close_strike',
          animSpeed: 1.75,
          name: 'Step Knee',
          damage: 7,
          chipDamage: 1,
          startup: 0.08,
          active: 0.13,
          recovery: 0.23,
          range: 1.44,
          lungeDistance: 0.24,
          knockback: 0.8,
          hitStopMs: 38,
          meterGain: 22,
        },
        {
          input: 'heavy',
          anim: 'combo_finisher',
          animSpeed: 1.7,
          name: 'Gote Mutha Kick',
          damage: 13,
          chipDamage: 4,
          startup: 0.13,
          active: 0.16,
          recovery: 0.31,
          range: 1.62,
          lungeDistance: 0.32,
          knockback: 1.45,
          hitStopMs: 56,
          meterGain: 34,
          hasSuperArmor: true,
        },
      ],
    },
    {
      id: 'hondu_gym_fees',
      name: 'Gym Fees Paid',
      notation: 'J·K',
      tag: 'ARMOR · GUARD CRUSH',
      steps: [
        {
          input: 'heavy',
          anim: 'jump_attack',
          animSpeed: 1.65,
          name: 'Lazy Overhead Slam',
          damage: 14,
          chipDamage: 5,
          startup: 0.14,
          active: 0.18,
          recovery: 0.32,
          range: 1.58,
          lungeDistance: 0.3,
          knockback: 1.35,
          hitStopMs: 58,
          meterGain: 28,
          hasSuperArmor: true,
          guardFatigueGain: 48,
        },
      ],
    },
  ],
  roastality: {
    name: 'HARD SELL',
    headline: 'ROASTALITY — HARD SELL: DEAL CLOSED!',
    triggerRange: 2.8,
    roastLines: [
      'ROASTALITY — HARD SELL: DEAL CLOSED!',
      'TARGET ACHIEVED — SIGN HERE, BHAI!',
      'ZERO DOWN PAYMENT — FULL KNOCKOUT!',
    ],
  },
  palette: {
    accentHex: '#d97706',
    rimColor: 0x38bdf8,
  },
};

export const ARIJIT_CONFIG: FighterConfig = {
  id: 'arijit',
  name: 'Arijit',
  nickname: 'Pig',
  displayName: 'PIG',
  archetype: 'Heavy Brawler / Pig Tank',
  modelPath: assetUrl('assets/fighters/arijit/model.glb'),
  portraitUrl: assetUrl('assets/fighters/arijit/portrait.png'),
  targetHeight: 1.8,
  animations: {
    idle: { clip: 'Idle_10' },
    walk_forward: { clip: 'Walking', speed: 1.35 },
    walk_back: { clip: 'Walk_Backward', speed: 1.2 },
    step_back: { clip: 'Step_Back', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.4 },
    run: { clip: 'Running', speed: 1.25 },
    punch_light: { clip: 'Right_Jab_from_Guard', startTime: 0.22, endTime: 1.05, speed: 1.65 },
    close_strike: { clip: 'Left_Hook_from_Guard', startTime: 0.1, endTime: 0.85, speed: 1.5 },
    punch_heavy: { clip: 'Punch_Combo_1', startTime: 0.35, endTime: 1.62, speed: 1.65 },
    jump_attack: { clip: 'Double_kick_forward', startTime: 0.5, endTime: 1.75, speed: 1.5 },
    sweep: { clip: 'Leg_Sweep', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.25, endTime: 1.25, speed: 1.6 },
    combo_finisher: { clip: 'Charged_Ground_Slam', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.05, endTime: 1.35, speed: 1.55 },
    special_strike: { clip: 'Charged_Ground_Slam', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.05, endTime: 1.4, speed: 1.55 },
    spell_cast: { clip: 'Angry_Ground_Stomp_2', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.05, endTime: 1.35, speed: 1.55 },
    block: { clip: 'Block1' },
    hit_head: {
      clip: 'Face_Punch_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.85,
      speed: 1.7,
    },
    hit_body: {
      clip: 'Slap_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.75,
      speed: 1.75,
    },
    dizzy_idle: { clip: 'Axe_Breathe_and_Look_Around' },
    knockout: { clip: 'dying_backwards', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    taunt: { clip: 'Angry_Ground_Stomp_2', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.15 },
    victory: { clip: 'Crystal_Beads', fallbackModelPath: SHARED_MOVES_GLB },
    roastality: { clip: 'Crystal_Beads', fallbackModelPath: SHARED_MOVES_GLB },
  },
  stats: {
    maxHp: 115,
    maxRoastMeter: 100,
    walkForwardSpeed: 2.75,
    walkBackSpeed: 2.1,
    hurtboxWidth: 0.72,
    hurtboxHeight: 1.75,
  },
  passive: {
    name: 'Thick Pig Skin',
    description: 'High-HP brawler with super-armor on Heavy Combo and extra damage resistance.',
    superArmorOnHeavy: true,
    armorDamageMultiplier: 0.65,
  },
  moves: {
    light: {
      name: 'Snout Jab',
      damage: 6,
      chipDamage: 1,
      startup: 0.13,
      active: 0.14,
      recovery: 0.24,
      range: 1.42,
      lungeDistance: 0.16,
      knockback: 0.75,
      hitStopMs: 38,
      meterGain: 18,
    },
    heavy: {
      name: 'Pork Chop Combo',
      damage: 14,
      chipDamage: 3,
      startup: 0.22,
      active: 0.2,
      recovery: 0.33,
      range: 1.62,
      lungeDistance: 0.3,
      knockback: 1.35,
      hitStopMs: 55,
      meterGain: 30,
      hasSuperArmor: true,
    },
    special: {
      kind: 'slam',
      name: 'Pig Rush',
      description: 'Armored Pig Rush into an unstoppable Ground Slam that shatters guards.',
      meterCost: 50,
      damage: 20,
      chipDamage: 9,
      startup: 0.15,
      active: 0.44,
      recovery: 0.58,
      range: 1.66,
      lungeDistance: 0,
      knockback: 1.85,
      hitStopMs: 60,
      meterGain: 0,
      dashSpeed: 7.0,
      dashDuration: 0.44,
      unstoppable: true,
      hasSuperArmor: true,
      guardFatigueGain: 65,
    },
    spell: {
      kind: 'piglets',
      name: 'Piglet Stampede',
      description: 'Lets small piglets loose from behind to sprint low across the floor.',
      meterCost: 35,
      damage: 13,
      chipDamage: 4,
      startup: 0.16,
      active: 0.2,
      recovery: 0.34,
      range: 1.4,
      lungeDistance: 0,
      knockback: 1.25,
      hitStopMs: 50,
      meterGain: 0,
    },
  },
  combos: [
    {
      id: 'pig_singda_jhapi',
      name: 'Singda Jhapi',
      notation: 'J·J·K',
      tag: 'ARMOR BRAWL',
      steps: [
        {
          input: 'light',
          anim: 'close_strike',
          animSpeed: 1.6,
          name: 'Topi Hook',
          damage: 7,
          chipDamage: 2,
          startup: 0.08,
          active: 0.13,
          recovery: 0.24,
          range: 1.46,
          lungeDistance: 0.24,
          knockback: 0.82,
          hitStopMs: 40,
          meterGain: 18,
        },
        {
          input: 'heavy',
          anim: 'punch_heavy',
          animSpeed: 1.72,
          name: 'Singda Pounce',
          damage: 15,
          chipDamage: 4,
          startup: 0.13,
          active: 0.18,
          recovery: 0.32,
          range: 1.64,
          lungeDistance: 0.36,
          knockback: 1.45,
          hitStopMs: 58,
          meterGain: 30,
          hasSuperArmor: true,
        },
      ],
    },
    {
      id: 'pig_bhoka_dhakka',
      name: 'Bhoka Dhakka',
      notation: 'J·K·K',
      tag: 'GUARD CRUSH',
      steps: [
        {
          input: 'heavy',
          anim: 'close_strike',
          animSpeed: 1.55,
          name: 'Hungry Hook',
          damage: 9,
          chipDamage: 3,
          startup: 0.09,
          active: 0.14,
          recovery: 0.24,
          range: 1.5,
          lungeDistance: 0.24,
          knockback: 0.72,
          hitStopMs: 44,
          meterGain: 18,
          hasSuperArmor: true,
          guardFatigueGain: 34,
        },
        {
          input: 'heavy',
          anim: 'combo_finisher',
          animSpeed: 1.55,
          name: 'Bhoka Double Kick',
          damage: 15,
          chipDamage: 6,
          startup: 0.13,
          active: 0.18,
          recovery: 0.33,
          range: 1.68,
          lungeDistance: 0.34,
          knockback: 1.75,
          hitStopMs: 60,
          meterGain: 28,
          hasSuperArmor: true,
          guardFatigueGain: 55,
        },
      ],
    },
  ],
  roastality: {
    name: 'PIG ROAST',
    headline: 'ROASTALITY — BHAJA HUE GALA, PIG!',
    triggerRange: 2.8,
    roastLines: [
      'ROASTALITY — BHAJA HUE GALA, PIG!',
      'CHILLI PORK SERVED HOT, BHAI!',
      'AAMA PATIA RA REAL KING — PIG!',
      'KHAI DEBE KI? TANDORI KNOCKOUT!',
    ],
  },
  palette: {
    accentHex: '#ec4899',
    rimColor: 0xf472b6,
  },
};

export const ASWINI_CONFIG: FighterConfig = {
  id: 'aswini',
  name: 'Aswini',
  nickname: 'Chatta',
  displayName: 'CHATTA',
  archetype: 'Fast Loud-Mouthed Rushdown',
  modelPath: assetUrl('assets/fighters/aswini/model.glb'),
  portraitUrl: assetUrl('assets/fighters/aswini/portrait.png'),
  targetHeight: 1.8,
  animations: {
    // Borrow clean planted fighting idle from Padhy's matching 66-bone SmartRigArmature; walk/guard/flip/hits from shared_moves
    idle: { clip: 'Idle_13', fallbackModelPath: PADHY_MODEL_GLB },
    walk_forward: { clip: 'Quick_Walk', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.35 },
    walk_back: { clip: 'Walking', speed: -1.1 },
    step_back: { clip: 'Step_Back', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.55 },
    run: { clip: 'Running', speed: 1.35 },
    punch_light: { clip: 'funny_jab1', startTime: 0.25, endTime: 1.05, speed: 1.65 },
    close_strike: { clip: 'Punch_Combo_4', startTime: 0.85, endTime: 1.75, speed: 1.75 },
    punch_heavy: { clip: 'Kick_a_Soccer_Ball', startTime: 0.22, endTime: 1.18, speed: 1.5 },
    jump_attack: { clip: 'Punch_Forward_with_Both_Fists', startTime: 0.7, endTime: 2.2, speed: 1.75 },
    sweep: { clip: 'Leg_Sweep', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.25, endTime: 1.25, speed: 1.75 },
    combo_finisher: {
      clip: 'Backflip_Sweep_Kick',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 1.35,
      speed: 1.65,
      maxRootYDelta: 0.55,
    },
    special_strike: { clip: 'Punch_Forward_with_Both_Fists', startTime: 0.7, endTime: 2.2, speed: 1.75 },
    spell_cast: { clip: 'Shouting_Angrily', startTime: 2.35, endTime: 4.1, speed: 1.55 },
    block: { clip: 'Block1', fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB },
    hit_head: {
      clip: 'Face_Punch_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.85,
      speed: 1.7,
    },
    hit_body: {
      clip: 'Slap_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.75,
      speed: 1.75,
    },
    dizzy_idle: {
      clip: 'Axe_Breathe_and_Look_Around',
      fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB,
    },
    knockout: { clip: 'dying_backwards', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    taunt: { clip: 'Shouting_Angrily', startTime: 2.2, endTime: 5.5, speed: 1.35 },
    victory: { clip: 'FunnyDancing_02' },
    roastality: { clip: 'FunnyDancing_02' },
  },
  stats: {
    maxHp: 95,
    maxRoastMeter: 100,
    walkForwardSpeed: 3.65,
    walkBackSpeed: 2.85,
    hurtboxWidth: 0.66,
    hurtboxHeight: 1.75,
  },
  passive: {
    name: 'Loudmouth Rush',
    description: 'Fastest footwork and quick jab startup to overwhelm opponents up close.',
    superArmorOnHeavy: false,
    armorDamageMultiplier: 0.85,
  },
  moves: {
    light: {
      name: 'Funny Jab',
      damage: 5,
      chipDamage: 1,
      startup: 0.1,
      active: 0.13,
      recovery: 0.24,
      range: 1.36,
      lungeDistance: 0.22,
      knockback: 0.68,
      hitStopMs: 36,
      meterGain: 20,
    },
    heavy: {
      name: 'Patia Penalty Kick',
      damage: 11,
      chipDamage: 3,
      startup: 0.18,
      active: 0.16,
      recovery: 0.29,
      range: 1.6,
      lungeDistance: 0.34,
      knockback: 1.3,
      hitStopMs: 50,
      meterGain: 28,
      hasSuperArmor: false,
    },
    special: {
      kind: 'flurry',
      name: 'Chatta Rush',
      description: 'High-speed loudmouthed sprint into a crisp 2-hit rapid fist rushdown flurry.',
      meterCost: 50,
      damage: 9,
      chipDamage: 3,
      startup: 0.11,
      active: 0.44,
      recovery: 0.58,
      range: 1.62,
      lungeDistance: 0,
      knockback: 1.5,
      hitStopMs: 50,
      meterGain: 0,
      dashSpeed: 8.2,
      dashDuration: 0.44,
      unstoppable: true,
      hasSuperArmor: true,
    },
    spell: {
      kind: 'sonic_scream',
      name: 'AAHHH! Scream',
      description: 'Screams "AAHHH!" at ear-splitting volume, blasting sonic waves forward.',
      meterCost: 35,
      damage: 13,
      chipDamage: 4,
      startup: 0.14,
      active: 0.2,
      recovery: 0.32,
      range: 1.45,
      lungeDistance: 0,
      knockback: 1.55,
      hitStopMs: 52,
      meterGain: 0,
    },
  },
  combos: [
    {
      id: 'chatta_dham_dham',
      name: 'Dham-Dham Bomb',
      notation: 'J·J·J·K',
      tag: '4-HIT NONSTOP',
      steps: [
        {
          input: 'light',
          anim: 'close_strike',
          animSpeed: 1.85,
          name: 'Chatter Combo',
          damage: 5,
          chipDamage: 1,
          startup: 0.07,
          active: 0.12,
          recovery: 0.22,
          range: 1.4,
          lungeDistance: 0.24,
          knockback: 0.55,
          hitStopMs: 32,
          meterGain: 14,
        },
        {
          input: 'light',
          anim: 'jump_attack',
          animSpeed: 1.85,
          name: 'Double-Fist Nag',
          damage: 6,
          chipDamage: 2,
          startup: 0.08,
          active: 0.12,
          recovery: 0.22,
          range: 1.46,
          lungeDistance: 0.26,
          knockback: 0.65,
          hitStopMs: 36,
          meterGain: 16,
        },
        {
          input: 'heavy',
          anim: 'punch_heavy',
          animSpeed: 1.7,
          name: 'Patia Boom Kick',
          damage: 12,
          chipDamage: 4,
          startup: 0.11,
          active: 0.15,
          recovery: 0.28,
          range: 1.62,
          lungeDistance: 0.34,
          knockback: 1.35,
          hitStopMs: 52,
          meterGain: 28,
        },
      ],
    },
    {
      id: 'chatta_crocs_check',
      name: 'Crocs Check',
      notation: 'J·K',
      tag: 'JUGGLE LAUNCHER',
      steps: [
        {
          input: 'heavy',
          anim: 'combo_finisher',
          animSpeed: 1.65,
          name: 'Crocs Pop-Up',
          damage: 11,
          chipDamage: 3,
          startup: 0.11,
          active: 0.16,
          recovery: 0.29,
          range: 1.54,
          lungeDistance: 0.28,
          knockback: 1.1,
          hitStopMs: 52,
          meterGain: 24,
          launchUp: true,
        },
      ],
    },
  ],
  roastality: {
    name: 'MONKEY DANCE',
    headline: 'ROASTALITY — BESI KATHA KAHUNI, CHATTA!',
    triggerRange: 2.8,
    roastLines: [
      'ROASTALITY — BESI KATHA KAHUNI, CHATTA!',
      'KHALI PARTY CHALICHI, BHAI — FULL SHUT UP!',
      'PATIA RADIO OFF HELA — MONKEY DANCE TIME!',
      'CHATTA EXPRESS ARRIVED — ZERO BRAKES!',
    ],
  },
  palette: {
    accentHex: '#ef4444',
    rimColor: 0xf87171,
  },
};

export const PADHY_CONFIG: FighterConfig = {
  id: 'padhy',
  name: 'Padhy',
  nickname: 'Padhy',
  displayName: 'PADHY',
  archetype: 'Counter-Fighter / Toxic Bruiser',
  modelPath: assetUrl('assets/fighters/padhy/model.glb'),
  portraitUrl: assetUrl('assets/fighters/padhy/portrait.png'),
  targetHeight: 1.8,
  animations: {
    idle: { clip: 'Idle_13' },
    walk_forward: { clip: 'Walking', speed: 1.05 },
    walk_back: { clip: 'Walking', speed: -1.0 },
    step_back: { clip: 'Step_Back', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.45 },
    run: { clip: 'Running', speed: 1.25 },
    punch_light: { clip: 'Charged_Upward_Slash', startTime: 0.65, endTime: 1.5, speed: 1.65 },
    close_strike: {
      clip: 'Boxing_Guard_Right_Straight_Kick',
      fallbackModelPath: PULLOCK_MODEL_GLB,
      startTime: 0.28,
      endTime: 1.12,
      speed: 1.65,
    },
    punch_heavy: { clip: 'Spartan_Kick', startTime: 0.15, endTime: 1.18, speed: 1.5 },
    jump_attack: { clip: 'Spartan_Kick', startTime: 0.12, endTime: 1.22, speed: 1.38 },
    sweep: { clip: 'Leg_Sweep', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.25, endTime: 1.25, speed: 1.65 },
    combo_finisher: { clip: 'Dodge_and_Counter', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.05, endTime: 1.35, speed: 1.75 },
    special_strike: { clip: 'Charged_Spell_Cast', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.05, endTime: 1.45, speed: 1.75 },
    spell_cast: { clip: 'mage_soell_cast_1', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.65 },
    block: { clip: 'Block1', fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB },
    hit_head: {
      clip: 'Face_Punch_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.85,
      speed: 1.7,
    },
    hit_body: {
      clip: 'Slap_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.75,
      speed: 1.75,
    },
    dizzy_idle: { clip: 'Happy_Sway_Standing' },
    knockout: { clip: 'dying_backwards', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    taunt: { clip: 'Formal_Bow', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    victory: { clip: 'Bubble_Dance' },
    roastality: { clip: 'Bubble_Dance' },
  },
  stats: {
    maxHp: 105,
    maxRoastMeter: 100,
    walkForwardSpeed: 3.0,
    walkBackSpeed: 2.35,
    hurtboxWidth: 0.68,
    hurtboxHeight: 1.75,
  },
  passive: {
    name: 'SonuDaPoison Aura',
    description: 'Zoner / counter-bruiser with long Spartan Kick reach and Legal Notice energy wave.',
    superArmorOnHeavy: false,
    armorDamageMultiplier: 0.78,
  },
  moves: {
    light: {
      name: 'Button Spam',
      damage: 6,
      chipDamage: 1,
      startup: 0.12,
      active: 0.14,
      recovery: 0.25,
      range: 1.4,
      lungeDistance: 0.18,
      knockback: 0.75,
      hitStopMs: 38,
      meterGain: 18,
    },
    heavy: {
      name: 'Spartan Verdict',
      damage: 13,
      chipDamage: 3,
      startup: 0.2,
      active: 0.16,
      recovery: 0.31,
      range: 1.64,
      lungeDistance: 0.32,
      knockback: 1.65,
      hitStopMs: 54,
      meterGain: 28,
      hasSuperArmor: true,
    },
    special: {
      kind: 'projectile',
      name: 'Legal Notice',
      description: 'Slashes forward to launch a high-speed toxic energy notice across the arena.',
      meterCost: 50,
      damage: 18,
      chipDamage: 6,
      startup: 0.18,
      active: 0.22,
      recovery: 0.34,
      range: 1.45,
      lungeDistance: 0.12,
      knockback: 1.65,
      hitStopMs: 52,
      meterGain: 0,
      dashSpeed: 0,
      dashDuration: 0,
      unstoppable: false,
      hasSuperArmor: false,
      guardFatigueGain: 40,
    },
    spell: {
      kind: 'court_paper',
      name: 'Court Summons',
      description: 'Flings a slow-drifting legal summons that traps space and pressures guards.',
      meterCost: 35,
      damage: 10,
      chipDamage: 5,
      startup: 0.14,
      active: 0.2,
      recovery: 0.3,
      range: 1.4,
      lungeDistance: 0.08,
      knockback: 1.15,
      hitStopMs: 48,
      meterGain: 0,
    },
  },
  combos: [
    {
      id: 'padhy_toxic_tufan',
      name: 'Toxic Tufan',
      notation: 'J·J·K',
      tag: 'ZONING PUSHBACK',
      steps: [
        {
          input: 'light',
          anim: 'close_strike',
          animSpeed: 1.75,
          name: 'Spam Kick',
          damage: 7,
          chipDamage: 2,
          startup: 0.08,
          active: 0.13,
          recovery: 0.24,
          range: 1.48,
          lungeDistance: 0.22,
          knockback: 0.85,
          hitStopMs: 38,
          meterGain: 18,
        },
        {
          input: 'heavy',
          anim: 'punch_heavy',
          animSpeed: 1.65,
          name: 'Order Order Kick',
          damage: 13,
          chipDamage: 4,
          startup: 0.13,
          active: 0.16,
          recovery: 0.3,
          range: 1.68,
          lungeDistance: 0.3,
          knockback: 2.05,
          hitStopMs: 56,
          meterGain: 28,
        },
      ],
    },
    {
      id: 'padhy_tarikh_meeting',
      name: 'Tarikh Meeting',
      notation: 'J·K',
      tag: 'LAUNCH → CANCEL [L]',
      steps: [
        {
          input: 'heavy',
          anim: 'combo_finisher',
          animSpeed: 1.75,
          name: 'Adjourned Slash',
          damage: 12,
          chipDamage: 3,
          startup: 0.12,
          active: 0.15,
          recovery: 0.3,
          range: 1.54,
          lungeDistance: 0.2,
          knockback: 1.05,
          hitStopMs: 54,
          meterGain: 26,
          launchUp: true,
        },
      ],
    },
  ],
  roastality: {
    name: 'TAREEKH PE TAREEKH',
    headline: 'ROASTALITY — PEG BANEIDE SANGA!',
    triggerRange: 2.8,
    roastLines: [
      'ROASTALITY — PEG BANEIDE SANGA!',
      'TAREEKH PE TAREEKH — CASE DISMISSED, BHAI!',
      'BUTTON SPAM KARI JITI GALA RE — LAG THILA!',
      'SONUDAPOISON WINS — GOOD NET DIFF!',
    ],
  },
  palette: {
    accentHex: '#a855f7',
    rimColor: 0xc084fc,
  },
};

export const PULLOCK_CONFIG: FighterConfig = {
  id: 'pullock',
  name: 'Pullock',
  nickname: 'Pullock',
  displayName: 'PULLOCK',
  archetype: 'Chill Unpredictable Counter-Fighter',
  modelPath: assetUrl('assets/fighters/pullock/model.glb'),
  portraitUrl: assetUrl('assets/fighters/pullock/portrait.png'),
  targetHeight: 1.8,
  animations: {
    // Native planted fighting idle Idle_03; wavy walk/drink/arms-open from shared_moves
    idle: { clip: 'Idle_03' },
    walk_forward: { clip: 'Unsteady_Walk', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.05 },
    walk_back: { clip: 'Walking', speed: -0.95 },
    step_back: { clip: 'Step_Back', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.35 },
    run: { clip: 'Running', speed: 1.2 },
    punch_light: { clip: 'Elbow_Strike', startTime: 0.8, endTime: 1.75, speed: 1.75 },
    close_strike: { clip: 'Boxing_Guard_Right_Straight_Kick', startTime: 0.28, endTime: 1.12, speed: 1.55 },
    punch_heavy: { clip: 'Kung_Fu_Punch', startTime: 2.25, endTime: 3.25, speed: 1.85 },
    jump_attack: { clip: '_360_Power_Spin_Jump', startTime: 0.75, endTime: 2.05, speed: 1.5 },
    sweep: { clip: 'Leg_Sweep', fallbackModelPath: SHARED_MOVES_GLB, startTime: 0.25, endTime: 1.25, speed: 1.55 },
    combo_finisher: {
      clip: 'Jump_with_Arms_Open',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.1,
      endTime: 1.55,
      speed: 1.45,
      maxRootYDelta: 0.55,
    },
    special_strike: { clip: '_360_Power_Spin_Jump', startTime: 0.75, endTime: 2.05, speed: 1.5 },
    spell_cast: { clip: 'mage_soell_cast_1', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.45 },
    block: { clip: 'Block1', fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB },
    hit_head: {
      clip: 'Face_Punch_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.85,
      speed: 1.7,
    },
    hit_body: {
      clip: 'Slap_Reaction',
      fallbackModelPath: SHARED_MOVES_GLB,
      startTime: 0.05,
      endTime: 0.75,
      speed: 1.75,
    },
    dizzy_idle: {
      clip: 'Axe_Breathe_and_Look_Around',
      fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB,
    },
    knockout: { clip: 'dying_backwards', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.25 },
    taunt: { clip: 'Stand_and_Drink', fallbackModelPath: SHARED_MOVES_GLB, speed: 1.15 },
    victory: { clip: 'Dont_You_Dare' },
    roastality: { clip: 'Dont_You_Dare' },
  },
  stats: {
    maxHp: 100,
    maxRoastMeter: 100,
    walkForwardSpeed: 2.65,
    walkBackSpeed: 2.15,
    hurtboxWidth: 0.66,
    hurtboxHeight: 1.75,
  },
  passive: {
    name: 'Zero Stress Counter',
    description: 'Chill MBA counter-fighter with deceptive elbow strikes and heavy counter damage.',
    superArmorOnHeavy: true,
    armorDamageMultiplier: 0.72,
  },
  moves: {
    light: {
      name: 'Chill Elbow',
      damage: 6,
      chipDamage: 1,
      startup: 0.13,
      active: 0.14,
      recovery: 0.26,
      range: 1.38,
      lungeDistance: 0.18,
      knockback: 0.78,
      hitStopMs: 38,
      meterGain: 18,
    },
    heavy: {
      name: 'Kung Fu ROI',
      damage: 15,
      chipDamage: 3,
      startup: 0.24,
      active: 0.18,
      recovery: 0.35,
      range: 1.62,
      lungeDistance: 0.34,
      knockback: 1.55,
      hitStopMs: 55,
      meterGain: 30,
      hasSuperArmor: true,
    },
    special: {
      kind: 'spin_launcher',
      name: 'High Drift',
      description: 'Sprints in and unleashes a 360-degree Power Spin Jump that launches opponents skyward.',
      meterCost: 50,
      damage: 19,
      chipDamage: 6,
      startup: 0.15,
      active: 0.44,
      recovery: 0.6,
      range: 1.64,
      lungeDistance: 0,
      knockback: 1.85,
      hitStopMs: 58,
      meterGain: 0,
      dashSpeed: 7.2,
      dashDuration: 0.44,
      unstoppable: true,
      hasSuperArmor: true,
    },
    spell: {
      kind: 'bhanga_ladu',
      name: 'Bhanga Ladu',
      description: 'Lobs a glowing Bhanga Ladu in a rainbow arc that slows enemies for 3s.',
      meterCost: 35,
      damage: 12,
      chipDamage: 4,
      startup: 0.16,
      active: 0.2,
      recovery: 0.34,
      range: 1.4,
      lungeDistance: 0.05,
      knockback: 1.15,
      hitStopMs: 50,
      meterGain: 0,
    },
  },
  combos: [
    {
      id: 'pullock_slow_mo_chill',
      name: 'Slow-Motion Chill',
      notation: 'J·J·K',
      tag: 'ARMOR COUNTER',
      steps: [
        {
          input: 'light',
          anim: 'close_strike',
          animSpeed: 1.5,
          name: 'Half-Asleep Kick',
          damage: 7,
          chipDamage: 2,
          startup: 0.09,
          active: 0.13,
          recovery: 0.25,
          range: 1.46,
          lungeDistance: 0.22,
          knockback: 0.78,
          hitStopMs: 40,
          meterGain: 18,
        },
        {
          input: 'heavy',
          anim: 'punch_heavy',
          animSpeed: 1.75,
          name: 'Zero-Stress ROI',
          damage: 16,
          chipDamage: 4,
          startup: 0.15,
          active: 0.17,
          recovery: 0.32,
          range: 1.64,
          lungeDistance: 0.34,
          knockback: 1.55,
          hitStopMs: 58,
          meterGain: 30,
          hasSuperArmor: true,
        },
      ],
    },
    {
      id: 'pullock_ude_bina_wing',
      name: 'Ude Bina Wing',
      notation: 'J·K·K',
      tag: '360° AIR LAUNCHER',
      steps: [
        {
          input: 'heavy',
          anim: 'close_strike',
          animSpeed: 1.6,
          name: 'Dreamy Front Kick',
          damage: 8,
          chipDamage: 2,
          startup: 0.1,
          active: 0.14,
          recovery: 0.25,
          range: 1.5,
          lungeDistance: 0.24,
          knockback: 0.72,
          hitStopMs: 44,
          meterGain: 20,
        },
        {
          input: 'heavy',
          anim: 'combo_finisher',
          animSpeed: 1.45,
          name: '360° Fly Launch',
          damage: 14,
          chipDamage: 4,
          startup: 0.13,
          active: 0.2,
          recovery: 0.34,
          range: 1.64,
          lungeDistance: 0.28,
          knockback: 1.25,
          hitStopMs: 56,
          meterGain: 28,
          hasSuperArmor: true,
          launchUp: true,
          selfLaunchVy: 4.1,
        },
      ],
    },
  ],
  roastality: {
    name: 'CASE STUDY CLOSED',
    headline: 'ROASTALITY — BHAI CHILL KARA, PPT SUBMIT KARIBAKU ACHI!',
    triggerRange: 2.8,
    roastLines: [
      'ROASTALITY — BHAI CHILL KARA, PPT SUBMIT KARIBAKU ACHI!',
      'ZERO STRESS, 100% ROI — CASE STUDY CLOSED!',
      'WAIT... FIGHT CHALITHILA KI? I ZONED OUT, BHAI!',
      'MBA SYNERGY DELIVERED — HIGH DRIFT KNOCKOUT!',
    ],
  },
  palette: {
    accentHex: '#10b981',
    rimColor: 0x34d399,
  },
};

export const FIGHTERS: Record<string, FighterConfig> = {
  sidhant: SIDHANT_CONFIG,
  arijit: ARIJIT_CONFIG,
  aswini: ASWINI_CONFIG,
  padhy: PADHY_CONFIG,
  pullock: PULLOCK_CONFIG,
};

export const FIGHTER_ROSTER: FighterConfig[] = Object.values(FIGHTERS);

export interface FighterDisplayStats {
  hpPct: number;
  speedPct: number;
  powerPct: number;
}

export function getFighterDisplayStats(cfg: FighterConfig): FighterDisplayStats {
  const hpPct = Math.round(Math.min(100, Math.max(40, ((cfg.stats.maxHp - 75) / 45) * 100)));
  const speedScore = cfg.stats.walkForwardSpeed * 22 + (0.14 - cfg.moves.light.startup) * 260;
  const speedPct = Math.round(Math.min(100, Math.max(45, speedScore)));
  const powerScore = cfg.moves.heavy.damage * 4.3 + cfg.moves.special.damage * 1.65;
  const powerPct = Math.round(Math.min(100, Math.max(45, powerScore)));
  return { hpPct, speedPct, powerPct };
}

export function getFighterConfig(id: string): FighterConfig {
  const cfg = FIGHTERS[id];
  if (!cfg) {
    throw new Error(`Unknown fighter config: ${id}`);
  }
  return cfg;
}
