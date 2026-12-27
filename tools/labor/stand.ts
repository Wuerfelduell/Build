import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";
import { cache, git } from "./messen.ts";

const eingaben = ["src", "content", "tools/pruefstand/welten.ts", "tools/lauf-cli.ts", "tools/spaet-bot.ts", "package.json"];
export const commitVon = (ref: string) => git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}");

// Auch ein Checkout während einer langen Messung darf die Ergebnisse nicht
// vermischen. Die Dateien in der Arbeitskopie werden dabei nie ausgecheckt.
export function festhalten(ref: string) {
  const commit = commitVon(ref);
  mkdirSync(cache, { recursive: true });
  const root = mkdtempSync(resolve(cache, "stand-"));
  const entfernen = () => rmSync(root, { force: true, recursive: true });
  try {
    const archiv = execFileSync("git", ["archive", commit, "--", ...eingaben.filter(x => git("ls-tree", commit, "--", x))], { maxBuffer: 128 * 1024 ** 2 });
    execFileSync("tar", ["-xf", "-", "-C", root], { input: archiv });
    cpSync("tools/labor", resolve(root, "tools/labor"), { recursive: true });
    mkdirSync(resolve(root, "tools/.cache"), { recursive: true });
    const welten = resolve("tools/.cache/pruefstand");
    mkdirSync(welten, { recursive: true });
    symlinkSync(welten, resolve(root, "tools/.cache/pruefstand"), "junction");
    return { root, commit, entfernen };
  } catch (e) { entfernen(); throw e; }
}

export function spielstand() {
  const basis = git("log", "-1", "--format=%H", "--first-parent", "--", ...eingaben.filter(x => x !== "package.json"));
  if (git("status", "--porcelain", "--", ...eingaben.filter(x => x !== "package.json")))
    throw new Error("Uncommittete Spieländerungen. Bitte zuerst als festen Stand sichern.");
  return basis;
}
