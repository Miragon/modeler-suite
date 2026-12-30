/**
 * What egon-core's text renderer draws every label with: the suite's typeface in egon-core's own
 * sizes, which the geometry of an `.egn` file is made for. SVG text does not inherit the
 * container's font, so each label names the family (guide §4).
 */
export const STORY_TEXT_STYLE = Object.freeze({
  defaultStyle: Object.freeze({
    fontFamily: "'Geist Variable', 'Geist', ui-sans-serif, system-ui, sans-serif",
  }),
});
