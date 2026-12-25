/** What a version brings, as the changelog of the website and the release on GitHub tell it. */
export interface Release {
  /** The day it came out. It says `next` until `release:version` writes the day. */
  date: string;
  /** What the version is about, in one sentence. */
  lead: string;
  /** What works or looks better than before. */
  improved?: readonly Change[];
  /** What was wrong. */
  fixed?: readonly Change[];
  /** What people have to replace in their pages: the old text, and the one that takes its place. */
  renamed?: readonly (readonly [before: string, now: string])[];
  /**
   * Pages of components that changed too and need no line, such as `card menu`: nobody can see the change, or a line
   * about another component tells it already. The website leaves them out.
   */
  quiet?: string;
  /** New pages. A tool finds them, so this is only for the versions from before the pages were here. */
  added?: string;
}

/**
 * One change: the names of the pages it is about, such as `card menu`, and what is different, in one short sentence.
 * A word between backticks prints as code.
 */
export type Change = readonly [pages: string, text: string];
