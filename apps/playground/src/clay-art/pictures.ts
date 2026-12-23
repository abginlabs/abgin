// Clay's pictures in the gallery's samples. Where a sample has room for a picture (an avatar, a card, a carousel
// slide, an empty state, a hero, a list row's tile, a tile), Clay shows one of its own, drawn for it (the SVGs beside this
// file). Each picture is marked data-clay-art and shows only in Clay (pictures.css), so a sample keeps its place when
// the gallery switches style without building it again. The gallery's own dressing: the pictures don't ship with the
// style.

const FILES = import.meta.glob<string>("./*.svg", { query: "?url", import: "default", eager: true });
const url = (name: string): string => FILES[`./${name}.svg`] ?? "";

/** The pictures, in the order each kind of place takes them. */
const AVATARS = ["planet", "rocket", "plant", "star", "heart"];
const CARDS = ["rocket", "book", "trophy", "palette", "flask", "music", "puzzle", "numbers"];
const SLIDES = ["plant", "flask", "palette", "star"];
const COLORS = ["neutral", "primary", "secondary", "accent", "info", "success", "warning", "error"];
const ROWS = ["planet", "music", "heart", "star", "book", "plant"];
/** A tile's picture follows its label; others take turns. */
const TILES: Readonly<Record<string, string>> = { music: "music", garden: "plant", space: "planet" };
const TILE_TURNS = ["book", "flask", "numbers", "palette", "puzzle", "trophy"];

const picture = (name: string, className = ""): HTMLImageElement => {
  const image = document.createElement("img");
  image.src = url(name);
  image.alt = "";
  image.dataset["clayArt"] = name;
  if (className) image.className = className;
  return image;
};

/** Puts Clay's pictures into a sample's markup. */
export function dress(root: DocumentFragment | Element): void {
  let n = 0;
  for (const avatar of root.querySelectorAll(".avatar")) {
    // A count such as +2 and an avatar that already has a picture keep theirs.
    if (avatar.matches("img") || avatar.querySelector("img, svg, video") || avatar.textContent.trim().startsWith("+"))
      continue;
    // The initials, which show while the picture loads, keep their own element, so they stay centered by their letters.
    for (const node of [...avatar.childNodes])
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const initials = document.createElement("span");
        node.replaceWith(initials);
        initials.append(node);
      }
    avatar.append(picture(AVATARS[n++ % AVATARS.length] ?? "planet"));
  }
  for (const card of root.querySelectorAll(".card:not(.carousel-item)")) {
    if (card.querySelector(".card-media")) continue;
    // Each color of card has its own picture.
    const color = COLORS.findIndex((each) => card.classList.contains(`card-${each}`));
    card.prepend(picture(CARDS[(color + 1) % CARDS.length] ?? "rocket", "card-media"));
  }
  n = 0;
  for (const slide of root.querySelectorAll(".carousel-item.card")) {
    slide.prepend(picture(SLIDES[n++ % SLIDES.length] ?? "plant", "card-media"));
  }
  for (const icon of root.querySelectorAll(".empty-state > .empty-state-icon")) {
    icon.before(picture("planet", "empty-state-icon"));
  }
  // The hero is hills at sunrise, as its label says, in clay.
  for (const media of root.querySelectorAll("div.hero-media")) {
    media.append(picture("hills"));
  }
  n = 0;
  for (const tile of root.querySelectorAll(".list-leading")) {
    tile.append(picture(ROWS[n++ % ROWS.length] ?? "planet"));
  }
  n = 0;
  for (const media of root.querySelectorAll(".tile-media")) {
    const label = media.closest(".tile")?.querySelector(".tile-label")?.textContent.trim().toLowerCase() ?? "";
    media.append(picture(TILES[label] ?? TILE_TURNS[n++ % TILE_TURNS.length] ?? "book"));
  }
}
