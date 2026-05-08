export interface TargetSelector {
  css?: string;
  elements?: string[];
  objects?: Record<string, unknown>[];
}

export interface TweenValue {
  value: number | string;
  unit?: string;
}

export interface EasingOptions {
  easing?: string;
  duration?: number;
}

export interface Keyframe {
  [property: string]: number | string | TweenValue;
}

export interface AnimationOptions {
  targets: TargetSelector;
  to?: Record<string, number | string | TweenValue>;
  from?: Record<string, number | string | TweenValue>;
  keyframes?: Keyframe[];
  delay?: number | number[];
  duration?: number | number[];
  ease?: string | string[];
  loop?: boolean | number;
  loopDelay?: number;
  alternate?: boolean;
  reversed?: boolean;
  autoplay?: boolean;
  frameRate?: number;
  playbackRate?: number;
  playbackEase?: string;
  persist?: boolean;
  modifiers?: Record<string, (value: number) => number>;
  composition?: string;
  unit?: string;
  onBegin?: () => void;
  onComplete?: () => void;
  onUpdate?: () => void;
  onLoop?: () => void;
  onPause?: () => void;
}

export interface TimerOptions {
  delay?: number;
  duration?: number;
  loop?: boolean | number;
  loopDelay?: number;
  alternate?: boolean;
  reversed?: boolean;
  autoplay?: boolean;
  frameRate?: number;
  playbackRate?: number;
}

export interface TimelineOptions extends TimerOptions {
  defaults?: TimerOptions;
}

export interface StaggerOptions {
  start?: number | number[];
  from?: number | "first" | "last" | "center";
  reversed?: boolean;
  ease?: string;
  grid?: number[];
  axis?: "x" | "y" | null;
  modifier?: (value: number) => number;
  use?: "offset" | "index";
  total?: boolean;
}

export interface ScrambleTextOptions {
  text?: string;
  chars?: string;
  override?: string;
  ease?: string;
  cursor?: string;
  revealRate?: number;
  revealDelay?: number;
  settleRate?: number;
  settleDuration?: number;
  delay?: number;
  duration?: number;
  perturbation?: number;
  from?: number | "first" | "last";
  reversed?: boolean;
  seed?: number;
}

export interface DraggableOptions {
  x?: boolean | { min?: number; max?: number; snap?: number[] };
  y?: boolean | { min?: number; max?: number; snap?: number[] };
  snap?: number[];
  modifier?: (value: number) => number;
  mapTo?: { x?: string; y?: string };
  trigger?: string;
  container?: string;
  containerPadding?: number;
  containerFriction?: number;
  releaseContainerFriction?: number;
  releaseMass?: number;
  releaseStiffness?: number;
  releaseDamping?: number;
  velocityMultiplier?: number;
  minVelocity?: number;
  maxVelocity?: number;
  releaseEase?: string;
  dragSpeed?: number;
  dragThreshold?: number;
  scrollThreshold?: number;
  scrollSpeed?: number;
  cursor?: string;
}

export interface LayoutOptions {
  children?: string;
  delay?: number | number[];
  duration?: number | number[];
  ease?: string | string[];
  properties?: string[];
  enterFrom?: Record<string, number | string>;
  leaveTo?: Record<string, number | string>;
  swapAt?: number;
}
