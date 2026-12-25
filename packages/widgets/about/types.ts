// What the widget generator needs to know about a widget, in one file for each, named after it (README.md). A page that
// lets people change a widget reads this; a page that only shows one doesn't, and the package doesn't ship it.

/** One thing people can change, and where the widget keeps it. */
export interface Setting {
  readonly label: string;
  /**
   * How it is changed: `share` is 0 to 100%, `length` is in rem, `paint` is a color or a gradient, `zone` a time zone,
   * `moment` a day with a time, `days` some days, `strip` a row of small days, `focus` a point in a picture. `series`,
   * `grid` and `format` are the numbers of a chart, and `marks` those of a chart whose marks the page writes itself.
   */
  readonly as:
    | "switch"
    | "choice"
    | "color"
    | "paint"
    | "share"
    | "number"
    | "length"
    | "text"
    | "time"
    | "zone"
    | "moment"
    | "days"
    | "strip"
    | "focus"
    | "series"
    | "grid"
    | "format"
    | "marks";
  /** Kept in a variable or a property of its style. */
  readonly set?: string;
  /** Kept in an attribute. */
  readonly attr?: string;
  /** Kept as one class of several, by the name people read. */
  readonly class?: Readonly<Record<string, string>>;
  /** Kept as a class that is there or not. */
  readonly has?: string;
  /** What an attribute may say, by the name people read; null takes it away. */
  readonly values?: Readonly<Record<string, string | null>>;
  /** What a switch writes when it is on; nothing if it is left out. */
  readonly value?: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
  /** The number it has while people leave it alone. */
  readonly auto?: number;
  readonly help?: string;
  /** Pieces of HTML that a switch puts into the row and takes out again. */
  readonly adds?: readonly { readonly in: string; readonly html: string }[];
  /** The part it is kept on, if that is not the widget or the row itself. */
  readonly on?: string;
  /** The picture whose point a `focus` sets. */
  readonly of?: string;
  /** The numbers of a mark, by the name people read: the variable of each. */
  readonly marks?: Readonly<Record<string, string>>;
  /**
   * How far the scale of such a chart goes: up to the biggest number, to the biggest `sum` of a mark, to both `sides` of
   * zero for the first and the second number, or from a little under the smallest to a little over the biggest (`span`).
   */
  readonly ends?: "most" | "sum" | "sides" | "span";
  /** Only there on a part that fits, or that doesn't. */
  readonly when?: string;
  readonly unless?: string;
  /** Only there while the widget has the look of its page: a colored one takes its own color for it. */
  readonly page?: boolean;
  /** Only one row has it. */
  readonly one?: boolean;
  /** The thing that belongs to the row, such as its ring, takes it too. */
  readonly twin?: boolean;
  /** The row before takes the value of this one here. */
  readonly next?: string;
  /** A second place that has the same value. */
  readonly mirror?: string;
  /** Attributes of the widget that go with it, and what of its style goes away. */
  readonly brings?: Readonly<Record<string, string>>;
  readonly drops?: readonly string[];
  /** A button that says something else while the switch is on: its name and its icon. */
  readonly turns?: {
    readonly on: string;
    readonly yes: readonly [name: string, icon: string];
    readonly no: readonly [name: string, icon: string];
  };
}

/** A bar or a ring that follows the number beside it. */
export type Follow =
  | {
      /** The rows, or the widget itself if it is left out. */
      readonly in?: string;
      /** Where the number is. */
      readonly read: string;
      /**
       * The part that follows, a variable of the row, or `twin` for the thing that belongs to the row. A variable with a
       * `#` is kept on the list, with the place of the row for the `#`.
       */
      readonly to: string;
      /**
       * A share of 100, of all rows together, of the first one or of the biggest. `number` takes the number as it is,
       * and `letters` counts its letters.
       */
      readonly by: "percent" | "sum" | "first" | "most" | "number" | "letters";
      /** The variable of a twin that is no meter. */
      readonly set?: string;
    }
  | {
      readonly in: string;
      /** Two ends on one scale for all rows: where each number is, and its variable. */
      readonly by: "scale";
      readonly to: string;
      readonly low: readonly [read: string, variable: string];
      readonly high: readonly [read: string, variable: string];
    };

export interface About {
  readonly title: string;
  /** A group that is new shows up by itself. */
  readonly group: string;
  /** It stands first in its group; the others follow by name. */
  readonly first?: boolean;
  /** It is another design of a widget, such as `number`, and this is how the design is called. */
  readonly design?: { readonly of: string; readonly name: string };
  /** What it shows, in a sentence. */
  readonly text: string;
  /** Other words people search for. */
  readonly find: string;
  /** The parts of Abgin it is made of, by the names of their stylesheets. */
  readonly needs: readonly string[];
  /** What runs it: `autoInit` for Abgin's own parts, and the name its own file exports. */
  readonly script?: string;
  /** The look it is shown in first: how, the color, and the turn of the other colors. Null is the page's look. */
  readonly look: readonly [how: "tint" | "sweep" | "glow", color: string, turn: number] | null;
  /** What it says with nothing to show, and when something went wrong. */
  readonly empty?: string;
  readonly error?: string;
  /** The sample, as on its page of the docs, in medium and in the look of the page. `{month}` is this month. */
  readonly html: string;
  /** A better name for a field, by its selector. */
  readonly names?: Readonly<Record<string, string>>;
  /** Parts people may leave out. */
  readonly show?: Readonly<Record<string, string>>;
  /** Settings of the whole widget. */
  readonly options?: readonly Setting[];
  /** Settings of one row. */
  readonly rows?: readonly Setting[];
  /** How many rows it has room for, if one more would break it. */
  readonly most?: number;
  /** Settings of Abgin's parts that do nothing here, by their labels in the generator, such as "Corners". */
  readonly without?: readonly string[];
  readonly follow?: readonly Follow[];
  /** Things in the same order as the rows, such as the ring of each. */
  readonly twins?: string;
  /** What its script writes: a selector or a variable. Nobody is asked for it. */
  readonly written?: readonly string[];
  /** Icons that fit this widget best, by name. */
  readonly icons?: Readonly<Record<string, string>>;
  /** What its script reads from the language, for which people may want another choice. */
  readonly speaks?: readonly ("hours" | "calendar")[];
}
