export function split(totalCents, people) {
  const share = Math.floor(totalCents / people);
  const shares = Array(people).fill(share);
  shares[0] += totalCents - share * people;
  return shares;
}
