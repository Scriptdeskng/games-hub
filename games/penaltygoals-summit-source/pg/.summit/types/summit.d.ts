// Summit public script API.
//
// This file is the contract between Summit and games. Everything declared here is PUBLIC: it keeps working across
// Summit updates. If it ever has to change, the old way first logs a warning (summit.deprecate) for at least two
// releases before it is removed, and CHANGELOG.md says so. Anything on `summit` that is NOT in this file
// (names starting with _, handlersMap, gameStage, …) is internal and may change without notice.
//
// Editors such as VS Code read this file for autocomplete: Summit copies it to <project>/.summit/types/ and adds a
// jsconfig.json, then in scripts/main.js write
//     /** @param {Summit} summit */
//     export default function main(summit) { ... }

declare global {
  /** The object a game's main(summit) receives. */
  interface Summit {
    /** project.json as loaded. Read it; change it only through the editor. */
    readonly project: SummitProject;
    /** Stage size in design pixels (project.json resolution). */
    readonly W: number; readonly H: number;
    /** The screen shown now. */
    readonly current: SummitScene | null;
    /** Is a popup open? */
    readonly anyPopup: boolean;
    /** Game speed: 1 normal, 0 frozen. Feel's freeze frame and slow motion set it; multiply your dt by it. */
    timeScale: number;

    // ---- scenes
    /** Show a screen (scene of kind "screen"). Returns it. */
    go(name: string, params?: Record<string, unknown>): SummitScene;
    /** Build a screen without showing it (to keep references early). */
    build(name: string): SummitScene;
    screen(name: string): SummitScene | undefined;
    overlay(name: string): SummitScene | undefined;
    /** Open a popup with its own {{values}}. build(p) runs before it appears; calls: handlers for this popup only. */
    popup(name: string, params?: Record<string, unknown>, opts?: { build?: (p: SummitScene) => void; calls?: Record<string, SummitHandler>; onClose?: (p: SummitScene) => void }): SummitScene;
    closePopups(): void;
    /** Make a scene object from code, inside `parent` (an element of `scene`). */
    node(def: SummitObject, parent: HTMLElement, scene?: SummitScene): HTMLElement;

    // ---- values and taps
    /** Fill {{key}} placeholders in every scene. */
    set(values: Record<string, unknown>): this;
    set(key: string, value: unknown): this;
    /** Functions for "onTap": "call:<name>". */
    handle(handlers: Record<string, SummitHandler>): this;
    /** Switch a toggle of a layout preset scene. */
    setToggle(scene: SummitScene, id: string, on: boolean, animate?: boolean): void;
    setStar(scene: SummitScene, id: string, full: boolean): void;

    // ---- positions and assets
    /** URL of a project file ('assets/ui/a.png' → the real URL in this build). */
    asset(path: string): string;
    /** Centre of an element in stage pixels. */
    stagePos(el: Element): { x: number; y: number };
    /** Screen (client) pixels → stage pixels. */
    toStage(clientX: number, clientY: number): { x: number; y: number };
    /** Fly n copies of a picture from one element to another (coins to a counter). */
    fly(src: string, from: Element, to: Element, n?: number, opts?: { size?: number; layer?: HTMLElement; onLand?: (i: number) => void; onDone?: () => void }): void;
    /** A picture with another palette (project.json palettes). */
    recolor(src: string, palette: string | { map: Record<string, string>; tolerance?: number }): Promise<string>;
    setPalette(img: HTMLImageElement, palette: string | null, src?: string): void;

    // ---- services
    readonly save: SummitSave;
    readonly audio: SummitAudio;
    /** Levels (0.20), when the game has levels.json. */
    levels?: { readonly count: number; readonly current: number; readonly playing: boolean; readonly unlocked: number;
      start(n: number): void; next(): void; restart(): void; win(): void; lose(): void; select(): void; stars(n: number): number; best(n: number): number | undefined };
    onLevelWin?: (level: number, stars: number) => void;
    onLevelLose?: (level: number) => void;
    /** Colours (0.19): the active palette (Project Settings → Colours). hex('@primary') → '#3b82f6'. */
    colors: { readonly tokens: Record<string, string>; hex(value: string): string; resolve<T>(value: T): T };
    /** Particle effects (0.18), when the game uses them: Project Settings → Effects, fx:<name> actions, the Particles block. */
    particles?: {
      /** Play an effect by name (or a definition). at: an object to play on (followed while it moves). */
      play(effect: string | object, opts?: { at?: Element; x?: number; y?: number; scale?: number; color?: string; layer?: 'game' | 'top'; loop?: boolean }): { stop(): void; kill(): void; readonly done: boolean } | null;
      /** Add or replace an effect. */
      define(name: string, effect: object): unknown;
      /** Stop looping effects (all, or the ones on an object); live particles finish. */
      stop(at?: Element): void;
      /** Remove every particle now. */
      clear(): void;
      readonly count: number;
      readonly effects: Record<string, object>;
    };
    /** Play a feel from Project Settings → Feel. */
    feel(name: string, el?: Element | null, opts?: { intensity?: number; [k: string]: unknown }): Promise<void> | void;
    readonly motion: SummitMotion;
    readonly branding: { done: Promise<void> };
    /** Quick tweens on elements: pop, shake, bob, breathe, spin, sparkles, popIn, dropIn, slideIn, countUp, floatText. */
    readonly fx: Record<string, (...args: any[]) => any>;
    vibrate(pattern: number | number[]): void;

    // ---- portals (all of these are safe to call on any build: with no portal they do nothing)
    readonly portal: { init(): void; loadingProgress(p: number): void; loadingFinished(): void; gameplayStart(): void; gameplayStop(): void;
      levelStart(level?: number): void; levelComplete(level?: number, score?: number): void; submitScore(score: number): void; livesChanged(lives: number): void };
    readonly portalkit: { whenReady(fn: () => void): void; reportProgress(score: number): void; gameOver(score: number): void; playAgain(fn: () => void): void;
      onPause(fn: () => void): void; onResume(fn: () => void): void; [k: string]: unknown };
    readonly vuma: { score: unknown | null; livesConfig: unknown | null };
    /** Stake Engine RGS client (Stake builds). */
    readonly Stake: new (opts?: Record<string, unknown>) => unknown;

    // ---- dev console (they do nothing unless the build has the dev console)
    watch(name: string, get: () => unknown): this;
    command(name: string, fn: (...args: string[]) => unknown, help?: string): this;

    /** Log a one-time warning that `what` is old and will be removed (for kit and plug-in authors). */
    deprecate(what: string, instead: string, removedIn?: string): void;
  }

  type SummitHandler = (scene: SummitScene, node: HTMLElement) => void;

  interface SummitScene {
    readonly name: string;
    readonly root: HTMLElement;
    /** This scene's own {{values}} (popups get them from summit.popup's params). */
    readonly data: Record<string, unknown>;
    /** An object's element by id. */
    find(id: string): SummitElement;
    set(values: Record<string, unknown>): this;
    set(key: string, value: unknown): this;
    show(id: string, on?: boolean): void;
    text(id: string, text: string, sub?: string): void;
    on(id: string, fn: (e: Event) => void): void;
    /** Popups only: close it. */
    close?(): void;
  }

  /** An object's element. Sprites are <img> (src); anim objects have .anim; tilemaps .tilemap; 3D worlds .world. */
  type SummitElement = HTMLElement & { src?: string; anim?: SummitAnim; tilemap?: any; world?: any };

  interface SummitAnim {
    readonly ready: Promise<void>;
    play(tag: string, opts?: { loop?: boolean; restart?: boolean; onEnd?: () => void }): void;
    load(src: string): Promise<void>;
    speed: number; flipX: boolean;
    onFrame(fn: (frame: number, tag: string) => void): void;
  }

  interface SummitSave { data: Record<string, any>; write(): void; reset(): void; }
  interface SummitAudio { play(key: string, opts?: { rate?: number; vol?: number; delay?: number }): void; music(name: string): void; setMusicOn(on: boolean): void;
    setMusicRate(rate: number): void; duck(seconds?: number): void; }
  interface SummitMotion { play(name: string, params?: Record<string, unknown>, opts?: Record<string, unknown>): Promise<string> & { skip(): void; stop(): void; pause(): void; resume(): void; seek(t: number): void; onMarker(name: string, fn: () => void): unknown };
    has(name: string): boolean; stopAll(scene?: SummitScene): void; skipAll(): void; on(event: string, names: string | string[]): unknown; emit(event: string, data?: unknown): void; }

  /** One object in a scene file (see the README for every key). */
  interface SummitObject { type?: string; id?: string; x?: number; y?: number; w?: number; h?: number; children?: SummitObject[]; [key: string]: unknown }
  interface SummitProject { summit: number; id: string; name: string; version?: string; resolution: [number, number]; startScene: string; [key: string]: unknown }
}
export {};
