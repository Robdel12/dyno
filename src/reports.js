/**
 * @guide reports Saved reports
 * Ask for the whole report folder when a test fails on someone else’s machine. Open `index.html` to see the failure, source, logs and timings. No server needed.
 *
 * Reports stay in `.dyno/reports/<run-id>/` until you delete them. Set `reportDir` or pass `--report-dir` to move them.
 *
 * ## Include screenshots
 *
 * Pass `--report-images` or set `reportImages: true` to copy PNGs into `images/`. Skip them with `--no-report-images`.
 *
 * The live reporter uses originals in `artifactsDir` (usually `.dyno/artifacts`). Repeated runs remove those after each round. Upload `reportDir` in CI.
 *
 * ## Use reports in CI
 *
 * When you see `report-saved` in JSON output, the folder is ready.
 *
 * - `run.json` has test results and totals (`schemaVersion: 1`).
 * - `junit.xml` includes an error if the run stopped early.
 * - `schedule.json` lets you [replay the worker queues](guide.md#replay-worker-queues).
 * - `session.json` shows [where the time went](guide.md#read-the-numbers).
 *
 * Tests without results show up as `not-run`. Look for `captured` on screenshots with a relative `path` and `url`. If you skipped copying images, you’ll see `omitted` and a reason. If a file went missing, you’ll see **Screenshot unavailable**.
 *
 * A crash can cost you results. A write error fails the command. Dyno won’t publish a half-written report.
 *
 * Check logs and source excerpts for secrets before sharing.
 *
 * ## Repeated-run reports
 *
 * Open `.dyno/reports/repeat-<session-id>/index.html` for totals and the first failure. `batch.json` records the seed, bundle fingerprint, browser, selection and results.
 *
 * `rounds.jsonl` lists each round’s results and points to its file in `schedules/`. Look in `runs/` for full reports on failures, interruptions and the last round.
 *
 * Dyno stops repeating at 256 MiB of round data and reports. You still get totals, session timings and the reason it stopped. Copy the whole folder to keep links working. Rerun commands use the original paths.
 */

import { mkdir, mkdtemp, readFile, writeFile, copyFile, rename, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createReport, missingImages } from './report-model.js';
import { junitReport, htmlReport } from './report-format.js';
import { writeCoverageReport } from './coverage-reports.js';

export function createReportWriter(directory, { redact = (value) => value, coverage, reportImages = false } = {}) {
  let writes = new WeakMap();
  let saved = new Set();
  let save = async (run, session, { maxBytes = Infinity } = {}) => {
    let report = createReport(run, { reportImages });
    let staging;
    let target = join(directory, run.runId);
    try {
      await mkdir(directory, { recursive: true });
      staging = await mkdtemp(join(directory, `.${run.runId}-`));
      let coverageBytes = 0;
      if (run.coverage) {
        let artifacts = await writeCoverageReport(run.coverage, join(staging, 'coverage'), coverage, { root: coverage?.root });
        coverageBytes = artifacts.bytes;
        report = { ...report, coverage: { ...report.coverage,
          ...(coverage?.reporters.includes('html') ? { html: 'coverage/index.html' } : {}),
          ...(artifacts.files.includes('coverage-final.json') ? { json: 'coverage/coverage-final.json' } : {}),
          ...(artifacts.files.includes('coverage-summary.json') ? { summaryFile: 'coverage/coverage-summary.json' } : {}),
          ...(coverage?.reporters.includes('lcov') ? { lcov: 'coverage/lcov.info' } : {}) } };
      }
      let images = reportImages
        ? run.outcomes.flatMap((test) => test.attachments ?? []).filter((image) => image.status === 'captured')
        : [];
      let imageDirectory = join(staging, 'images');
      if (images.length) await mkdir(imageDirectory);
      let missing = [];
      let imageBytes = 0;
      for (let image of images) {
        try { imageBytes += (await stat(image.path)).size; }
        catch (error) { if (error.code === 'ENOENT') missing.push(image.id); else throw error; }
      }
      if (missing.length) report = missingImages(report, missing);
      let styles = await Promise.all(
        ['brand.css', 'reporter.css', 'saved-report.css'].map(file => readFile(new URL(`./browser/${file}`, import.meta.url), 'utf8'))
      );
      let font = (await readFile(new URL('./browser/fonts/archivo.woff2', import.meta.url))).toString('base64');
      let css = styles.join('\n').replaceAll("url('/__dyno__/archivo.woff2')", `url('data:font/woff2;base64,${font}')`);
      let reportFiles = () => [
        ['schedule.json', JSON.stringify(report.schedule, null, 2) + '\n'],
        ['run.json', JSON.stringify(report, null, 2) + '\n'],
        ['junit.xml', junitReport(report)],
        ['index.html', htmlReport(report, css, { session: Boolean(session) })],
        ...(session ? [['session.json', JSON.stringify(session, null, 2) + '\n']] : [])
      ].map(([name, contents]) => [name, redact(contents)]);
      let files = reportFiles();
      let bytes = coverageBytes + imageBytes + files.reduce((total, [, contents]) => total + Buffer.byteLength(contents), 0);
      if (bytes > maxBytes) throw Object.assign(new Error('Repeated-run evidence reached its storage limit.'), { code: 'DYNO_EVIDENCE_LIMIT' });
      let copiedBytes = 0;
      for (let image of images) {
        if (missing.includes(image.id)) continue;
        let destination = join(imageDirectory, `${image.id}.png`);
        try {
          await copyFile(image.path, destination);
          copiedBytes += (await stat(destination)).size;
        } catch (error) {
          if (error.code === 'ENOENT') missing = [...missing, image.id];
          else throw error;
        }
      }
      if (missing.length) {
        report = missingImages(report, missing);
        files = reportFiles();
      }
      bytes = coverageBytes + copiedBytes + files.reduce((total, [, contents]) => total + Buffer.byteLength(contents), 0);
      if (bytes > maxBytes) throw Object.assign(new Error('Repeated-run evidence reached its storage limit.'), { code: 'DYNO_EVIDENCE_LIMIT' });
      await Promise.all(files.map(([name, contents]) => writeFile(join(staging, name), contents)));
      await rename(staging, target);
      if (session) saved.add(target);
      return Object.freeze({
        ...(session ? { session: join(target, 'session.json') } : {}),
        runId: run.runId,
        bytes,
        directory: target,
        json: join(target, 'run.json'),
        schedule: join(target, 'schedule.json'),
        junit: join(target, 'junit.xml'),
        html: join(target, 'index.html')
      });
    } catch (error) {
      let cleanup;
      if (staging)
        try {
          await rm(staging, { recursive: true, force: true });
        } catch (failure) {
          cleanup = failure;
        }
      if (cleanup)
        throw new AggregateError(
          [error, cleanup],
          `Could not save Dyno report: ${error.message}. Temporary report cleanup also failed: ${cleanup.message}`
        );
      throw Object.assign(new Error(`Could not save Dyno report: ${error.message}`, { cause: error }),
        error.code === 'DYNO_EVIDENCE_LIMIT' ? { code: error.code } : {});
    }
  };
  return Object.freeze({
    async finishSession(session) {
      for (let directory of saved) {
        let temporary = join(directory, `.session-${randomUUID()}.json`);
        try {
          await writeFile(temporary, redact(JSON.stringify(session, null, 2) + '\n'));
          await rename(temporary, join(directory, 'session.json'));
        } finally { await rm(temporary, { force: true }); }
      }
    },
    save(run, session, options) {
      if (!writes.has(run))
        writes.set(
          run,
          save(run, session, options).catch((error) => {
            writes.delete(run);
            throw error;
          })
        );
      return writes.get(run);
    }
  });
}
