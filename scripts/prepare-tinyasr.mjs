import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const rev = "388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454";
const manifest = [];
const expected = JSON.parse(await readFile("src/lib/ai/tinyasr-assets.json", "utf8"));
for (const [path, id] of Object.entries({
  "web/tinyasr.wasm": "6c9551ff018670cd817e98622a7c37583d1b3834",
  "models/en-es-it-pt.tzf.gz": "fa7fd4dd5521159511303a93b307cef17dfbd7b7",
  "models/silero_vad.onnx.gz": "a7c248644718ed29544de783889463a292995045",
})) {
  const name = path.split("/")[1];
  const dest = "public/tinyasr/" + name;
  const data = await readFile(dest).catch(async () => {
    const response = await fetch(
      "https://raw.githubusercontent.com/dkaraush/tinyasr/" + rev + "/" + path,
    );
    if (!response.ok) throw Error(path);
    return Buffer.from(await response.arrayBuffer());
  });
  if (
    createHash("sha1")
      .update("blob " + data.length + "\0")
      .update(data)
      .digest("hex") !== id
  )
    throw Error("Invalid blob " + name);
  if (createHash("sha256").update(data).digest("hex") !== expected.find(a => a.url === "/tinyasr/" + name)?.sha) throw Error("Invalid SHA-256 " + name);
  await writeFile(dest, data);
  manifest.push({
    url: "/tinyasr/" + name,
    size: data.length,
    sha: createHash("sha256").update(data).digest("hex"),
  });
}
await writeFile(
  "src/lib/ai/tinyasr-assets.json",
  JSON.stringify(manifest, null, 2) + "\n",
);
