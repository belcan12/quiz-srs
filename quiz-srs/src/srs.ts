import type { Card, CardProgress, ReviewState } from "./types";

const STORAGE_KEY = "quiz-srs-progress";
const DECK_KEY = "quiz-srs-deck";

// ---------- Persistence ----------
export function loadProgress(): CardProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
export function saveProgress(p: CardProgress) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

export function loadDeck(defaultDeck: Card[]): Card[] {
  try {
    const raw = localStorage.getItem(DECK_KEY);
    return raw ? JSON.parse(raw) : defaultDeck;
  } catch {
    return defaultDeck;
  }
}
export function saveDeck(deck: Card[]) {
  localStorage.setItem(DECK_KEY, JSON.stringify(deck));
}

// ---------- SRS helpers ----------
function now() { return Date.now(); }
function daysToMs(d: number) { return d * 24 * 60 * 60 * 1000; }

export function getStateFor(cardId: string, progress: CardProgress): ReviewState {
  const fallback: ReviewState = { intervalDays: 1, dueAt: 0 }; // due immediately first time
  return progress[cardId] ?? fallback;
}

/** Enkel Leitner-variant:
 * Again => interval=1d, Hard => max(1,interval/2), Good => interval*2.
 * Min 1 dag, max 32 dagar i denna enkla demo.
 */
export function review(cardId: string, grade: "again"|"hard"|"good", progress: CardProgress): CardProgress {
  const state = getStateFor(cardId, progress);
  let interval = state.intervalDays;

  if (grade === "again") interval = 1;
  else if (grade === "hard") interval = Math.max(1, Math.floor(interval / 2));
  else if (grade === "good") interval = Math.min(32, interval * 2 || 1);

  const dueAt = now() + daysToMs(interval);
  const next: ReviewState = { intervalDays: interval, dueAt };

  return { ...progress, [cardId]: next };
}

export function dueCards(deck: Card[], progress: CardProgress): Card[] {
  const t = now();
  return deck
    .filter(c => getStateFor(c.id, progress).dueAt <= t)
    .sort((a, b) => getStateFor(a.id, progress).dueAt - getStateFor(b.id, progress).dueAt);
}

export function nextCard(deck: Card[], progress: CardProgress): Card | null {
  const d = dueCards(deck, progress);
  return d.length ? d[0] : null;
}

// ---------- Utilities (ID + CSV + mutate deck) ----------
export function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function addCard(deck: Card[], card: Omit<Card,"id">): Card[] {
  const newCard: Card = { id: uid(), ...card };
  const next = [newCard, ...deck];
  saveDeck(next);
  return next;
}

export function removeCard(deck: Card[], progress: CardProgress, id: string): {
  deck: Card[]; progress: CardProgress;
} {
  const nextDeck = deck.filter(c => c.id !== id);
  const { [id]: _drop, ...rest } = progress; // ta bort progress för kortet
  saveDeck(nextDeck);
  saveProgress(rest);
  return { deck: nextDeck, progress: rest };
}

// CSV väldigt enkel: förväntar "front,back" utan kommatecken i texten
export function toCSV(deck: Card[]): string {
  const rows = [["front","back"], ...deck.map(c => [c.front, c.back])];
  return rows.map(r => r.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(",")).join("\n");
}
export function fromCSV(csv: string): Omit<Card,"id">[] {
  const lines = csv.trim().split(/\r?\n/);
  if (!lines.length) return [];
  const data = lines.slice(1); // hoppa över header
  return data.map(l => {
    // superenkel CSV-parsning för demo (quotation-aware split)
    const m = l.match(/^"(.*)"\s*,\s*"(.*)"\s*$/);
    const [front, back] = m ? [m[1].replace(/""/g,'"'), m[2].replace(/""/g,'"')] : l.split(",");
    return { front: front ?? "", back: back ?? "" };
  }).filter(x => x.front || x.back);
}
