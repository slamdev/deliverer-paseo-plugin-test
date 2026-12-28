// Prints what the release changes once this pull request is merged.
import { listBetas } from "./betas.js";

const version = process.env.VERSION;
const betas = listBetas(version);
const lines = betas.map(
  ({ tag, files }) => `- **Deletes** the pre-release \`${tag}\`, its tag and ${files.length > 0 ? `its files: ${files.map((file) => `\`${file}\``).join(", ")}` : "no files"}`,
);
console.log(`<!-- release plan -->
**What the release of this merge changes**, as of ${process.env.HEAD}

- Creates the release \`${version}-<merge commit>\`
${lines.length > 0 ? lines.join("\n") : "- Deletes nothing"}`);
