import { fileURLToPath } from "node:url";
// Print only the snippet. Never touch the user's other desktop servers.
console.log(
  JSON.stringify(
    {
      mcpServers: {
        "twiggy-demo": {
          command: process.execPath,
          args: [
            fileURLToPath(new URL("./desktop-bridge.mjs", import.meta.url)),
          ],
        },
      },
    },
    null,
    2,
  ),
);
