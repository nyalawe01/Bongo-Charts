"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AudioController, type AudioStateSnapshot } from "./AudioController";

export interface FeaturedMusicTrack {
  id: string;
  title: string;
  artistName: string;
  artworkUrl: string | null;
  chartPosition?: number;
  chartName?: string;
  isCurrentNumberOne?: boolean;
  previewUrl?: string | null;
  provider?: "apple_music" | "spotify";
  providerUrl?: string | null;
  previewDurationMs?: number;
}

interface FeaturedMusicContextValue {
  track: FeaturedMusicTrack | null;
  audio: AudioStateSnapshot;
  isResolving: boolean;
  soundEnabled: boolean;
  selectTrack: (track: FeaturedMusicTrack, autoTransition?: boolean) => void;
  togglePlay: () => Promise<void>;
  toggleMute: () => void;
  enableAndPlay: () => Promise<void>;
}

const FeaturedMusicContext = createContext<FeaturedMusicContextValue | null>(null);

export function useFeaturedMusic() {
  return useContext(FeaturedMusicContext);
}

export function FeaturedMusicProvider({
  initialTrack,
  children,
}: {
  initialTrack: FeaturedMusicTrack | null;
  children: React.ReactNode;
}) {
  const controllerRef = useRef<AudioController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new AudioController();
  }

  const [track, setTrack] = useState<FeaturedMusicTrack | null>(initialTrack);
  const [isResolving, setIsResolving] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audio, setAudio] = useState<AudioStateSnapshot>({
    isPlaying: false,
    isMuted: false,
    currentTime: 0,
    duration: 30,
    error: null,
  });

  const resolvedCache = useRef(new Map<string, Partial<FeaturedMusicTrack>>());
  const activeReqId = useRef(0);

  useEffect(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const unsub = ctrl.subscribe(setAudio);
    return () => {
      unsub();
      ctrl.destroy();
    };
  }, []);

  const resolvePreview = useCallback(async (target: FeaturedMusicTrack): Promise<FeaturedMusicTrack> => {
    const cacheKey = `${target.title}::${target.artistName}`;
    const cached = resolvedCache.current.get(cacheKey);
    if (cached) {
      return { ...target, ...cached };
    }
    if (target.previewUrl) return target;

    setIsResolving(true);
    try {
      const qs = new URLSearchParams({
        title: target.title,
        artist: target.artistName,
      });
      const res = await fetch(`/api/music/preview?${qs.toString()}`);
      if (!res.ok) return target;
      const data = await res.json();
      if (data?.found && data.previewUrl) {
        const patch: Partial<FeaturedMusicTrack> = {
          previewUrl: data.previewUrl,
          provider: data.provider || "apple_music",
          providerUrl: data.providerUrl || null,
          previewDurationMs: data.previewDurationMs || 30000,
          artworkUrl: target.artworkUrl || data.artworkUrl || null,
        };
        resolvedCache.current.set(cacheKey, patch);
        return { ...target, ...patch };
      }
      resolvedCache.current.set(cacheKey, { previewUrl: null });
      return { ...target, previewUrl: null };
    } catch {
      return { ...target, previewUrl: null };
    } finally {
      setIsResolving(false);
    }
  }, []);

  // Pre-resolve initial #1 track metadata (without autoplaying audio!)
  useEffect(() => {
    if (!initialTrack) return;
    let mounted = true;
    resolvePreview(initialTrack).then((resolved) => {
      if (mounted) setTrack(resolved);
    });
    return () => {
      mounted = false;
    };
  }, [initialTrack, resolvePreview]);

  const selectTrack = useCallback(
    (next: FeaturedMusicTrack, autoTransition = true) => {
      const reqId = ++activeReqId.current;
      setTrack(next);
      resolvePreview(next).then((resolved) => {
        if (reqId !== activeReqId.current) return;
        setTrack(resolved);
        const ctrl = controllerRef.current;
        if (!ctrl) return;

        if (!autoTransition || !soundEnabled || audio.isMuted) {
          return;
        }
        if (resolved.previewUrl) {
          void ctrl.playUrl(resolved.previewUrl);
        } else {
          // Never keep playing previous slide's song when next slide has no preview
          ctrl.stop();
        }
      });
    },
    [audio.isMuted, resolvePreview, soundEnabled]
  );

  const enableAndPlay = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !track) return;
    setSoundEnabled(true);
    ctrl.setMuted(false);
    const resolved = track.previewUrl ? track : await resolvePreview(track);
    setTrack(resolved);
    if (resolved.previewUrl) {
      await ctrl.playUrl(resolved.previewUrl);
    }
  }, [resolvePreview, track]);

  const togglePlay = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !track) return;
    if (audio.isPlaying) {
      ctrl.pause();
      setSoundEnabled(false);
      return;
    }
    await enableAndPlay();
  }, [audio.isPlaying, enableAndPlay, track]);

  const toggleMute = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setMuted(!audio.isMuted);
  }, [audio.isMuted]);

  return (
    <FeaturedMusicContext.Provider
      value={{
        track,
        audio,
        isResolving,
        soundEnabled,
        selectTrack,
        togglePlay,
        toggleMute,
        enableAndPlay,
      }}
    >
      {children}
    </FeaturedMusicContext.Provider>
  );
}
