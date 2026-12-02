// Measurement helpers for browser tests (classic script, no build step). Colors are converted to sRGB by
// painting them on a canvas, so every browser's own color serialization is irrelevant to the comparison.

(() => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  /** [r, g, b] in 0-255 and alpha in 0-1 for any CSS color the browser accepts. */
  function rgba(color) {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "#000";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  }

  function luminance([r, g, b]) {
    const channel = (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  function ratio(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** `top` (rgba) composited over an opaque `bottom` ([r, g, b]). */
  function over(top, bottom) {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a));
  }

  /** Text contrast of an element over its own background, composited on black and on white backdrops. */
  function textContrast(element) {
    const style = getComputedStyle(element);
    const fg = rgba(style.color);
    const bg = rgba(style.backgroundColor);
    const onBlack = over(bg, [0, 0, 0]);
    const onWhite = over(bg, [255, 255, 255]);
    return {
      alpha: bg[3],
      black: ratio(over(fg, onBlack), onBlack),
      white: ratio(over(fg, onWhite), onWhite),
    };
  }

  window.probe = { rgba, luminance, ratio, over, textContrast };
})();
