export type Card = {
  id: string;
  front: string;
  back: string;
};

export type ReviewState = {
  intervalDays: number;  // 1, 2, 4, 8 ...
  dueAt: number;         // timestamp (ms)
};

export type CardProgress = {
  [cardId: string]: ReviewState;
};
