import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const result = await build({
  entryPoints: ["cart-widget.mjs"],
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
});
const code = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
writeFileSync(
  "dist/cart.html",
  '<!doctype html><meta charset="utf-8"><style>body{font:16px system-ui;color:#204332;background:#f5f7ef;padding:18px;border-radius:18px}button{background:#204332;border:none;color:white;padding:10px 16px;border-radius:13px;margin-top:16px}</style><h3>Twiggy · Your cart</h3><section></section><button>Refresh cart</button><script>' +
    code +
    "</script>",
);
