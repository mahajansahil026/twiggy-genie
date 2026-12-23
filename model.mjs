import { createHash } from "node:crypto";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
async function install(model, revision, hashes) {
  const dir = "data/models/" + model + "/";
  mkdirSync(dir + "onnx", { recursive: true });
  for (const [name, expected] of Object.entries(hashes)) {
    const path = dir + name;
    let bytes;
    if (existsSync(path)) bytes = readFileSync(path);
    else {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const response = await fetch(
            "https://huggingface.co/" +
              model +
              "/resolve/" +
              revision +
              "/" +
              name,
            { signal: AbortSignal.timeout(180000) },
          );
          if (!response.ok)
            throw Error("Download failed: HTTP " + response.status);
          bytes = Buffer.from(await response.arrayBuffer());
          break;
        } catch (err) {
          if (attempt === 3) throw err;
          await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
        }
      }
    }
    if (
      createHash("sha256").update(bytes).digest("hex").toUpperCase() !==
      expected.toUpperCase()
    )
      throw Error("Model checksum mismatch " + name);
    if (!existsSync(path)) writeFileSync(path, bytes);
  }
  console.log(model, "files verified");
}
await install("Xenova/all-MiniLM-L6-v2", "main", {
  "config.json":
    "7135149F7CFFA1A573466C6E4D8423ED73B62FD2332C575BF738A0D033F70DF7",
  "tokenizer_config.json":
    "9261E7D79B44C8195C1CADA2B453E55B00AEB81E907A6664974B4D7776172AB3",
  "tokenizer.json":
    "DA0E79933B9ED51798A3AE27893D3C5FA4A201126CEF75586296DF9B4D2C62A0",
  "onnx/model_quantized.onnx":
    "AFDB6F1A0E45B715D0BB9B11772F032C399BABD23BFC31FED1C170AFC848BDB1",
});
await install(
  "Xenova/flan-t5-small",
  "311454e83bc784267fd7eef5940ee854144abbec",
  {
    "config.json":
      "a405fa336368f00e595e3a3f8f445e0318996f6d277008df11a577425a58e28d",
    "tokenizer_config.json":
      "8463612fde6595bf924e405f08192e1c58887e71332db2b9b287052dd3e180e1",
    "tokenizer.json":
      "d7af4599a1914d04aaf44839418757f40ccca4c78033edeba369484978378335",
    "generation_config.json":
      "6a6163360ca1826ba86f43d38af8d46d960b14a43090b619a5604e0b0bbf896c",
    "onnx/encoder_model_quantized.onnx":
      "968ce399b8dcdfd4c36833db51e9f78f327f7272ee9e2777fc2b3c8693208e90",
    "onnx/decoder_model_merged_quantized.onnx":
      "73e2e942503221d7844715a8d824f68d8a2e878483f1c923849c177f0c441df1",
  },
);
// Optional research weights, excluded from the production Docker build.
if (process.argv.includes("--base"))
  await install(
    "Xenova/flan-t5-base",
    "c6a1b98a4a35e1063d88edaceef4dc52cf3b2784",
    {
      "config.json":
        "ED21C7F9B9A5453FF84CA8858CDB11ED15E52E4DBAFA07DF096745688206263C",
      "generation_config.json":
        "6A6163360CA1826BA86F43D38AF8D46D960B14A43090B619A5604E0B0BBF896C",
      "tokenizer_config.json":
        "8463612FDE6595BF924E405F08192E1C58887E71332DB2B9B287052DD3E180E1",
      "tokenizer.json":
        "D7AF4599A1914D04AAF44839418757F40CCCA4C78033EDEBA369484978378335",
      "onnx/encoder_model_quantized.onnx":
        "ea3f6bf594f5e4133311a59d54d3471ae2440bbe613bca398248c2bd32a5b6ec",
      "onnx/decoder_model_merged_quantized.onnx":
        "92efb296407104c5723ff0719fbcee97eb980b4e9e9b6d04fba7ef35f67f408c",
    },
  );
