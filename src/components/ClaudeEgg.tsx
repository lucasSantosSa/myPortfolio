import { useEffect, useRef, useState } from "react";

/**
 * The `:Claude` easter egg: a pretend chat in a terminal. Whatever the visitor types comes out
 * as the one prompt below, a character a key; Enter sends it, the assistant "works" on it for
 * a few seconds and answers with a link to 127.0.0.1, and Enter opens that "site": a bare page
 * with an internet radio player. Esc closes it at any point.
 */
const PROMPT =
  "Claude, please make a billion dollar idea overnight, from scratch, make no mistakes.";
const ANSWER =
  "Done! Generated a project with a guaranteed ROI of $1,000,000,000. You can access it through the link: 127.0.0.1 (press enter to open)";
/** Words the spinner cycles through while it "thinks" */
const VERBS = [
  "Thinking",
  "Disrupting",
  "Ideating",
  "Pivoting",
  "Synergizing",
  "Raising a seed round",
  "Scaling",
  "Monetizing",
  "Shipping",
  "Hallucinating responsibly",
];
const GLYPHS = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];
const THINK_MS = 6000;
/**
 * What the radio plays: "Monkeys Spinning Monkeys" by Kevin MacLeod (incompetech.com),
 * licensed CC BY 4.0, so it can be hosted here as long as the credit below stays visible.
 */
const RADIO_TRACK = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/media/eggs/monkeys-spinning-monkeys.mp3`;
/** The GIF under the player (Lucas's pick); it only loads once the page is opened */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const RADIO_GIF = `${BASE}/media/eggs/roi.gif`;
/** Lucas's photo of the bottle, shrunk to 96px and 32 colours so it looks like a 1999 banner */
const TEQUILA_IMG = `${BASE}/media/eggs/trescomas.gif`;
/** How long the GIF pretends to come down a dial-up line */
const DIALUP_MS = 9000;

/**
 * The GIF, "loading" like it would over a 14.4k modem: it paints top to bottom in jerky
 * strips with a transfer counter under it, while the ad next to it is there at once.
 */
function DialUpGif() {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = window.setInterval(() => {
      // jerky, like a real transfer: it stalls, then a burst comes through
      const p = Math.min(100, ((performance.now() - t0) / DIALUP_MS) * 100);
      setPct((old) =>
        p >= 100
          ? 100
          : Math.random() < 0.35
            ? old
            : Math.max(old, Math.floor(p / 7) * 7),
      );
      if (p >= 100) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, []);
  const kb = Math.round((3577 * pct) / 100);
  return (
    <figure className="dialup">
      <div className="dialup-frame">
        <img
          className="claude-gif"
          src={RADIO_GIF}
          alt="ROI: Radio On Internet"
          width={480}
          height={270}
        />
        {pct < 100 && (
          <div
            className="dialup-cover"
            style={{ top: `${pct}%` }}
            aria-hidden
          />
        )}
      </div>
      <figcaption className="dialup-status">
        {pct < 100
          ? `Transferring roi.gif from 127.0.0.1... ${kb} KB of 3,577 KB (14.4 Kbps) ${pct}%`
          : "Done."}
      </figcaption>
    </figure>
  );
}

/**
 * The station's player: an original, deliberately bad early-2000s media player skin (no real
 * product's look), playing its track on a loop with a fake spectrum and a scrolling display.
 */
function RadioPlayer() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState(
    "RADIO ON THE INTERNET *** 128kbps *** STEREO(ish) *** PRESS PLAY",
  );
  const [volume, setVolume] = useState(0.8);
  const play = () => {
    const a = audio.current;
    if (!a) return;
    a.volume = volume;
    setStatus("BUFFERING... PLEASE DO NOT TOUCH THE MODEM");
    a.play().then(
      () => (
        setPlaying(true),
        setStatus(
          "NOW PLAYING: IMAGINE THIS IS YOUR FAVORITE SONG... *** 128kbps *** LIVE",
        )
      ),
      () => setStatus("ERROR 404: RADIO NOT FOUND ON THE INTERNET"),
    );
  };
  const stop = (pause: boolean) => {
    const a = audio.current;
    if (!a) return;
    a.pause();
    if (!pause) a.currentTime = 0;
    setPlaying(false);
    setStatus(
      pause ? "*** PAUSED *** (THE INTERNET IS STILL ON)" : "*** STOPPED ***",
    );
  };
  return (
    <div className="radio" role="group" aria-label="Radio player">
      <div className="radio-title">
        <span>~*~ RaDiO-MaTiC 2000 PRO ~*~</span>
        <span aria-hidden>_ □ x</span>
      </div>
      <div className="radio-body">
        <div className="radio-lcd">
          <div className="radio-time">{playing ? "▶ LIVE" : "■ 00:00"}</div>
          <div className="radio-scroll" aria-live="polite">
            <span>{status}</span>
          </div>
          <div
            className={`radio-bars${playing ? " radio-bars-on" : ""}`}
            aria-hidden
          >
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ animationDelay: `${(i * 137) % 600}ms` }} />
            ))}
          </div>
        </div>
        <div className="radio-buttons">
          <button
            type="button"
            onClick={() => setStatus("ERROR: THERE IS ONLY ONE (1) STATION")}
            aria-label="Previous"
          >
            |◀◀
          </button>
          <button type="button" onClick={play} aria-label="Play">
            ▶
          </button>
          <button type="button" onClick={() => stop(true)} aria-label="Pause">
            ❚❚
          </button>
          <button type="button" onClick={() => stop(false)} aria-label="Stop">
            ■
          </button>
          <button
            type="button"
            onClick={() => setStatus("ERROR: THERE IS ONLY ONE (1) STATION")}
            aria-label="Next"
          >
            ▶▶|
          </button>
          <label className="radio-vol">
            VOL
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (audio.current) audio.current.volume = v;
              }}
            />
          </label>
        </div>
      </div>
      <audio ref={audio} preload="none" loop src={RADIO_TRACK} />
      <div className="radio-credit">
        Music: "Monkeys Spinning Monkeys" Kevin MacLeod (
        <a href="https://incompetech.com" target="_blank" rel="noreferrer">
          incompetech.com
        </a>
        ), licensed under{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          Creative Commons: By Attribution 4.0
        </a>
      </div>
    </div>
  );
}

/** A 90s banner ad for the show's fictional tequila: our own copy and CSS, no art from the show. */
function TequilaAd() {
  const [clicked, setClicked] = useState(false);
  return (
    <button
      type="button"
      className="tequila-ad"
      onClick={() => setClicked(true)}
    >
      <span className="tequila-ad-tag">ADVERTISEMENT</span>
      <img
        className="tequila-ad-img"
        src={TEQUILA_IMG}
        alt="A bottle of Tres Comas tequila"
        width={150}
        height={126}
      />
      <span className="tequila-ad-name">
        TRES COMAS <span className="tequila-ad-commas">,,,</span> TEQUILA
      </span>
      <span className="tequila-ad-copy">
        {clicked
          ? "SOLD OUT. A billionaire bought every bottle. Try again in 1,000,000,000 years."
          : "Millionaires can't count this high. Three commas. Zero regrets."}
      </span>
      <span className="tequila-ad-cta">
        {clicked ? ":(" : ">>> CLICK HERE <<<"}
      </span>
      <span className="tequila-ad-legal">
        21+ only. Drink responsibly. Not a real tequila.
      </span>
    </button>
  );
}

type Phase = "typing" | "thinking" | "answering" | "done" | "site";

export function ClaudeEgg() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");
  const [tick, setTick] = useState(0);
  const [answer, setAnswer] = useState(0);
  const started = useRef(0);

  useEffect(() => {
    const onEgg = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "claude") return;
      setTyped(0);
      setAnswer(0);
      setPhase("typing");
      setOpen(true);
    };
    window.addEventListener("portfolio:egg", onEgg);
    return () => window.removeEventListener("portfolio:egg", onEgg);
  }, []);

  // the chat takes every key while it is open, before the site cursor and Vim see them
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || (e.ctrlKey && e.key !== "c")) return; // browser shortcuts keep working
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape" || (e.ctrlKey && e.key === "c"))
        return setOpen(false);
      if (phase === "typing") {
        if (e.key === "Enter") {
          if (typed >= PROMPT.length) {
            started.current = performance.now();
            setPhase("thinking");
          }
        } else if (e.key === "Backspace") setTyped((n) => Math.max(0, n - 1));
        else if (e.key.length === 1)
          setTyped((n) => Math.min(PROMPT.length, n + 1));
      } else if (phase === "done" && e.key === "Enter") setPhase("site");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, phase, typed]);

  // thinking: the spinner turns and the words change, then the answer streams in
  useEffect(() => {
    if (!open || (phase !== "thinking" && phase !== "answering")) return;
    const id = window.setInterval(() => {
      setTick((t) => t + 1);
      if (
        phase === "thinking" &&
        performance.now() - started.current >= THINK_MS
      )
        setPhase("answering");
      if (phase === "answering")
        setAnswer((n) => {
          const next = Math.min(ANSWER.length, n + 6);
          if (next === ANSWER.length) setPhase("done");
          return next;
        });
    }, 110);
    return () => window.clearInterval(id);
  }, [open, phase]);

  if (!open) return null;
  const seconds = Math.floor((performance.now() - started.current) / 1000);
  const verb = VERBS[Math.floor(tick / 11) % VERBS.length];

  if (phase === "site")
    return (
      <div
        className="claude-egg"
        data-nvim-skip
        role="dialog"
        aria-label="127.0.0.1"
      >
        <div className="claude-browser">
          <div className="claude-browser-bar">
            <span className="claude-browser-dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className="claude-browser-url">127.0.0.1</span>
            <button
              type="button"
              className="claude-browser-close"
              onClick={() => setOpen(false)}
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="claude-site">
            <div className="claude-marquee" aria-hidden>
              <span>
                *~*~ WELCOME 2 THE FUTURE OF MUSIC ~*~* NOW STREAMING LIVE ON
                THE INFORMATION SUPERHIGHWAY *~*~ 100% ONLINE ~*~*
              </span>
            </div>
            <h1>Radio. On the internet.</h1>
            <p className="claude-site-sub">
              The billion dollar idea!!! Press play!!!
            </p>
            <RadioPlayer />
            <DialUpGif />
            <TequilaAd />
            <p className="claude-site-foot">
              Best viewed in 800x600 with Netscape Navigator 4.0
              <br />
              You are visitor # <span className="claude-counter">0000001</span>
            </p>
          </div>
        </div>
      </div>
    );

  return (
    <div
      className="claude-egg"
      data-nvim-skip
      role="dialog"
      aria-label="Chat with Claude"
    >
      <div className="claude-term">
        <div className="claude-welcome">
          <span className="claude-accent">✻</span> Welcome to <b>Claude</b>
          <div className="claude-dim">Type anything. Esc to leave.</div>
        </div>
        {phase !== "typing" && <div className="claude-user">&gt; {PROMPT}</div>}
        {phase === "thinking" && (
          <div className="claude-accent">
            {GLYPHS[tick % GLYPHS.length]} {verb}…{" "}
            <span className="claude-dim">
              ({seconds}s · ↑ {(seconds * 1.7 + (tick % 11) / 10).toFixed(1)}k
              tokens · esc to interrupt)
            </span>
          </div>
        )}
        {(phase === "answering" || phase === "done") && (
          <div className="claude-answer">
            <span className="claude-dot">⏺</span> {ANSWER.slice(0, answer)}
          </div>
        )}
        {phase === "typing" ? (
          <div className="claude-input">
            &gt; {PROMPT.slice(0, typed)}
            <span className="claude-caret"> </span>
            {typed === 0 && (
              <span className="claude-dim">Try "make me rich"</span>
            )}
          </div>
        ) : (
          <div className="claude-input claude-dim">&gt; </div>
        )}
        <div className="claude-dim claude-hint">
          {phase === "typing"
            ? typed >= PROMPT.length
              ? "enter to send"
              : "? for shortcuts"
            : phase === "done"
              ? "enter to open the link"
              : ""}
        </div>
      </div>
    </div>
  );
}
