import { createRequire } from "node:module";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** Contraste, nomes de botões, rótulos: falha se algo grave aparecer na tela. */
export async function acessivel(pg, onde) {
  if (!(await pg.evaluate(() => !!window.axe))) await pg.addScriptTag({ path: axe });
  const ruins = await pg.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"], resultTypes: ["violations"] });
    return r.violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message ?? "")).join(" | ")}`);
  });
  if (ruins.length) throw new Error(`${onde}: ${ruins.join("\n")}`);
}
