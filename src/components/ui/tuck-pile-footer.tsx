"use client"

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react"

/**
 * TuckPileFooter
 *
 * A dark closing footer with one physical idea: a loose pile of snapshots, a handwritten
 * note and a chalk sketch, tucked behind the link panel like prints pushed into a pocket.
 * Point at one and it slides up out of the pile, straightens and leans toward the pointer;
 * let go and it drops back in. Lifting the note uncovers a hidden sticker that mails you.
 *
 * - Cards rise in one after another when the footer scrolls into view.
 * - Click (or tap) a card to pin it up; it stays until you pin another or click it again.
 * - Links wipe an underline in on hover. Keyboard focus lifts cards too.
 *
 * Install-safe: one file, React only, a fixed palette on its own root, a definite
 * min-height from the `height` prop, `maxWidth: "none"` on every photo.
 */

export interface TuckLink {
  label: string
  href: string
  /** Shows the link as the current page (dimmed, underlined). */
  current?: boolean
  /** A small count badge after the label. */
  badge?: string
}

export interface TuckColumn {
  title: string
  links: TuckLink[]
}

export interface TuckPhoto {
  src: string
  alt: string
  /** CSS object-position for the crop inside the print */
  position?: string
}

export interface TuckPileFooterProps {
  /** Two short lines, top left. */
  headline?: [string, string]
  /** The quiet paragraph, top right. */
  intro?: string
  /** Four photos, in pile order: desk, street, people, table. */
  photos?: TuckPhoto[]
  /** The note card's handwritten lines. */
  note?: string[]
  /** Address the sticker under the note mails. */
  email?: string
  columns?: TuckColumn[]
  /** Three tagline lines, bottom left; the last one is muted. */
  tagline?: [string, string, string]
  /** Footer height, a definite length (used as min-height). */
  height?: string
  /** Optional slot rendered in the bottom brand column (e.g. mailing list). */
  brandExtra?: React.ReactNode
  /** Optional custom logo element in the bottom brand column. */
  logo?: React.ReactNode
  className?: string
  style?: CSSProperties
}

const DEFAULT_PHOTOS: TuckPhoto[] = [
  { src: "/images/tanzania-music-hero.jpg", alt: "No. 1 Song on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "No. 1 Album on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "No. 1 Artist on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "No. 1 Music Video on YouTube Tanzania" },
]

const DEFAULT_COLUMNS: TuckColumn[] = [
  {
    title: "Official Charts",
    links: [
      { label: "All Charts Directory", href: "/charts" },
      { label: "Bongo Top 50 Songs", href: "/charts/all-dsp/songs?period=weekly" },
      { label: "Bongo Top 50 Albums", href: "/charts/all-dsp/albums?period=weekly" },
      { label: "Bongo Top 25 Artists", href: "/charts/all-dsp/artists?period=weekly" },
    ],
  },
  {
    title: "Platforms",
    links: [
      { label: "Apple Music Tanzania", href: "/charts/dsp/apple-music/songs?period=daily" },
      { label: "YouTube Tanzania", href: "/charts/youtube/songs" },
      { label: "YouTube Music Videos", href: "/charts/youtube/videos-daily" },
      { label: "Audiomack Tanzania", href: "/charts/dsp/audiomack/songs?period=weekly" },
    ],
  },
  {
    title: "All-Time",
    links: [
      { label: "Most Streamed Songs", href: "/charts/all-time/all-dsp/songs" },
      { label: "Most Streamed Albums", href: "/charts/all-time/all-dsp/albums" },
      { label: "Most Streamed Artists", href: "/charts/all-time/all-dsp/artists" },
      { label: "Curator Studio", href: "/admin" },
    ],
  },
]

// #region pile
export type CardKind = "photo" | "note" | "sketch"

export interface PileCard {
  id: string
  kind: CardKind
  /** index into photos, for photo cards */
  photo?: number
  /** centre x as a fraction of the stage width, wide and narrow layouts */
  cx: number
  ncx: number
  /** top edge above the divider at rest and lifted, in card widths */
  rest: number
  nrest: number
  lift: number
  nlift: number
  /** rotation at rest and lifted, degrees */
  rr: number
  lr: number
  /** sideways drift when lifted, in card widths */
  dx: number
  z: number
}

/** Card height in card widths (portrait print). */
export const ASPECT = 1.6

/** Measured from the reference at 1184 px: six prints along the divider, each lifts and straightens. */
export const PILE: PileCard[] = [
  { id: "desk", kind: "photo", photo: 0, cx: 0.137, ncx: 0.17, rest: 0.75, nrest: 0.62, lift: 1.56, nlift: 1.45, rr: 3, lr: -3, dx: 0, z: 1 },
  { id: "cafe", kind: "photo", photo: 1, cx: 0.268, ncx: 0.31, rest: 0.42, nrest: 0.38, lift: 1.5, nlift: 1.4, rr: -14, lr: -5, dx: 0, z: 2 },
  { id: "note", kind: "note", cx: 0.44, ncx: 0.46, rest: 0.82, nrest: 0.98, lift: 1.52, nlift: 1.55, rr: 3, lr: 4, dx: 0, z: 3 },
  { id: "sketch", kind: "sketch", cx: 0.565, ncx: 0.6, rest: 0.54, nrest: 0.46, lift: 1.72, nlift: 1.5, rr: -3, lr: 5, dx: 0.02, z: 5 },
  { id: "hug", kind: "photo", photo: 2, cx: 0.703, ncx: 0.73, rest: 1.02, nrest: 0.86, lift: 2.0, nlift: 1.62, rr: -4, lr: 5, dx: 0.17, z: 4 },
  { id: "toast", kind: "photo", photo: 3, cx: 0.872, ncx: 0.8, rest: 0.72, nrest: 0.6, lift: 1.55, nlift: 1.45, rr: 9, lr: 13, dx: -0.05, z: 6 },
]

/** Lean toward the pointer while lifted: pointer offset from the card centre (in card widths) to degrees and px. */
export function leanFor(offset: number, cw: number) {
  const o = Math.max(-1, Math.min(1, offset))
  return { tilt: o * 2.4, shift: o * cw * 0.035 }
}

/** Which card stays raised after a click: clicking the pinned card drops it, any other card takes the pin. */
export function nextPin(pinned: number | null, clicked: number): number | null {
  return pinned === clicked ? null : clicked
}
// #endregion

const CSS =
  ".tpf-root{position:relative;box-sizing:border-box;width:100%;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;" +
  "font-family:'Graphik Web','Inter Tight',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;--cw:clamp(92px,13.5cqw,185px)}" +
  ".tpf-root *,.tpf-root *::before,.tpf-root *::after{box-sizing:border-box}" +
  ".tpf-top{position:relative;flex:1 0 auto;display:flex;flex-direction:column;min-height:calc(var(--cw) * 1.65)}" +
  ".tpf-copy{position:relative;z-index:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,38%);gap:32px;padding:36px 32px 0}" +
  ".tpf-h{margin:0;font-weight:700;font-size:clamp(26px,3.05cqw,44px);line-height:1.14;letter-spacing:-0.02em;color:#ffffff}" +
  ".tpf-h span{display:block}" +
  ".tpf-p{margin:0;max-width:460px;font-size:clamp(14px,1.44cqw,17px);line-height:1.5;color:rgba(255,255,255,0.78);font-weight:400}" +
  ".tpf-stage{position:relative;flex:1 0 auto;min-height:calc(var(--cw) * 0.96);clip-path:inset(-200vh -200vw 0 -200vw);z-index:1}" +
  ".tpf-card{--cx:var(--wcx);--rest:var(--wrest);--lift:var(--wlift);position:absolute;left:calc(var(--cx) * 100% - var(--cw) / 2);" +
  "bottom:calc((var(--rest) - 1.22) * var(--cw));width:var(--cw);height:calc(var(--cw) * 1.22);margin:0;padding:0;border:0;background:none;" +
  "cursor:pointer;z-index:var(--z);transform:translate(0,0) rotate(calc(var(--rr) * 1deg));" +
  "transition:transform .62s cubic-bezier(.22,.8,.24,1),opacity .5s ease;-webkit-tap-highlight-color:transparent;outline:none}" +
  ".tpf-root:not(.is-in) .tpf-card{transform:translate(0,calc((var(--rest) + .12) * var(--cw))) rotate(calc(var(--rr) * 1deg))}" +
  ".tpf-root.is-intro .tpf-card{transition-duration:.78s;transition-delay:calc(var(--i) * 95ms + 120ms)}" +
  ".tpf-card.is-up{z-index:30;transform:translate(calc(var(--dx) * var(--cw) + var(--shift,0px)),calc((var(--rest) - var(--lift)) * var(--cw))) rotate(calc(var(--lr) * 1deg + var(--tilt,0deg)))}" +
  ".tpf-card.is-settling{z-index:20}" +
  ".tpf-face{position:absolute;inset:0;display:block;padding:calc(var(--cw) * .03);background:#f3f1ec;border-radius:0;" +
  "box-shadow:0 1px 0 rgba(255,255,255,.08),0 10px 26px -8px rgba(0,0,0,.65);transition:box-shadow .6s ease}" +
  ".tpf-card.is-up .tpf-face{box-shadow:0 2px 0 rgba(241, 146, 12,.35),0 26px 48px -12px rgba(0,0,0,.8)}" +
  ".tpf-card:focus-visible .tpf-face{outline:2px solid #f1920c;outline-offset:4px}" +
  ".tpf-img{display:block;width:100%;height:100%;max-width:none;object-fit:cover;background:#f1920c;user-select:none;-webkit-user-drag:none}" +
  ".tpf-note .tpf-face{background:#0d0d0d;padding:0;box-shadow:inset 0 0 0 1px rgba(241, 146, 12,.28),0 10px 26px -8px rgba(0,0,0,.7)}" +
  ".tpf-holes{position:absolute;left:8%;right:8%;top:calc(var(--cw) * .05);display:flex;justify-content:space-between}" +
  ".tpf-holes i{display:block;width:calc(var(--cw) * .032);height:calc(var(--cw) * .032);border-radius:50%;background:#0a033b;box-shadow:inset 0 1px 1px rgba(0,0,0,.8)}" +
  ".tpf-hand{position:absolute;left:8%;right:5%;top:calc(var(--cw) * .2);margin:0;transform:rotate(3deg);transform-origin:0 0;" +
  "font-family:'Gochi Hand','Comic Sans MS',cursive;font-size:calc(var(--cw) * .056);line-height:1.75;color:#f1920c;text-align:left}" +
  ".tpf-hand span{display:block;white-space:nowrap}" +
  ".tpf-sketch .tpf-face svg{display:block;width:100%;height:100%;max-width:none;background:#f1920c}" +
  ".tpf-sticker{position:absolute;z-index:31;left:calc(var(--cx) * 100% - var(--cw) * .42);width:calc(var(--cw) * .62);height:calc(var(--cw) * .62);" +
  "bottom:calc(var(--cw) * -.72);display:block;transform:translate(0,0) rotate(-14deg);transition:transform .55s cubic-bezier(.3,1.35,.5,1);" +
  "--cx:var(--wcx);outline:none;-webkit-tap-highlight-color:transparent}" +
  ".tpf-sticker.is-up{transform:translate(0,calc(var(--cw) * -.84)) rotate(-6deg);transition-delay:.12s}" +
  ".tpf-sticker.is-up:hover{transform:translate(0,calc(var(--cw) * -.92)) rotate(4deg);transition-delay:0s}" +
  ".tpf-sticker svg{display:block;width:100%;height:100%;max-width:none;overflow:visible;filter:drop-shadow(0 6px 10px rgba(0,0,0,.55))}" +
  ".tpf-sticker:focus-visible svg{outline:2px solid #f1920c;outline-offset:4px}" +
  ".tpf-bottom{position:relative;z-index:2;display:grid;grid-template-columns:calc(46% - 32px) repeat(3,minmax(0,1fr));column-gap:20px;" +
  "padding:56px 32px 40px;background:#000000;border-top:3px solid #f1920c}" +
  ".tpf-brand{grid-column:1;grid-row:1;display:flex;flex-direction:column;justify-content:space-between;gap:24px;min-height:100%}" +
  ".tpf-mark{display:inline-flex;color:#ffffff;outline:none;text-decoration:none}" +
  ".tpf-mark:focus-visible{outline:2px solid #f1920c;outline-offset:4px}" +
  ".tpf-tag{margin:0;font-weight:700;font-size:clamp(18px,1.86cqw,24px);line-height:1.22;letter-spacing:-0.015em;color:#ffffff}" +
  ".tpf-tag span{display:block}.tpf-tag span:last-child{color:#f1920c}" +
  ".tpf-col{min-width:0}" +
  ".tpf-ct{margin:0 0 14px;font-size:11px;line-height:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#f1920c}" +
  ".tpf-ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}" +
  ".tpf-a{position:relative;display:inline-flex;align-items:center;gap:7px;padding:2px 0;font-size:14.5px;line-height:18px;color:#ffffff;text-decoration:none;" +
  "outline:none;transition:color .25s ease}" +
  ".tpf-a:hover{color:#f1920c}" +
  ".tpf-a>b{font-weight:inherit;position:relative}" +
  ".tpf-a>b::after{content:'';position:absolute;left:0;right:0;bottom:-2px;height:1px;background:currentColor;transform:scaleX(0);transform-origin:100% 50%;" +
  "transition:transform .45s cubic-bezier(.22,.8,.24,1)}" +
  ".tpf-a:hover>b::after,.tpf-a:focus-visible>b::after{transform:scaleX(1);transform-origin:0 50%}" +
  ".tpf-a:focus-visible{outline:2px solid #f1920c;outline-offset:3px}" +
  ".tpf-a[aria-current]{color:#f1920c}.tpf-a[aria-current]>b::after{transform:scaleX(1);opacity:.6}" +
  ".tpf-badge{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 5px;border-radius:8px;background:#f1920c;color:#000000;font-size:10px;line-height:1;font-weight:800}" +
  ".tpf-copy,.tpf-bottom{transition:opacity .7s ease,transform .7s cubic-bezier(.22,.8,.24,1)}" +
  ".tpf-root:not(.is-in) .tpf-copy,.tpf-root:not(.is-in) .tpf-bottom .tpf-col,.tpf-root:not(.is-in) .tpf-brand{opacity:0;transform:translateY(14px)}" +
  ".tpf-bottom .tpf-col,.tpf-brand{transition:opacity .7s ease,transform .7s cubic-bezier(.22,.8,.24,1);transition-delay:calc(var(--i) * 80ms + 250ms)}" +
  "@container (max-width: 900px){.tpf-copy{grid-template-columns:minmax(0,1fr) minmax(0,46%);padding:32px 24px 0}.tpf-bottom{padding:48px 24px 32px}" +
  ".tpf-ul{gap:6px}.tpf-ct{margin-bottom:10px}}" +
  "@container (max-width: 759px){.tpf-root{--cw:clamp(100px,29cqw,180px)}" +
  ".tpf-card{--cx:var(--ncx);--rest:var(--nrest);--lift:var(--nlift)}.tpf-sticker{--cx:var(--ncx)}" +
  ".tpf-top{min-height:0}.tpf-copy{grid-template-columns:1fr;gap:14px;padding:44px 20px 0}.tpf-note{z-index:7}.tpf-p{max-width:none}" +
  ".tpf-stage{min-height:calc(var(--cw) * 1.5)}.tpf-hand{font-size:max(9.5px,calc(var(--cw) * .07));line-height:1.55;left:7%;right:3%;top:calc(var(--cw) * .16)}" +
  ".tpf-bottom{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px;row-gap:32px;padding:40px 20px 32px}" +
  ".tpf-brand{grid-column:1 / -1;grid-row:auto;min-height:0;gap:20px;order:9}}" +
  "@media (prefers-reduced-motion: reduce){.tpf-card,.tpf-sticker,.tpf-copy,.tpf-bottom .tpf-col,.tpf-brand,.tpf-a>b::after,.tpf-face{transition:none!important}}"

function Sketch() {
  return (
    <svg viewBox="0 0 200 320" aria-hidden="true">
      <g fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".9">
        <path d="M22 26 L176 24 L178 128 L24 130 Z" />
        <path d="M22 40 L177 38" />
        <circle cx="31" cy="32" r="2" />
        <circle cx="39" cy="32" r="2" />
        <path d="M38 62 L118 60 M38 74 L96 73" strokeWidth="3.4" />
        <path d="M38 96 L72 95 L72 110 L38 111 Z" />
        <path d="M128 58 L164 57 L165 116 L130 117 Z M130 117 L164 58" />
        <path d="M100 140 C98 162 102 178 98 196 M90 186 L98 198 L107 187" />
      </g>
      <ellipse cx="62" cy="236" rx="44" ry="24" fill="none" stroke="#f1920c" strokeWidth="2.2" transform="rotate(-6 62 236)" />
      <g fontFamily="'Gochi Hand','Comic Sans MS',cursive" fill="#ffffff">
        <text x="36" y="242" fontSize="16" transform="rotate(-6 62 236)" fill="#f1920c">Top 50</text>
        <text x="110" y="162" fontSize="13" opacity=".85">weekly</text>
        <text x="26" y="292" fontSize="18" transform="rotate(-3 26 292)">bongo charts →</text>
      </g>
    </svg>
  )
}

function Sticker() {
  const cup = "M40 46 L104 46 L97 118 C96 126 90 130 82 130 L62 130 C54 130 48 126 47 118 Z"
  return (
    <svg viewBox="0 0 150 150" aria-hidden="true">
      <g stroke="#fff" strokeWidth="14" strokeLinejoin="round" strokeLinecap="round" fill="#fff">
        <path d={cup} />
        <path d="M104 62 C122 60 124 92 101 96" fill="none" />
        <path d="M14 84 L64 70 L74 108 L24 122 Z" />
        <path d="M64 32 C58 24 68 18 62 8 M84 32 C78 24 88 18 82 8" fill="none" />
      </g>
      <g stroke="#000000" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
        <path d={cup} fill="#f1920c" />
        <path d="M40 46 C56 52 88 52 104 46" fill="none" />
        <path d="M104 62 C122 60 124 92 101 96" fill="none" />
        <circle cx="64" cy="70" r="3.6" fill="#000000" />
        <circle cx="86" cy="70" r="3.6" fill="#000000" />
        <path d="M66 84 C72 92 80 92 86 84" fill="none" />
        <path d="M64 32 C58 24 68 18 62 8 M84 32 C78 24 88 18 82 8" fill="none" strokeWidth="2.6" />
        <path d="M14 84 L64 70 L74 108 L24 122 Z" fill="#fff" />
        <path d="M14 84 L46 100 L64 70" fill="none" />
      </g>
      <circle cx="58" cy="90" r="4.6" fill="#f1920c" />
    </svg>
  )
}

export default function TuckPileFooter({
  headline = ["Tanzania's Official", "Music Charts."],
  intro = "Tracking the biggest Tanzanian songs, albums, and artists across Apple Music, YouTube, and Audiomack — updated daily and every Friday at midnight EAT.",
  photos = DEFAULT_PHOTOS,
  note = ["Bongo Charts", "Dar es Salaam, EAT", "Lift me to send", "us a message"],
  email = "info@bongo-chart.com",
  columns = DEFAULT_COLUMNS,
  tagline = ["Verified Rankings.", "Tanzanian Music.", "Every Week."],
  height = "640px",
  brandExtra,
  logo,
  className,
  style,
}: TuckPileFooterProps) {
  const root = useRef(null as HTMLElement | null)
  const stage = useRef(null as HTMLDivElement | null)
  const cards = useRef([] as (HTMLElement | null)[])
  const [inView, setInView] = useState(false)
  const [arriving, setArriving] = useState(true)
  const [hover, setHover] = useState(null as number | null)
  const [focus, setFocus] = useState(null as number | null)
  const [pinned, setPinned] = useState(null as number | null)
  const [settling, setSettling] = useState([] as number[])
  const timers = useRef(new Map() as Map<number, number>)
  const prevUp = useRef(new Set() as Set<number>)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduce || typeof IntersectionObserver === "undefined") {
      setInView(true)
      setArriving(false)
      return
    }
    let t = 0
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setInView(true)
          io.disconnect()
          t = window.setTimeout(() => setArriving(false), 1500)
        }
      },
      { threshold: 0.2 }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      window.clearTimeout(t)
    }
  }, [])

  const isUp = (i: number) => inView && (hover === i || focus === i || pinned === i)

  const upKey = PILE.map((_, i) => (isUp(i) ? 1 : 0)).join("")
  useEffect(() => {
    const now = new Set() as Set<number>
    PILE.forEach((_, i) => {
      if (upKey[i] === "1") now.add(i)
    })
    prevUp.current.forEach((i) => {
      if (now.has(i)) return
      setSettling((s) => (s.includes(i) ? s : [...s, i]))
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
      const old = timers.current.get(i)
      if (old) window.clearTimeout(old)
      timers.current.set(
        i,
        window.setTimeout(() => {
          setSettling((s) => s.filter((x) => x !== i))
          timers.current.delete(i)
        }, 60)
      )
    })
    now.forEach((i) => {
      const old = timers.current.get(i)
      if (old) window.clearTimeout(old)
      timers.current.delete(i)
      const el = cards.current[i]
      if (el) {
        el.style.setProperty("--tilt", "0deg")
        el.style.setProperty("--shift", "0px")
      }
    })
    if (now.size) setSettling((s) => s.filter((x) => !now.has(x)))
    prevUp.current = now
  }, [upKey])

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((t) => window.clearTimeout(t))
  }, [])

  const onMove = (e: RPointerEvent) => {
    if (e.pointerType !== "mouse") return
    const i = hover ?? pinned
    if (i == null) return
    const el = cards.current[i]
    if (!el) return
    const r = el.getBoundingClientRect()
    const cw = el.offsetWidth
    const { tilt, shift } = leanFor((e.clientX - (r.left + r.width / 2)) / cw, cw)
    el.style.setProperty("--tilt", tilt.toFixed(2) + "deg")
    el.style.setProperty("--shift", shift.toFixed(1) + "px")
  }

  const enter = (i: number) => (e: RPointerEvent) => {
    if (e.pointerType === "mouse") setHover(i)
  }
  const leave = (i: number) => (e: RPointerEvent) => {
    if (e.pointerType === "mouse") setHover((h) => (h === i ? null : h))
  }

  const noteIndex = PILE.findIndex((c) => c.kind === "note")
  const noteUp = isUp(noteIndex)
  const rootCls = ["tpf-root", inView ? "is-in" : "", inView && arriving ? "is-intro" : "", className || ""].filter(Boolean).join(" ")

  return (
    <footer
      ref={root}
      className={rootCls}
      style={{
        minHeight: height,
        background: "linear-gradient(180deg, #0d0d0d 0%, #000000 100%)",
        color: "#ffffff",
        ...style,
      }}
      aria-label="Site footer"
    >
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gochi+Hand&display=swap" />
      <style>{CSS}</style>

      <div className="tpf-top">
        <div className="tpf-copy">
          <h2 className="tpf-h">
            <span>{headline[0]}</span>
            <span>{headline[1]}</span>
          </h2>
          <p className="tpf-p">{intro}</p>
        </div>

        <div className="tpf-stage" ref={stage} onPointerMove={onMove}>
          {PILE.map((c, i) => {
            const vars = {
              "--wcx": c.cx,
              "--ncx": c.ncx,
              "--wrest": c.rest,
              "--nrest": c.nrest,
              "--wlift": c.lift,
              "--nlift": c.nlift,
              "--rr": c.rr,
              "--lr": c.lr,
              "--dx": c.dx,
              "--z": c.z,
              "--i": i,
            } as CSSProperties
            const up = isUp(i)
            const cls = ["tpf-card", "tpf-" + c.kind, up ? "is-up" : "", !up && settling.includes(i) ? "is-settling" : ""].filter(Boolean).join(" ")
            const ph = c.kind === "photo" ? photos[c.photo ?? 0] : null
            const label =
              c.kind === "note" ? "Note: " + note.join(", ") : c.kind === "sketch" ? "Chalk sketch of Bongo Charts" : ph ? ph.alt : "Cover art"
            return (
              <button
                key={c.id}
                type="button"
                ref={(el) => {
                  cards.current[i] = el
                }}
                className={cls}
                style={vars}
                aria-pressed={pinned === i}
                aria-label={label}
                onPointerEnter={enter(i)}
                onPointerLeave={leave(i)}
                onFocus={() => setFocus(i)}
                onBlur={() => setFocus((f) => (f === i ? null : f))}
                onClick={() => setPinned((p) => nextPin(p, i))}
                onTransitionEnd={(e) => {
                  if (e.target === e.currentTarget && e.propertyName === "transform" && !e.currentTarget.classList.contains("is-up"))
                    setSettling((s) => (s.includes(i) ? s.filter((x) => x !== i) : s))
                }}
              >
                <span className="tpf-face">
                  {c.kind === "photo" && ph ? (
                    <img
                      className="tpf-img"
                      src={ph.src}
                      alt={ph.alt}
                      width={420}
                      height={672}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      style={{ maxWidth: "none", objectPosition: ph.position || "50% 50%" }}
                    />
                  ) : null}
                  {c.kind === "note" ? (
                    <>
                      <span className="tpf-holes" aria-hidden="true">
                        {Array.from({ length: 9 }, (_, k) => (
                          <i key={k} />
                        ))}
                      </span>
                      <span className="tpf-hand" aria-hidden="true">
                        {note.map((l, k) => (
                          <span key={k}>{l}</span>
                        ))}
                      </span>
                    </>
                  ) : null}
                  {c.kind === "sketch" ? <Sketch /> : null}
                </span>
              </button>
            )
          })}
          <a
            className={"tpf-sticker" + (noteUp ? " is-up" : "")}
            style={{ "--wcx": PILE[noteIndex].cx, "--ncx": PILE[noteIndex].ncx } as CSSProperties}
            href={"mailto:" + email}
            aria-label={"Email Bongo Charts at " + email}
            tabIndex={noteUp ? 0 : -1}
            onPointerEnter={enter(noteIndex)}
            onPointerLeave={leave(noteIndex)}
            onFocus={() => setFocus(noteIndex)}
            onBlur={() => setFocus((f) => (f === noteIndex ? null : f))}
          >
            <Sticker />
          </a>
        </div>
      </div>

      <div className="tpf-bottom">
        <div className="tpf-brand" style={{ "--i": 0 } as CSSProperties}>
          <a className="tpf-mark" href="#" aria-label="Bongo Charts, back to top">
            {logo ?? (
              <img
                src="/images/bongo-charts-logo-white.png"
                alt="Bongo Charts"
                style={{ height: 34, width: "auto", objectFit: "contain", display: "block" }}
              />
            )}
          </a>
          <p className="tpf-tag">
            <span>{tagline[0]}</span>
            <span>{tagline[1]}</span>
            <span>{tagline[2]}</span>
          </p>
          {brandExtra}
        </div>
        {columns.map((col, ci) => (
          <nav className="tpf-col" key={col.title} aria-label={col.title} style={{ "--i": ci + 1 } as CSSProperties}>
            <p className="tpf-ct">{col.title}</p>
            <ul className="tpf-ul">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a className="tpf-a" href={l.href} aria-current={l.current ? "page" : undefined}>
                    <b>{l.label}</b>
                    {l.badge ? <span className="tpf-badge">{l.badge}</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  )
}
