export const FACTS = [
  "After 50, unused muscle fades faster. Two or three lifting days a week pushes back.",
  "Bone stays stronger when muscle tugs on it. Walking helps. Lifting covers what walking misses.",
  "Strong legs steady the knees and hips on stairs, curbs, and getting out of a chair.",
  "Muscle is a big place the body uses blood sugar. Strength work supports a healthy metabolism.",
  "You do not need a max lift. A weight that feels challenging, with a few reps left, is enough.",
  "Tendons adapt slower than muscle. Steady weeks beat a rare all-out day.",
  "Rest days are when the work turns into strength. A packed bag makes tomorrow easier.",
  "Leg and grip strength show up in studies of healthy aging. Groceries and stairs count too.",
  "Stronger legs improve balance. That means fewer stumbles in ordinary life.",
  "Joints like the muscles that support them. Slow strength work is kind to hips and shoulders.",
  "Thirty honest minutes beats waiting for a perfect hour. Short days still count.",
  "Sleep and a protein-rich meal help the muscles you trained actually rebuild.",
  "A stronger upper back helps you stand taller and keeps shoulders happier day to day.",
  "Regular lifting can support healthy blood pressure, along with walking. It does not replace prescribed medicine.",
  "People in their 60s and 70s still get stronger. Losing muscle is common, and it is not a rule.",
  "A gym bag by the door is a decision already made. That is often the hardest part.",
];

export function factForDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const start = Date.UTC(y, 0, 1);
  const day = Math.floor((Date.UTC(y, (m || 1) - 1, d || 1) - start) / 86400000);
  const index = Math.abs(day + (y || 0)) % FACTS.length;
  return FACTS[index] ?? FACTS[0];
}

export function reminderCopy(workoutTitle: string, fact: string): { title: string; body: string } {
  const title = `Tomorrow: ${workoutTitle}`.slice(0, 78);
  const body = `Pack your gym bag, shoes, and clothes for Vim + Vigor Reserve. ${fact}`.slice(0, 300);
  return { title, body };
}
