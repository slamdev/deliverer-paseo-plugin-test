// The betas of a version, which its release takes away.
import { execFileSync } from "node:child_process";

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" });

export function listBetas(version) {
  const releases = JSON.parse(gh("api", "repos/{owner}/{repo}/releases?per_page=100"));
  return releases
    .filter(({ prerelease, tag_name: tag }) => prerelease && tag.startsWith(`${version}-beta-`))
    .map(({ tag_name: tag, assets }) => ({ tag, files: assets.map(({ name }) => name) }));
}

export const deleteBeta = ({ tag }) => gh("release", "delete", tag, "--yes", "--cleanup-tag");
