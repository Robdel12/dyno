/**
 * @guide coverage Code coverage
 * Did a checkout test hit the expired card branch? Run `npx dyno --coverage` to find out. Then check whether the test actually looked for the error message.
 *
 * ## Instrument your app
 *
 * Use your Istanbul plugin when `process.env.DYNO_COVERAGE === '1'`. Dyno sets that flag on servers it starts. If you reuse a server, make sure it’s already serving instrumented code.
 *
 * Or call Dyno’s Node helper after compiling to JavaScript and before bundling. Pass the compiler’s source map.
 *
 * ```js
 * import { instrumentCoverage } from '@dyno-test/dyno/coverage';
 *
 * let result = instrumentCoverage({
 *   code: compiled.code,
 *   filename: absoluteModulePath,
 *   inputSourceMap: compiled.map,
 * });
 * // Serve result.code, preserve result.map, and save result.coverage in your baseline.
 * ```
 *
 * The helper uses `globalThis`. You don’t need `unsafe-eval` in your CSP.
 *
 * ## Include files you never visit
 *
 * Instrument every module, including lazy routes. Before the server starts, save each result’s `coverage` under its `path` in one JSON file. That’s your baseline. Build it alongside the app and include `sourcesContent` so Dyno can spot stale code.
 *
 * ```js
 * export default {
 *   webServer: { command: 'npm run dev', url: 'http://127.0.0.1:3000' },
 *   coverage: {
 *     baseline: '.dyno/coverage-baseline.json',
 *     include: ['src/**'],
 *     exclude: ['src/**\/*.test.*'],
 *     reporters: ['text', 'html', 'lcov', 'json'],
 *     thresholds: { lines: 80, branches: 70 },
 *   },
 * };
 * ```
 *
 * Paths start at the config directory. Filters match original source files. Without a baseline, only loaded files count toward the totals and thresholds.
 *
 * Coverage is off by default. Use `--coverage` for one run or set `coverage.enabled` to `true`. Override it with `--no-coverage`.
 *
 * Try the [example](../examples/coverage) with `node bin/dyno.js --config examples/coverage/dyno.config.js --coverage`.
 *
 * ## Saved coverage
 *
 * Open `coverage/` in the run report. Choose `text`, `html`, `lcov`, `json` or `json-summary`. Include `sourcesContent` for original source in HTML. Missing a threshold fails the run.
 *
 * Dyno collects from the main app window in managed and manual runs. Frames, workers and server code need their own collectors. Collection errors fail the command but keep completed results. A crash can leave gaps.
 */

import { isAbsolute } from 'node:path';
import { createInstrumenter, readInitialCoverage } from 'istanbul-lib-instrument';

/**
 * A version 3 source map from the app's compiler. Include source content to keep the HTML report portable and identify source changes.
 *
 * @api CoverageSourceMap
 */
/**
 * Istanbul counters and source locations for one JavaScript module. A fresh helper result has zero hits and can be saved in an all-files baseline.
 *
 * @api CoverageFile
 */
/**
 * JavaScript source, its absolute module filename, and an optional compiler source map.
 *
 * @api CoverageInstrumentOptions
 */
/**
 * Instrumented JavaScript, its composed source map, and the module's zero-hit Istanbul coverage entry.
 *
 * @api CoverageInstrumentResult
 */
/**
 * @api instrumentCoverage
 * In Node, instrument one compiled JavaScript module before bundling. Pass its source map. Your build reads the files and writes the baseline.
 */
export function instrumentCoverage({ code, filename, inputSourceMap } = {}) {
  if (typeof code !== 'string') throw new TypeError('Coverage instrumentation needs JavaScript code.');
  if (typeof filename !== 'string' || !isAbsolute(filename) || filename.includes('\0'))
    throw new TypeError('Coverage instrumentation needs an absolute module filename.');
  if (inputSourceMap !== undefined && inputSourceMap !== null) {
    if (
      typeof inputSourceMap !== 'object' ||
      inputSourceMap.version !== 3 ||
      typeof inputSourceMap.mappings !== 'string' ||
      !Array.isArray(inputSourceMap.sources) ||
      !inputSourceMap.sources.every((source) => typeof source === 'string') ||
      !Array.isArray(inputSourceMap.names) ||
      !inputSourceMap.names.every((name) => typeof name === 'string') ||
      (inputSourceMap.sourcesContent !== undefined &&
        (!Array.isArray(inputSourceMap.sourcesContent) ||
          inputSourceMap.sourcesContent.length !== inputSourceMap.sources.length ||
          !inputSourceMap.sourcesContent.every((source) => source === null || typeof source === 'string')))
    )
      throw new TypeError('Coverage instrumentation needs a version 3 compiler source map.');
  }
  let instrumenter = createInstrumenter({
    esModules: true,
    produceSourceMap: true,
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
  });
  let result = instrumenter.instrumentSync(code, filename, inputSourceMap ? structuredClone(inputSourceMap) : undefined);
  return {
    code: result,
    map: instrumenter.lastSourceMap(),
    coverage: { ...structuredClone(instrumenter.lastFileCoverage()), hash: readInitialCoverage(result).hash },
  };
}
