"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export interface IntroChartEntry {
  rank: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  movement?: string;
}

export interface IntroSceneProps {
  chartTitle: string;
  entries: IntroChartEntry[];
  onComplete: () => void;
  onSkip: () => void;
  onEnableSound?: () => void;
  soundEnabled?: boolean;
  hasPreview?: boolean;
}

function createScreenTexture(
  chartTitle: string,
  entries: IntroChartEntry[],
  coverImg: HTMLImageElement | null
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 800;
  const ctx = canvas.getContext("2d")!;

  // Background
  ctx.fillStyle = "#f4f7fd";
  ctx.fillRect(0, 0, 1280, 800);

  // Top Header Bar (Cobalt -> Indigo gradient + Lime border)
  const grad = ctx.createLinearGradient(0, 0, 1280, 0);
  grad.addColorStop(0, "#1f06ac");
  grad.addColorStop(1, "#0f42c0");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 96);

  ctx.fillStyle = "#e3ef4f";
  ctx.fillRect(0, 92, 1280, 5);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 32px Helvetica, Arial, sans-serif";
  ctx.fillText("BONGO CHARTS", 44, 58);

  ctx.fillStyle = "#e3ef4f";
  ctx.font = "700 20px Helvetica, Arial, sans-serif";
  ctx.fillText(chartTitle.toUpperCase(), 320, 56);

  const no1 = entries[0];

  // Featured #1 Banner
  ctx.fillStyle = "#0f42c0";
  ctx.fillRect(44, 124, 1192, 230);
  ctx.fillStyle = "#e3ef4f";
  ctx.fillRect(44, 124, 8, 230);

  // #1 Artwork
  if (coverImg) {
    ctx.drawImage(coverImg, 78, 148, 182, 182);
  } else {
    ctx.fillStyle = "#1f06ac";
    ctx.fillRect(78, 148, 182, 182);
    ctx.fillStyle = "#e3ef4f";
    ctx.font = "800 64px Helvetica, Arial, sans-serif";
    ctx.fillText("#1", 128, 260);
  }

  // #1 Metadata
  ctx.fillStyle = "#e3ef4f";
  ctx.font = "700 18px Helvetica, Arial, sans-serif";
  ctx.fillText("CURRENT NO. 1 IN TANZANIA", 290, 182);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 46px Helvetica, Arial, sans-serif";
  const mainTitle = (no1?.title || "Bongo Top 50").slice(0, 28);
  ctx.fillText(mainTitle, 290, 244);

  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = "500 26px Helvetica, Arial, sans-serif";
  const mainArtist = (no1?.artist || "Tanzania Official Charts").slice(0, 38);
  ctx.fillText(mainArtist, 290, 290);

  ctx.fillStyle = "#e3ef4f";
  ctx.fillRect(290, 308, 110, 28);
  ctx.fillStyle = "#1f06ac";
  ctx.font = "800 15px Helvetica, Arial, sans-serif";
  ctx.fillText("RANK #1", 312, 327);

  // Top 2-5 Rows
  const list = entries.slice(1, 5);
  list.forEach((item, idx) => {
    const y = 380 + idx * 96;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(44, y, 1192, 82);

    ctx.fillStyle = "#1f06ac";
    ctx.font = "800 32px Helvetica, Arial, sans-serif";
    ctx.fillText(String(item.rank), 72, y + 52);

    ctx.fillStyle = "#000000";
    ctx.font = "700 24px Helvetica, Arial, sans-serif";
    ctx.fillText(item.title.slice(0, 42), 144, y + 38);

    ctx.fillStyle = "#3b4661";
    ctx.font = "500 18px Helvetica, Arial, sans-serif";
    ctx.fillText(item.artist.slice(0, 50), 144, y + 66);

    ctx.fillStyle = "#5882e8";
    ctx.font = "700 18px Helvetica, Arial, sans-serif";
    ctx.fillText(item.movement || "→", 1160, y + 50);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildMacBook(screenTexture: THREE.CanvasTexture) {
  const group = new THREE.Group();

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xb8bec8,
    metalness: 0.86,
    roughness: 0.26,
  });

  const darkDeckMat = new THREE.MeshStandardMaterial({
    color: 0x16181f,
    metalness: 0.3,
    roughness: 0.65,
  });

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c10,
    metalness: 0.4,
    roughness: 0.2,
  });

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTexture,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: screenTexture,
    emissiveIntensity: 0.15,
    roughness: 0.12,
    metalness: 0.05,
  });

  // Base chassis
  const baseGeo = new THREE.BoxGeometry(3.2, 0.1, 2.2);
  const base = new THREE.Mesh(baseGeo, aluminumMat);
  base.position.set(0, 0, 0);
  group.add(base);

  // Recessed keyboard deck
  const kbDeck = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.015, 1.05), darkDeckMat);
  kbDeck.position.set(0, 0.052, -0.25);
  group.add(kbDeck);

  // Keycap rows
  const keyGeo = new THREE.BoxGeometry(0.16, 0.016, 0.14);
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2028,
    roughness: 0.55,
    metalness: 0.2,
  });
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 13; col++) {
      const key = new THREE.Mesh(keyGeo, keyMat);
      key.position.set(-1.14 + col * 0.19, 0.062, -0.64 + row * 0.19);
      group.add(key);
    }
  }

  // Trackpad
  const trackpad = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.012, 0.66),
    new THREE.MeshStandardMaterial({ color: 0xa2a9b5, metalness: 0.78, roughness: 0.22 })
  );
  trackpad.position.set(0, 0.051, 0.65);
  group.add(trackpad);

  // Hinge
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 2.4, 24),
    darkDeckMat
  );
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 0.06, -1.07);
  group.add(hinge);

  // Lid pivot
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.06, -1.08);
  lidPivot.rotation.x = -0.18; // ~100 deg open angle

  const lidBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.08, 0.06), aluminumMat);
  lidBack.position.set(0, 1.04, -0.03);
  lidPivot.add(lidBack);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(3.14, 2.02, 0.015), bezelMat);
  bezel.position.set(0, 1.04, 0.005);
  lidPivot.add(bezel);

  const display = new THREE.Mesh(new THREE.PlaneGeometry(2.96, 1.85), screenMat);
  display.position.set(0, 1.04, 0.016);
  lidPivot.add(display);

  group.add(lidPivot);

  return { group, screenMat };
}

export default function IntroScene({
  chartTitle,
  entries,
  onComplete,
  onSkip,
  onEnableSound,
  soundEnabled,
  hasPreview,
}: IntroSceneProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [sceneLabel, setSceneLabel] = useState("SCROLL TO ENTER BONGO CHARTS");
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const host = canvasHostRef.current;
    const trigger = triggerRef.current;
    if (!host || !trigger) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060f);

    const camera = new THREE.PerspectiveCamera(
      isMobile ? 48 : 38,
      window.innerWidth / window.innerHeight,
      0.1,
      50
    );
    camera.position.set(0, 6.2, 0.45);
    camera.lookAt(0, 0.2, 0);

    // Studio Lighting Rig
    const ambient = new THREE.AmbientLight(0x1f06ac, 0.05);
    scene.add(ambient);

    const cobaltRim = new THREE.PointLight(0x0f42c0, 0.1, 18);
    cobaltRim.position.set(-4.5, 4.5, -2.5);
    scene.add(cobaltRim);

    const skyKey = new THREE.DirectionalLight(0x5882e8, 0.08);
    skyKey.position.set(3.5, 6.5, 4.0);
    scene.add(skyKey);

    const topSpot = new THREE.SpotLight(0xffffff, 0.05, 22, Math.PI / 4, 0.6);
    topSpot.position.set(0, 8, 1.5);
    scene.add(topSpot);

    // Build screen texture & MacBook
    let screenTex = createScreenTexture(chartTitle, entries, null);
    const { group: macbook, screenMat } = buildMacBook(screenTex);
    scene.add(macbook);

    // Load real #1 cover art asynchronously into CanvasTexture
    const firstArt = entries[0]?.artworkUrl;
    if (firstArt) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const nextTex = createScreenTexture(chartTitle, entries, img);
        screenMat.map = nextTex;
        screenMat.emissiveMap = nextTex;
        screenMat.needsUpdate = true;
        screenTex.dispose();
        screenTex = nextTex;
      };
      img.src = firstArt;
    }

    // Scene 1: Smooth studio wake-up animation on mount
    gsap.to(ambient, { intensity: 0.45, duration: 1.6, ease: "power2.out" });
    gsap.to(cobaltRim, { intensity: 3.2, duration: 1.8, ease: "power2.out" });
    gsap.to(skyKey, { intensity: 1.35, duration: 1.8, ease: "power2.out" });
    gsap.to(topSpot, { intensity: 2.0, duration: 2.0, ease: "power2.out" });

    // 5-Scene ScrollTrigger Timeline
    const targetLook = { x: 0, y: 0.2, z: 0 };
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.85,
        onUpdate: (self) => {
          const p = self.progress;
          if (p < 0.2) setSceneLabel("01 · BONGO CHARTS STUDIO");
          else if (p < 0.42) setSceneLabel("02 · TOP-DOWN REVEAL");
          else if (p < 0.68) setSceneLabel("03 · ROTATING TO DISPLAY");
          else if (p < 0.86) setSceneLabel("04 · TANZANIA'S NO. 1 CHART");
          else setSceneLabel("05 · ENTERING BONGO CHARTS");

          if (p >= 0.985) {
            onComplete();
          }
        },
      },
    });

    // Scene 2 -> 3: Top-down to front-facing arc
    tl.to(
      camera.position,
      { x: 0, y: 4.8, z: 1.2, duration: 0.25, ease: "none" },
      0
    )
      .to(
        camera.position,
        { x: 0, y: 1.4, z: isMobile ? 4.4 : 3.45, duration: 0.35, ease: "power1.inOut" },
        0.25
      )
      .to(targetLook, { x: 0, y: 1.04, z: -1.02, duration: 0.35, ease: "power1.inOut" }, 0.25)
      .to(screenMat, { emissiveIntensity: 0.95, duration: 0.3, ease: "power1.out" }, 0.35)
      // Scene 4 -> 5: Zoom into the MacBook display until it fills the viewport
      .to(
        camera.position,
        { x: 0, y: 1.04, z: isMobile ? 1.55 : 0.72, duration: 0.32, ease: "power2.in" },
        0.65
      )
      .to(host, { opacity: 0, duration: 0.12, ease: "power1.in" }, 0.88);

    let rafId = 0;
    const renderLoop = () => {
      rafId = window.requestAnimationFrame(renderLoop);
      camera.lookAt(targetLook.x, targetLook.y, targetLook.z);
      renderer.render(scene, camera);
    };
    renderLoop();

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.fov = w < 768 ? 48 : 38;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(rafId);
      tl.scrollTrigger?.kill();
      tl.kill();
      screenTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [chartTitle, entries, onComplete]);

  if (webglFailed) {
    return (
      <div className="ci-fallback">
        <div className="ci-fallback-inner">
          <img src="/images/bongo-charts-logo-white.png" alt="Bongo Charts" className="ci-logo" />
          <h1>Tanzania&apos;s Official Music Charts</h1>
          {entries[0] && (
            <p>
              Current No. 1: <strong>{entries[0].title}</strong> — {entries[0].artist}
            </p>
          )}
          <button type="button" className="btn-primary" onClick={onSkip}>
            Enter Bongo Charts →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={triggerRef} className="ci-scroll-track">
      <div className="ci-sticky-stage">
        <div ref={canvasHostRef} className="ci-canvas-host" />

        <div className="ci-hud-top">
          <img
            src="/images/bongo-charts-logo-white.png"
            alt="Bongo Charts"
            className="ci-logo"
          />
          <div className="ci-hud-actions">
            {onEnableSound && hasPreview && (
              <button
                type="button"
                className="ci-sound-btn"
                onClick={onEnableSound}
              >
                {soundEnabled ? "🔊 Playing #1" : "▶ Play #1 Preview"}
              </button>
            )}
            <button type="button" className="ci-skip-btn" onClick={onSkip}>
              Skip Intro →
            </button>
          </div>
        </div>

        <div className="ci-hud-bottom">
          <span className="ci-scene-label">{sceneLabel}</span>
          <span className="ci-scroll-cue">Scroll ↓</span>
        </div>
      </div>
    </div>
  );
}
