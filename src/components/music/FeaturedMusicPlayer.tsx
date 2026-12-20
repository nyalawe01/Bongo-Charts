"use client";

import React from "react";
import { useFeaturedMusic } from "./FeaturedMusicProvider";

export function FeaturedMusicPlayer() {
  const ctx = useFeaturedMusic();
  if (!ctx || !ctx.track) return null;

  const { track, audio, isResolving, togglePlay, toggleMute } = ctx;
  const pct =
    audio.duration > 0 ? Math.min(100, (audio.currentTime / audio.duration) * 100) : 0;
  const hasPreview = Boolean(track.previewUrl);

  return (
    <aside
      className="fmp-bar"
      aria-label="Official Music Preview Player"
    >
      <div className="fmp-progress-track" aria-hidden="true">
        <div className="fmp-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="fmp-inner">
        <div className="fmp-art-wrap">
          {track.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.title} className="fmp-art" />
          ) : (
            <div className="fmp-art fmp-art-fallback">♪</div>
          )}
        </div>

        <div className="fmp-meta">
          <div className="fmp-kicker">
            {track.isCurrentNumberOne ? "#1 IN TANZANIA" : track.chartName || "FEATURED"}
            {" · "}
            {hasPreview ? "30s Apple Music Preview" : isResolving ? "Finding preview..." : "Preview unavailable"}
          </div>
          <div className="fmp-title">{track.title}</div>
          <div className="fmp-artist">{track.artistName}</div>
        </div>

        <div className="fmp-controls">
          <button
            type="button"
            className="fmp-play-btn"
            onClick={() => void togglePlay()}
            disabled={!hasPreview || isResolving}
            aria-label={audio.isPlaying ? "Pause preview" : "Play preview"}
            title={hasPreview ? (audio.isPlaying ? "Pause" : "Play 30s Preview") : "No preview available"}
          >
            {audio.isPlaying ? "❚❚" : "▶"}
          </button>

          <button
            type="button"
            className="fmp-mute-btn"
            onClick={toggleMute}
            aria-label={audio.isMuted ? "Unmute audio" : "Mute audio"}
            title={audio.isMuted ? "Unmute" : "Mute"}
          >
            {audio.isMuted ? "🔇" : "🔊"}
          </button>

          {track.providerUrl && (
            <a
              href={track.providerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="fmp-apple-link"
              aria-label={`Listen to ${track.title} on Apple Music`}
            >
              Apple Music ↗
            </a>
          )}
        </div>
      </div>
    </aside>
  );
}
