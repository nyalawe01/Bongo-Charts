"use client";

export interface AudioStateSnapshot {
  isPlaying: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
}

type Listener = (snap: AudioStateSnapshot) => void;

const MAX_PREVIEW_SECONDS = 30;

export class AudioController {
  private audio: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private fadeTimer: number | null = null;
  private listeners = new Set<Listener>();
  private state: AudioStateSnapshot = {
    isPlaying: false,
    isMuted: false,
    currentTime: 0,
    duration: MAX_PREVIEW_SECONDS,
    error: null,
  };

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.audio) {
      const el = new Audio();
      el.preload = "none";
      el.crossOrigin = "anonymous";
      el.addEventListener("timeupdate", () => {
        const cap = Math.min(el.duration || MAX_PREVIEW_SECONDS, MAX_PREVIEW_SECONDS);
        if (el.currentTime >= cap) {
          this.stop();
          return;
        }
        this.update({ currentTime: el.currentTime, duration: cap });
      });
      el.addEventListener("ended", () => {
        this.update({ isPlaying: false, currentTime: 0 });
      });
      el.addEventListener("pause", () => {
        this.update({ isPlaying: false });
      });
      el.addEventListener("play", () => {
        this.update({ isPlaying: true, error: null });
      });
      el.addEventListener("error", () => {
        this.update({ isPlaying: false, error: "Preview unavailable" });
      });
      this.audio = el;
    }
    return this.audio;
  }

  private update(patch: Partial<AudioStateSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private clearFade() {
    if (this.fadeTimer != null && typeof window !== "undefined") {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeTo(targetVol: number, durationMs: number, onDone?: () => void) {
    const el = this.audio;
    if (!el || typeof window === "undefined") {
      onDone?.();
      return;
    }
    this.clearFade();
    const startVol = el.volume;
    const steps = 10;
    const stepMs = Math.max(15, Math.floor(durationMs / steps));
    let step = 0;
    this.fadeTimer = window.setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
      if (ratio >= 1) {
        this.clearFade();
        onDone?.();
      }
    }, stepMs);
  }

  async playUrl(url: string): Promise<boolean> {
    const el = this.ensureAudio();
    if (!el) return false;

    if (this.currentUrl === url && !el.paused) {
      return true;
    }

    this.clearFade();
    el.pause();
    this.currentUrl = url;
    el.src = url;
    el.currentTime = 0;
    el.muted = this.state.isMuted;
    el.volume = 0.05;

    try {
      await el.play();
      this.fadeTo(this.state.isMuted ? 0 : 0.85, 350);
      return true;
    } catch {
      this.update({ isPlaying: false, error: "Tap Play to enable audio" });
      return false;
    }
  }

  pause() {
    const el = this.audio;
    if (!el) return;
    this.fadeTo(0, 180, () => {
      el.pause();
      this.update({ isPlaying: false });
    });
  }

  stop() {
    const el = this.audio;
    if (!el) return;
    this.clearFade();
    el.pause();
    el.currentTime = 0;
    this.update({ isPlaying: false, currentTime: 0 });
  }

  setMuted(muted: boolean) {
    const el = this.audio;
    if (el) {
      el.muted = muted;
      el.volume = muted ? 0 : 0.85;
    }
    this.update({ isMuted: muted });
  }

  destroy() {
    this.stop();
    if (this.audio) {
      this.audio.src = "";
      this.audio = null;
    }
    this.listeners.clear();
  }
}
