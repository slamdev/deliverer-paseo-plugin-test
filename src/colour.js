// The variables that turn colours off, as in other tools.
const isPlain = ["NO_COLOR", "CI"].some((name) => process.env[name]);

export function red(text) {
  return isPlain ? text : `\x1b[31m${text}\x1b[39m`;
}
