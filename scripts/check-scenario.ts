import { closeSync, constants, lstatSync, openSync, opendirSync, readSync } from "node:fs";
import { join, resolve } from "node:path";
import { SCENARIO_LIMITS } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { ScenarioFiles, ScenarioInputError } from "@skald/sheet-sdk/modules/scenarios/domain/public-submission";
import { isSafePackagePath } from "@skald/sheet-sdk/modules/scenarios/domain/source";
import { checkScenario, diagnostic } from "./scenario-report";

function directory(root: string) {
  const source = new ScenarioFiles();
  let entries = 0;
  function visit(path: string) {
    const absolute = join(root, path);
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new ScenarioInputError(`${absolute}: link not allowed`);
    if (stat.isDirectory()) {
      const dir = opendirSync(absolute);
      try {
        for (let item = dir.readSync(); item; item = dir.readSync()) {
          // Finder leaves these behind; the ZIP reader skips them too.
          if (item.name === ".DS_Store") continue;
          const child = path ? `${path}/${item.name}` : item.name;
          if (++entries > SCENARIO_LIMITS.zipEntries || !isSafePackagePath(child)) {
            throw new ScenarioInputError(`${child}: invalid path or too many entries`);
          }
          visit(child);
        }
      } finally {
        dir.closeSync();
      }
      return;
    }
    if (!path || !stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o111)) {
      throw new ScenarioInputError(`${absolute}: expected a regular non-executable file without links`);
    }
    source.add(path, stat.size, () => {
      const fd = openSync(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const bytes = Buffer.alloc(stat.size + 1);
        let offset = 0;
        while (offset < bytes.length) {
          const count = readSync(fd, bytes, offset, bytes.length - offset, null);
          if (!count) break;
          offset += count;
        }
        return bytes.subarray(0, offset);
      } finally {
        closeSync(fd);
      }
    });
  }
  visit("");
  return source;
}

if (import.meta.main) {
  const [dir, ...extra] = process.argv.slice(2);
  if (!dir || extra.length) {
    diagnostic("usage: bun run check:scenario <directory>");
    process.exit(2);
  }
  try {
    if (!await checkScenario(directory(resolve(dir)), dir)) process.exitCode = 1;
  } catch (error) {
    diagnostic(`${dir}: ${error}`);
    process.exitCode = 1;
  }
}
