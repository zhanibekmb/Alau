"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { POS_LABELS, type Gloss } from "@/lib/types";
import { speak } from "@/lib/speak";
import { useAppState } from "@/lib/store";
import { BookmarkIcon, CaretIcon, CheckIcon, CloseIcon, SpeakerIcon } from "../icons";

const WIDTH = 300;
const ESTIMATED_HEIGHT = 190;
/** Room kept for the sentence translation before it opens, so opening it does not move the card. */
const TRANSLATION_ROOM = 110;
const GAP = 8;
/** Below this width the card is a bottom sheet (the max-sm: classes), so it is not placed by the word. */
const SHEET_BELOW = 640;

export type PopoverPlace = { left: number; top: number; side: "above" | "below" };

export type Rect = Pick<DOMRect, "left" | "width" | "top" | "bottom">;

/**
 * Keeps the card on screen: below the anchor (the word, or its whole sentence group) when
 * there is room, otherwise above it. `reserve` is extra height the card may grow by later:
 * the side is chosen so that it fits too, but a card above still sits right on the anchor.
 */
export function placePopover(
  anchor: Rect,
  viewportWidth: number,
  viewportHeight: number,
  height = ESTIMATED_HEIGHT,
  reserve = 0,
  /** The side the card is on now: it stays there while it fits. */
  keep?: PopoverPlace["side"],
): PopoverPlace {
  const left = Math.min(
    Math.max(GAP, anchor.left + anchor.width / 2 - WIDTH / 2),
    Math.max(GAP, viewportWidth - WIDTH - GAP),
  );
  const below = anchor.bottom + GAP;
  const fitsBelow = below + height + reserve <= viewportHeight - GAP;
  const fitsAbove = anchor.top - height - reserve - GAP >= GAP;
  const placeBelow: PopoverPlace = { left, top: below, side: "below" };
  const placeAbove: PopoverPlace = { left, top: Math.max(GAP, anchor.top - height - GAP), side: "above" };
  if (keep === "above" && fitsAbove) return placeAbove;
  if (fitsBelow) return placeBelow;
  // Neither side fits: take the side with more room.
  return !fitsAbove && viewportHeight - below >= anchor.top ? placeBelow : placeAbove;
}

/** The screen area of the sentence group `tg` on this page, or null when it has no words here. */
export function groupRect(tg: number): Rect | null {
  return unionRect(`[data-tg="${tg}"]`);
}

/** The screen area of the highlighted sentence group, or null when nothing is highlighted. */
function highlightedRect(): Rect | null {
  return unionRect(".sentence-selected");
}

function unionRect(selector: string): Rect | null {
  const rects = [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  return {
    left,
    width: right - left,
    top: Math.min(...rects.map((r) => r.top)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  };
}

export function WordPopover({
  gloss,
  surface,
  anchor,
  place,
  translation,
  translationByAi,
  translationOpen,
  onToggleTranslation,
  saved,
  onSave,
  onClose,
}: {
  gloss: Gloss;
  surface: string;
  /** What the card is placed by: the word, stretched to the height of its sentence group when it has a translation. */
  anchor: Rect;
  place: PopoverPlace;
  /** The Kazakh translation of the word's sentence group, if the book has one. */
  translation?: string;
  /** Whether the translation was made with AI, which the reader is told. */
  translationByAi: boolean;
  translationOpen: boolean;
  onToggleTranslation: () => void;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState(place);
  // The card slides only when the translation does not fit on its side and it has to cross
  // the sentence; a new word moves it at once.
  const [sliding, setSliding] = useState(false);
  const wasOpen = useRef(translationOpen);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!card.current?.contains(target) && !target.closest("[data-t]")) onClose();
    };
    // On desktop the card is tied to the word's position, so it closes when the text moves.
    const onScroll = () => {
      if (window.innerWidth >= SHEET_BELOW) onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [onClose]);

  // The card's real height is known only after it renders, and it grows when the translation
  // opens. On desktop, place it again from its measured height plus room for the closed
  // translation, so opening it only grows the card away from the sentence. This runs before
  // paint, so a card above the sentence grows upward without a visible jump. On a phone,
  // scroll the group above the sheet.
  const hasTranslation = translation !== undefined;
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const toggled = wasOpen.current !== translationOpen;
    wasOpen.current = translationOpen;
    if (window.innerWidth >= SHEET_BELOW) {
      const reserve = hasTranslation && !translationOpen ? TRANSLATION_ROOM : 0;
      const keep = toggled ? placed.side : undefined;
      const next = placePopover(anchor, window.innerWidth, window.innerHeight, el.offsetHeight, reserve, keep);
      setSliding(toggled && next.side !== placed.side);
      setPlaced(next);
      return;
    }
    const group = translationOpen ? highlightedRect() : null;
    if (group) {
      const sheetTop = el.getBoundingClientRect().top;
      if (group.bottom > sheetTop - GAP) window.scrollBy({ top: group.bottom - sheetTop + 2 * GAP, behavior: "smooth" });
    }
    // `placed.side` is read, not watched: the effect itself sets it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, translationOpen, hasTranslation]);

  const differs = surface.toLowerCase() !== gloss.lemma.toLowerCase();
  const { settings } = useAppState();

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={`${gloss.lemma}: аудармасы`}
      style={{ left: placed.left, top: placed.top, width: WIDTH }}
      className={`${sliding ? "transition-[top,left] duration-300 ease-out motion-reduce:transition-none" : ""} fixed z-40 rounded-2xl border border-[var(--r-line)] bg-[var(--r-panel)] p-4 shadow-xl max-sm:inset-x-0! max-sm:top-auto! max-sm:bottom-0! max-sm:w-full! max-sm:rounded-b-none max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <button
            type="button"
            onClick={() => speak(gloss.lemma, settings.accent)}
            aria-label={`Тыңдау: ${gloss.lemma}`}
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent transition-colors hover:bg-accent/25 active:scale-95"
          >
            <SpeakerIcon className="size-5" />
          </button>
          <div className="min-w-0">
            <p className="text-lg font-bold leading-tight" lang="en">
              {gloss.lemma}
              {differs && <span className="ml-2 text-sm font-normal text-[var(--r-muted)]">{surface}</span>}
            </p>
            <p className="mt-0.5 text-xs text-[var(--r-muted)]">
              {gloss.ipa && <span>[{gloss.ipa}] · </span>}
              {POS_LABELS[gloss.pos] ?? gloss.pos}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Жабу" className="-m-1.5 p-1.5">
          <CloseIcon className="size-5" />
        </button>
      </div>
      <p className="mt-2 text-xl font-semibold text-amber-600" lang="kk">{gloss.kk}</p>
      {translation && (
        <div className="mt-3 border-t border-[var(--r-line)] pt-2">
          <button
            type="button"
            onClick={onToggleTranslation}
            aria-expanded={translationOpen}
            className="-mx-1 flex w-[calc(100%+0.5rem)] items-center justify-between rounded-lg px-1 py-1.5 text-sm font-medium text-accent"
          >
            Сөйлемді аудару
            <CaretIcon className={`size-4 transition-transform ${translationOpen ? "rotate-180" : ""}`} />
          </button>
          {translationOpen && (
            <>
              <p className="mt-1 leading-snug" lang="kk">{translation}</p>
              {translationByAi && <p className="mt-1 text-xs text-[var(--r-muted)]">ЖИ көмегімен аударылды</p>}
            </>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={onSave}
        disabled={saved}
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl font-medium ${
          saved ? "border border-[var(--r-line)] text-[var(--r-muted)]" : "bg-accent text-on-accent"
        }`}
      >
        {saved ? <CheckIcon className="size-5" /> : <BookmarkIcon className="size-5" />}
        {saved ? "Сөздікте сақталды" : "Сөздікке сақтау"}
      </button>
    </div>
  );
}
