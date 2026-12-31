/** Books in Bible order, with how many chapters each has. */
export type Book = [string, number];
export const OLD: Book[] = [['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34], ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24], ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10], ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalm', 150], ['Proverbs', 31], ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66], ['Jeremiah', 52], ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3], ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7], ['Nahum', 3], ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4]];
export const NEW: Book[] = [['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28], ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6], ['Ephesians', 6], ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3], ['1 Timothy', 6], ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13], ['James', 5], ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1], ['3 John', 1], ['Jude', 1], ['Revelation', 22]];
const ALL = [...OLD, ...NEW];
export interface Place { b: string; c: number }

export const isPlace = (p: Place | null): p is Place => !!p && ALL.some(([b, n]) => b === p.b && p.c >= 1 && p.c <= n);
/** The chapter before (-1) or after (1), across books. */
export function beside(p: Place, by: 1 | -1): Place | null {
  const at = ALL.findIndex(([b]) => b === p.b), c = p.c + by;
  if (c >= 1 && c <= ALL[at][1]) return { b: p.b, c };
  const next = ALL[at + by];
  return next ? { b: next[0], c: by === 1 ? 1 : next[1] } : null;
}
