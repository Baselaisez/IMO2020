// Altın yıldızın WebGL'siz tarayıcılar için yedek resmini üretir:
// js/yildiz.js'i durağan duruşta çizer, img/hizb-yildiz.webp olarak kaydeder.
// Kullanım: node menekseilim-kaynak/yildiz-kapak.js   (Playwright gerekir)
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const site = path.join(__dirname, "..", "menekseilim-site");
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await p.setContent('<div data-yildiz3d style="width:240px;height:240px;position:relative"></div>');
  await p.evaluate(() => { window.__yildizKapak = true; });
  await p.addScriptTag({ path: path.join(site, "js", "yildiz.js") });
  const veri = await p.evaluate(() => {
    const c = document.querySelector("[data-yildiz3d] canvas");
    return c ? c.toDataURL("image/webp", 0.9) : null;
  });
  await b.close();
  if (!veri) { console.error("WebGL çizemedi"); process.exit(1); }
  const hedef = path.join(site, "img", "hizb-yildiz.webp");
  fs.writeFileSync(hedef, Buffer.from(veri.split(",")[1], "base64"));
  console.log("yazıldı:", path.relative(path.join(site, ".."), hedef), fs.statSync(hedef).size, "bayt");
})();
