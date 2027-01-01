/**
 * @guide cli Commands and flags
 * Run `dyno` for headless tests, `dyno --ui` to inspect the app, or `dyno --manual` to open the test URL yourself. Add `--watch` to rerun edits.
 *
 * The help below comes from the CLI itself. Use `dyno <command> --help` in your terminal to see the same options.
 */

/**
 * @guide agents Work with a coding agent
 * Give the agent the user’s problem, a way to run the app and an observable result. “The new email disappears when I reopen Settings” gives it a much better test to write than “add coverage for Profile”.
 *
 * ## Give the agent a starting point
 *
 * Ask it to read the project’s `dyno.config.js`, the closest browser test and the setup that creates its data. Use the docs for the version in your lockfile. Every published page has a Markdown link. The [docs index for agents](https://robdel12.github.io/dyno/next/llms.txt) lists the guides and API pages for this version.
 *
 * Here’s a prompt you can adapt.
 *
 * > Reproduce the profile bug using an account with a different email. Change the email through the form, save, reopen Settings and check the value. Run the test before fixing the bug and show me where it fails. Reuse our setup and interactors. Keep the real save request and database write. After the fix, run the test and the rest of the profile suite.
 *
 * ## Read a failure
 *
 * ```sh
 * npx dyno doctor
 * npx dyno --file profile.test.js --llm
 * ```
 *
 * `--llm` prints Markdown with the failure, source excerpt, stack, recent console output and a rerun command. It leaves out passing tests and progress messages. Check the process exit code, then follow the path to `run.json` for the full results. Run `npx dyno --json` separately if a tool needs one event per line.
 *
 * Check which part failed. If the app never started, fix the command or URL first. If an assertion failed, check the actual page, the starting data and the last action before changing the expectation. [Open the reporter](guide.md#open-the-reporter) to inspect the app.
 *
 * ## Verify the fix
 *
 * Run the smallest failing selection, then the whole suite. Keep the original assertion, browser coverage and cleanup. Report any skipped or unfinished tests and whether you could reproduce the bug. A longer timeout or a new screenshot baseline needs an explanation.
 *
 * Keep secrets and real customer data out of console output, test names and screenshots. Read the report before sharing it.
 */

/**
 * @guide running Run and inspect
 * Use `npx dyno` to run everything once. When you’re working through a failure, leave the browser open and rerun the test as you edit. These examples use `dyno` the way you’d write it in an npm script. From your terminal, prefix it with `npx`.
 *
 * ```sh
 * dyno                    # run and exit
 * dyno --ui               # inspect the app and results
 * dyno --ui --watch        # rerun when tests or helpers change
 * ```
 *
 * Dyno starts the app and stops the processes it owns when you finish. `--ui` keeps the session open for reruns. Press Ctrl-C to stop it.
 *
 * ## Open the reporter
 *
 * `dyno --ui` and `dyno --watch` open the reporter in your default browser when the first run starts. To pick what runs first, set `autoRun: false` or pass `--no-auto-run`. Once the tests load, pick a test, suite or file in the reporter or run them all.
 *
 * The reporter follows reruns, so keep that tab open to watch results, run a test, suite or file, and stop the run. Pass `--no-open` to skip it. The CLI and Dyno's control room window both show its URL.
 *
 * You can also press **Ctrl+Shift+D** in the app. Dyno finishes the current test, then opens the reporter over it. The app keeps its full viewport underneath.
 *
 * Start with the file/suite overview, then open a test's **Output**, **Timings** or **Application** view. You can rerun a test, suite, file or failed selection. Search and filters stay in the URL.
 *
 * Turn on **Pause on failure** in Run options to inspect a failing app. Continue hides the reporter before the next test. Stop cancels the run and starts cleanup. Pausing leaves app timers and requests running.
 *
 * A completed interactive run keeps each worker's last app available. Rerun an earlier test to inspect it again.
 *
 * ## Repeat while developing
 *
 * Does checkout fail only when you run the whole suite? Repeat it on its own first. Then repeat the suite in different orders to see whether another test leaves something behind.
 *
 * ```sh
 * dyno --test 'checkout' --repeat 100
 * dyno --suite Checkout --repeat 100 --random
 * dyno --suite Checkout --repeat 100 --seed checkout-race
 * dyno --repeat 100 --replay .dyno/reports/<run-id>/schedule.json
 * ```
 *
 * `--repeat 100` runs your selection 100 times in a managed headless browser. Leave off `--ui`, `--manual` and `--watch`. Setup runs once. Each round gets its own `runTimeout`, fresh test documents, hooks and fixture preparation. Storage, servers and databases can carry state between rounds. [Reset what your app needs](guide.md#finish-work-before-reusing-resources).
 *
 * A failed assertion counts against the batch and the next round still runs. Dyno stops if a round exceeds `runTimeout` or if setup, cleanup, the browser or report saving fails. Ctrl-C saves the results Dyno already has. [Saved reports](guide.md#saved-reports) explains which rounds keep screenshots.
 *
 * ### Reproduce a failure
 *
 * Start with the rerun commands in the summary. You can replay the first failing round or run the whole selection up to that round. Try the second command if the failure disappears when you run the test alone.
 *
 * - `--random` prints a seed. Pass it to `--seed` to repeat the sequence of test priorities. The first round uses your seed and later rounds derive theirs from it.
 * - `--replay` uses the same recorded worker queues every round. Without a seed or a schedule, Dyno uses declaration order for priority.
 *
 * Keep your app build and starting data the same. Dyno keeps the test bundle fixed, but a replay can’t reproduce the exact moment a response came back or a background job finished.
 *
 * ## Bring your own browser
 *
 * ```sh
 * dyno --manual --host 0.0.0.0
 * ```
 *
 * Open the printed URL and click **Start tests** if the popup was blocked. Keep both the app and companion windows open. Closing or reloading the companion interrupts the run. Start a new one afterward.
 *
 * See [browser setup](browsers.md) for manual-mode limits. Use [editing and debugging](guide.md#editing-and-debugging) for watch mode and in-test pauses, or `dyno --help` for selection and other options.
 *
 * ## Use the output in CI
 *
 * `dyno --json` writes one JSON event per stdout line. Config, setup, teardown and app logs go to stderr. Check the exit code. `0` passes and `1` fails. `129` means SIGHUP (a closed terminal), `130` means SIGINT, and `143` means SIGTERM. Cleanup failure exits `1`, including after interruption.
 *
 * The default output groups results by file and suite, then lists each failure with its code, project stack frames, console output and a command that reruns just that test. Colors turn off when stdout isn't a terminal or `NO_COLOR` is set.
 *
 * ## Hand the output to a coding agent
 *
 * Use `dyno --llm` for a compact Markdown summary with failure locations, output and rerun commands. For the full result, follow the path to `run.json`. Choose either `--llm` or `--json`. See [Work with a coding agent](guide.md#work-with-a-coding-agent) for an example.
 *
 * [Saved reports](guide.md#saved-reports) give you portable HTML, JSON, and JUnit after the session stops. Add `--report-images` to include captured PNGs.
 */

import { Command, CommanderError, InvalidArgumentError, Option } from 'commander';
import metadata from '../package.json' with { type: 'json' };
import { browserNames } from './browsers.js';

function nonEmpty(value) {
  if (!value.trim()) throw new InvalidArgumentError('must be a non-empty value');
  return value;
}
let valueOption = (flags, description) => new Option(flags, description).argParser(nonEmpty);
let collect = (value, previous = []) => [...previous, nonEmpty(value)];
function port(value) {
  if (!/^\d+$/.test(value) || Number(value) > 65535)
    throw new InvalidArgumentError('must be a whole number between 0 and 65535; use 0 to choose an available port');
  return Number(value);
}
function workers(value) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 32)
    throw new InvalidArgumentError('must be a whole number between 1 and 32');
  return Number(value);
}
function repeat(value) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
    throw new InvalidArgumentError('must be a positive safe integer');
  return Number(value);
}
function appOptions(command) {
  return command
    .addOption(valueOption('-c, --config <path>', 'Configuration file (dyno.config.js)'))
    .addOption(new Option('--browser <name>', 'Browser for the test run').choices(browserNames))
    .addOption(valueOption('--browser-path <path>', 'Path to a compatible browser executable'))
    .option('--ui', 'Visible-browser mode')
    .addOption(new Option('--manual', 'URL-only mode without a browser launcher').conflicts(['ui', 'browser', 'browserPath']));
}

// Commander owns parsing/help. Only immutable options leave this boundary.
export function parseCLI(args) {
  let text = '';
  let diagnostic = '';
  let result;
  let program = new Command('dyno')
    .description('Run acceptance tests in the browser, from a URL.')
    .version(metadata.version, '-v, --version', 'Print the installed version')
    .option('--json', 'Write JSON events to stdout and diagnostics to stderr')
    .addOption(new Option('--llm', 'Write a compact Markdown summary for coding agents').conflicts('json'))
    .exitOverride()
    .configureOutput({ writeOut: value => { text += value; }, writeErr: value => { diagnostic += value; } })
    .configureHelp({ showGlobalOptions: true })
    .showHelpAfterError("\nRun 'dyno --help' for usage.")
    .addHelpText('after', `
Examples:
  dyno                         Run tests headlessly
  dyno --ui --watch            Inspect the app and rerun edits
  dyno doctor                  Check configuration and browser setup
  dyno run --help              See test filters and run options

Tests, actions, and assertions execute in the browser. Use --manual for Safari and other browsers.`);
  let command = (name, description, options) => program.command(name, options)
    .description(description)
    .showHelpAfterError(`\nRun 'dyno ${name} --help' for usage.`)
    .action((values, selected) => {
      result = Object.freeze(Object.fromEntries(Object.entries({ ...selected.optsWithGlobals(), command: selected.name() })
        .map(([key, value]) => [key, Array.isArray(value) ? Object.freeze([...value]) : value])));
    });
  appOptions(command('run', 'Run tests (the default command)', { isDefault: true }))
    .addOption(new Option('--repeat <number>', 'Repeat the complete selection; seeded rounds vary reproducibly (headless only)')
      .argParser(repeat).conflicts(['ui', 'manual', 'watch']))
    .addOption(new Option('--workers <number>', 'Isolated browser workers (1); concurrent runs require project worker setup').argParser(workers))
    .addOption(valueOption('--replay <path>', 'Replay recorded worker queues from schedule.json').conflicts(['seed', 'random', 'test', 'id', 'file', 'suite', 'watch']))
    .addOption(valueOption('--seed <value>', 'Run in a repeatable randomized order'))
    .addOption(new Option('--random', 'Generate and print a seed for this run').conflicts('seed'))
    .option('--watch', 'Rerun when tests or imported helpers change')
    .option('--no-open', "Don't open the reporter in your browser (--ui and --watch)")
    .option('--auto-run', 'Start tests as soon as the browser is ready (the default)')
    .option('--no-auto-run', 'Wait for you to start tests from the reporter (--ui, --watch, and --manual)')
    .option('--coverage', 'Collect Istanbul coverage from the instrumented app')
    .option('--no-coverage', 'Disable application coverage for this run')
    .addOption(valueOption('--test <name>', 'Exact test name or suite-qualified title'))
    .addOption(new Option('--id <id>', 'Stable test ID; repeat to select several').argParser(collect))
    .addOption(new Option('--file <path>', 'Test file or filename; repeat to select several').argParser(collect))
    .addOption(new Option('--suite <name>', 'Suite and descendants; repeat to select several').argParser(collect))
    .addOption(valueOption('--host <address>', 'Gateway address (127.0.0.1); use 0.0.0.0 for other devices'))
    .addOption(new Option('--port <number>', 'Gateway port (7357); 0 chooses an available port').argParser(port))
    .addOption(valueOption('--report-dir <path>', 'Saved JSON, JUnit, and HTML reports (.dyno/reports)'))
    .option('--report-images', 'Copy captured PNGs into saved reports')
    .option('--no-report-images', 'Omit PNGs from saved reports for this run')
    .addHelpText('after', `
Examples:
  dyno --test 'saves a contact'
  dyno run --suite Authentication --file login.test.js
  dyno --manual --host 0.0.0.0
  dyno --browser webkit

--ui, --manual, and --watch keep the runner open. Press Ctrl-C to stop.`);
  command('init', 'Create a config and example test without overwriting existing files');
  appOptions(command('doctor', 'Check tests, app configuration, and browser prerequisites without launching'))
    .addHelpText('after', '\nUse --ui to check a visible-browser setup, or --manual for URL-only execution.');
  command('browsers', 'List installed Playwright browser builds');
  command('install', 'Download a Playwright browser build')
    .option('--with-deps', 'Also install browser system dependencies through Playwright')
    .addOption(new Option('--browser <name>', 'Engine build to download').choices(['chromium', 'firefox', 'webkit']).default('chromium'))
    .addHelpText('after', '\nPlaywright Core is included. Download Chromium, Firefox, or WebKit once with this command.\nExample: dyno install --browser webkit');
  try {
    program.parse(args, { from: 'user' });
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
    if (error.exitCode === 0) return Object.freeze(error.code === 'commander.version' ? { version: text.trim() } : { help: text });
    error.message = diagnostic.trim().replace(/^error:\s*/, '');
    throw error;
  }
  return result;
}

export function configOverrides(options) {
  return {
    workers: options.workers, port: options.port, host: options.host, browser: options.browser,
    browserPath: options.browserPath, reportDir: options.reportDir, seed: options.seed, random: options.random,
    reportImages: options.reportImages, autoRun: options.autoRun, coverage: options.coverage,
  };
}
