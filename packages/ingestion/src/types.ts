/** What a page's text is worth: `picture` has almost none, and `garbled` came out as wrong letters. */
export type Quality = 'text' | 'picture' | 'garbled';
export interface Line { text: string; origin: 'page' | 'notes' }
export interface Unit { number: number; kind: 'page' | 'slide' | 'photo' | 'part'; quality: Quality; lines: Line[] }
export interface Picture { large: Buffer; small: Buffer; width: number; height: number }

/** An opened lecture. All its text is known at once. Pictures are made one at a time, because they take longer. */
export interface Reading {
  units: Unit[];
  picture(index: number): Promise<Picture | null>;
  close(): Promise<void>;
}

export type Problem = 'password' | 'damaged' | 'empty' | 'too_long';
/** A file the student has to do something about. Anything else that goes wrong is our own fault. */
export class Unreadable extends Error {
  readonly problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}
export const MAX_PAGES = 400;
