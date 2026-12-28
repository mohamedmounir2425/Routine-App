// Sound cue hooks for «مِرسى» — OFF by default.
// Batch 3 will register the lightweight Web Audio synthesizer via registerMarsaSoundHandler.

export type MarsaSoundCue =
  | 'ticketTear'
  | 'duelPick'
  | 'stampPress'
  | 'restEnd';

export type MarsaSoundHandler = (cue: MarsaSoundCue) => void;

let activeHandler: MarsaSoundHandler | null = null;

export function registerMarsaSoundHandler(handler: MarsaSoundHandler | null): void {
  activeHandler = handler;
}

export function playMarsaCue(cue: MarsaSoundCue, soundEnabled: boolean): void {
  if (!soundEnabled || !activeHandler) return;
  try {
    activeHandler(cue);
  } catch {
    // Never interrupt calm UX if audio playback fails
  }
}
