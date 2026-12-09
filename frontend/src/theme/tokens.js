import source from '../../design/design-tokens.json';

export const tokens = Object.freeze({
  ...source,
  color: source.color,
  space: source.space,
  radius: source.radius,
  font: source.font,
  borderWidth: Object.freeze({
    hairline: 1,
    focus: 2,
    safetyRail: 4,
  }),
  elevation: Object.freeze({
    none: 0,
  }),
});
