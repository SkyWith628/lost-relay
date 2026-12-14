// Netlify build entry. One Netlify site serves five origins: the main branch is
// Lost Relay (lost-relay.netlify.app) and each desk branch is a branch deploy on its
// own origin (<desk>--lost-relay.netlify.app). A desk branch is main plus one commit that
// adds sites/relay/SITE naming the desk: Netlify reuses a build when two branches point at the
// same commit, so BRANCH alone is not enough. See scripts/push_sites.sh.
//
// Usage (from the repository root): node scripts/netlify_build.mjs [site]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const deploy = JSON.parse(readFileSync(join(ROOT, "deploy.json"), "utf8")).public;
const desks = Object.keys(deploy.desks);

/**
 * Pick the site to publish from the argument or the branch.
 *
 * :param arg: The site id given on the command line, if any.
 * :param branch: The git branch Netlify builds.
 * :return: "relay" or a desk id.
 */
export function siteFor(arg, branch) {
  const wanted = arg || (branch && branch !== "main" ? branch : "relay");
  if (wanted !== "relay" && !desks.includes(wanted)) {
    throw new Error(`No site for "${wanted}". Use main or one of: ${desks.join(", ")}.`);
  }
  return wanted;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const siteFile = join(ROOT, "sites", "relay", "SITE");
  const fromFile = existsSync(siteFile) ? readFileSync(siteFile, "utf8").split("\n")[0].trim() : "";
  const site = siteFor(process.argv[2] || fromFile, process.env.BRANCH);
  execFileSync("node", ["scripts/build_desks.mjs"], { cwd: ROOT, stdio: "inherit" });
  execFileSync("node", ["scripts/build_relay.mjs"], { cwd: ROOT, stdio: "inherit" });
  const out = join(ROOT, "sites", "relay", "public");
  rmSync(out, { recursive: true, force: true });
  cpSync(join(ROOT, "dist", site), out, { recursive: true });
  console.log(`published dist/${site} for branch ${process.env.BRANCH ?? "(none)"}`);
}
