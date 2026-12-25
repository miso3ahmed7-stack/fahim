/** Shapes used by the phase 2 prototypes. Real ones move to @fahim/contracts as each engine is built. */
export type Origin = 'lecture' | 'inferred' | 'outside';
export interface SourceLine { id: string; text: string }
export interface Slide { number: number; title: string; lines: SourceLine[] }
export interface Point { id: string; title: string; body: string[]; lines: string[]; kind: 'understand' | 'memorise'; extra?: { origin: Exclude<Origin, 'lecture'>; text: string } }
export interface Section { id: string; title: string; slides: number[]; points: Point[] }
export interface Relation { from: string; verb: string; to: string; line: string; why: string; origin: Origin }
export interface Turn { speaker: 'explainer' | 'student'; text: string; seconds: number }
export interface Question { id: string; skill: string; text: string; options: string[]; answer: number; why: string; line: string }
export interface Lecture { id: string; title: string; subject: string; slides: Slide[]; sections: Section[]; relations: Relation[]; dialogue: Turn[]; questions: Question[]; summary: string[] }
export interface Subject { id: string; name: string; daysToExam: number; lectures: number; understood: number }
