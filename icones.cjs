const { chromium } = require("playwright"),
  fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage();
    const svg = fs.readFileSync("assets/chez-nous.svg", "utf8");
    for (const n of [1024, 512, 192, 180, 48, 72, 96, 144]) {
      await page.setViewportSize({ width: n, height: n });
      await page.setContent(
        "<style>body{margin:0}svg{display:block;width:100%;height:auto}</style>" +
          svg,
      );
      await page.screenshot({ path: "assets/chez-" + n + ".png" });
    }
  } finally {
    await browser.close();
  }
})();
