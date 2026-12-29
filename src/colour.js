const RED = "\u001b[31m";
const RESET = "\u001b[39m";

const isPlain = Boolean(process.env.NO_COLOR || process.env.CI);

export function inRed(text) {
  return isPlain ? text : `${RED}${text}${RESET}`;
}
