import { createHash } from "node:crypto";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
const zip = "twiggy_genie_v1.zip";
if (!existsSync(zip)) {
  const res = await fetch(
    "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip",
  );
  if (!res.ok) throw Error("Dataset download failed");
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
}
if (
  createHash("sha256").update(readFileSync(zip)).digest("hex") !==
  "c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f"
)
  throw Error("Dataset checksum mismatch");

const files = unzipSync(readFileSync(zip));
export const read = (name: string) =>
  JSON.parse(strFromU8(files["twiggy_genie_v1/" + name + ".json"]));
