// NO_COLOR turns colours off, as in other tools.
const isPlain = Boolean(process.env.NO_COLOR);

export function red(text) {
  return isPlain ? text : `\x1b[31m${text}\x1b[39m`;
}
