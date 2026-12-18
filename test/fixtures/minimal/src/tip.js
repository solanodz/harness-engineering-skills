export function tip(billCents, percent) {
  return Math.round((billCents * percent) / 100);
}
