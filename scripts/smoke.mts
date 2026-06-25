/* Ad-hoc runtime smoke test: tsx src/render/engine.test.mts */
import { sampleReport } from '../src/model/sample.ts';
import { resolveAllSources } from '../src/data/index.ts';
import { renderReport } from '../src/render/engine.ts';
import { evaluate, emptyScope } from '../src/expression/index.ts';

async function main() {
  // 1. Expression engine sanity.
  const s = emptyScope();
  s.variables = { x: 10 };
  const checks: Array<[string, unknown]> = [
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['"a" & "b" & 3', 'ab3'],
    ['Upper("hello")', 'HELLO'],
    ['If(x > 5, "big", "small")', 'big'],
    ['Round(3.14159, 2)', 3.14],
    ['Format(1234.5, "C2")', '$1,234.50'],
    ['2 ^ 10', 1024],
    ['Sum([1,2,3,4])', null], // aggregate over array literal -> no source -> null
  ];
  for (const [expr, want] of checks) {
    const got = evaluate(expr, s).value;
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${expr} => ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`);
  }

  // 2. Render the sample report.
  const report = sampleReport();
  const bundle = await resolveAllSources(report);
  const out = renderReport(report, bundle);
  console.log(`\nPages: ${out.pages.length}`);
  console.log(`Warnings: ${out.warnings.length ? out.warnings.join('; ') : 'none'}`);
  for (const page of out.pages) {
    console.log(`  Page ${page.index}: ${page.bands.length} bands, ${page.width.toFixed(0)}x${page.height.toFixed(0)}px`);
    const dataBands = page.bands.filter((b) => b.type === 'Data');
    console.log(`    data rows on page: ${dataBands.length}`);
  }
  // Print a few resolved texts from the first data band.
  const firstData = out.pages[0].bands.find((b) => b.type === 'Data');
  console.log('\nFirst data row resolved texts:');
  for (const box of firstData?.boxes ?? []) {
    if (box.text) console.log(`   "${box.text}"`);
  }
  const summary = out.pages.at(-1)?.bands.find((b) => b.type === 'ReportSummary');
  console.log('\nSummary texts:');
  for (const box of summary?.boxes ?? []) {
    if (box.text) console.log(`   "${box.text}"`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
