// The objects in the samples of Move, so that the pages about it are drawn alike.

/** Where an object stands, and how wide it is, all in rem. */
export type Place = readonly [x: number, y: number, width?: number];

const styleOf = ([x, y, width]: Place, more = "") =>
  `--ab-move-x: ${String(x)}rem; --ab-move-y: ${String(y)}rem${width ? `; inline-size: ${String(width)}rem` : ""}${more && `; ${more}`}`;

const nameOf = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, "-");

/** A card with a title and a line. `extra` stands beside `data-move`, and `more` in its style. */
export const note = (title: string, text: string, place: Place, extra = "", more = "") =>
  `  <article class="card card-sm" data-move="${nameOf(title)}"${extra} aria-label="${title}"
    style="${styleOf(place, more)}">
    <div class="card-body">
      <h3 class="card-title">${title}</h3>
      <p>${text}</p>
    </div>
  </article>`;

/** An icon with its name, as on a desk. */
export const icon = (name: string, title: string, place: Place, extra = "") =>
  `  <div class="tile" data-move="${nameOf(title)}"${extra} aria-label="${title}" style="${styleOf(place)}">
    <span class="tile-media" aria-hidden="true">{{${name}}}</span>
    <span class="tile-label">${title}</span>
  </div>`;

/** A tile of a grid, which gets its place and its size there. `span` is how many columns it takes, and rows. */
export const tile = (title: string, text: string, span = "") =>
  `  <article class="card card-sm" data-move="${nameOf(title)}"${span && ` data-move-span="${span}"`} aria-label="${title}">
    <div class="card-body">
      <h3 class="card-title">${title}</h3>
      <p>${text}</p>
    </div>
  </article>`;

/** An area with objects in it. `name` is what a screen reader calls it. */
export const area = (name: string, height: number, attributes: string, objects: readonly string[]) =>
  `<div class="move-area"${attributes && " " + attributes} aria-label="${name}" style="block-size: ${String(height)}rem">
${objects.join("\n")}
</div>`;

/** The small desk of a tile, on the page of all components. */
export const board = (objects: readonly string[]) =>
  `<div class="move-area" aria-label="Desk" style="inline-size: 14.5rem; block-size: 12.5rem">
${objects.join("\n")}
</div>`;
