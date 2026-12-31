# Tiny widgets

One fact in a very small place: a bar at the top, a side menu, the head of a page. There are two shapes, a circle and a
strip. Read [Widgets](README.md) first for how to load them, then add one file for both:

```css
@import "@abgin/abgin/widgets/tiny.css";
```

They need no script. They take the style, the theme and [the color](README.md#colors) of any other widget.

## Circle

A sign and a short value, or two short words.

```html
<article class="card widget widget-circle" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Orders today</h3>
    <svg aria-hidden="true">…</svg>
    <p class="widget-value">38</p>
  </div>
</article>
```

The title is out of sight, and screen readers say it. Everyone else sees no title, so the sign has to say
what the number is. Four letters fit in the value: `38`, `21°`, `$12k`.

For a goal, put a round [meter](../components/meter.md) in it. It becomes a ring at the edge:

```html
<h3 class="widget-title">Goal</h3>
<meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Goal"></meter>
<p class="widget-value">72%</p>
```

The [analog clock](analog-clock.md) fits too. Give it both classes, `widget-circle widget-analog-clock`.

In Clay, a circle is a square with round corners, as all round things there.

## Strip

One line: a sign, a name and a value.

```html
<article class="card widget widget-strip" data-surface="bar">
  <div class="widget-body">
    <svg aria-hidden="true">…</svg>
    <h3 class="widget-title">Sales</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note">+12%</p>
  </div>
</article>
```

It is as wide as its words and as high as a button. In a narrow place the name gets shorter, and the value never does.

| In a strip | What it does |
|---|---|
| `<i class="widget-fill" style="--ab-strip-share: 0.64"></i>` | The strip fills behind its words, for an upload. Write the value in words too |
| `<svg class="widget-spark" viewBox="0 0 56 20">` | A small line you draw, for the way a value took |
| `<div class="avatar-group avatar-xs">` | Up to three people |

## Change them

| Variable | What it changes |
|---|---|
| `--ab-circle-size` | How wide a circle is: 4.5rem |
| `--ab-strip-size` | How high a strip is. Without it, as high as a button |
| `--ab-strip-share` | How far the strip is filled, from `0` to `1` |
| `--ab-strip-color` | The color of the fill |

A title that is [a link](README.md#a-whole-widget-as-a-link) makes the whole circle or strip a link.
