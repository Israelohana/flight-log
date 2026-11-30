// Runs before every build (npm "prebuild"): lists the RIDY screenshots in public/ridy
// so the flagship page never has to read the file system at request time.
import { readdirSync, writeFileSync } from "node:fs";

let files = [];
try {
  files = readdirSync("public/ridy").filter((f) => /\.(webp|png|jpe?g|avif)$/i.test(f));
} catch {}
writeFileSync("lib/screens.generated.json", JSON.stringify(files.sort(), null, 2) + "\n");
console.log(`RIDY screens: ${files.length}`);
