/**
 * @guide cli Commands and flags
 * Run `npx dyno` headless, add `--ui` to watch or use `--manual` to open the URL yourself.
 *
 * For help in your terminal, run `npx dyno <command> --help`.
 */

/**
 * @guide agents Work with a coding agent
 * Tell the agent what broke and how you’d check the fix. Give it your `dyno.config.js`, a nearby test and the setup that creates its data.
 *
 * ## A prompt you can use
 *
 * > My new email disappears when I reopen Settings. Write a test that changes it through the form, saves and reopens Settings. Use our factories and the real save request. Show me the failure before you fix it. Then run the profile suite.
 *
 * ## Read a failure
 *
 * ```sh
 * npx dyno doctor
 * npx dyno --file profile.test.js --llm
 * ```
 *
 * `--llm` prints failures, nearby code, console output and a rerun command in Markdown. Check the exit code. Follow the path to `run.json` for everything else. For one JSON event per line, use `--json` instead.
 *
 * If an assertion fails, [look at the app](guide.md#open-the-reporter) and check the starting data before changing the expectation.
 *
 * ## Check the fix
 *
 * Rerun the failing test, then the suite. Ask what failed before the fix, what passed afterward and what got skipped. Keep secrets and customer data out of reports.
 *
 * Use the docs for the version in your lockfile. The [Markdown index](https://robdel12.github.io/dyno/next/llms.txt) links to every guide and API page for this version.
 */

/**
 * @guide running Run and inspect
 * Run `npx dyno` in your terminal. Inside an npm script, drop the `npx`.
 *
 * ```sh
 * dyno                    # run and exit
 * dyno --ui               # inspect the app and results
 * dyno --ui --watch        # rerun when tests or helpers change
 * ```
 *
 * Press Ctrl-C to quit. Dyno stops the processes it started.
 *
 * ## Open the reporter
 *
 * `--ui` and `--watch` open the reporter in your default browser. Add `--no-auto-run` to pick a test before anything runs. Set `autoRun: false` to make that the default.
 *
 * Prefer to open it yourself? Pass `--no-open` and use the URL in the terminal.
 *
 * Press **Ctrl+Shift+D** in the app to open the reporter after the current test. The app stays full size.
 *
 * Pick a test to see its output, [timings](guide.md#understand-where-time-goes) or the app itself. Rerun a test, suite, file or just the failures. Filters stay in the URL.
 *
 * Turn on **Pause on failure** to look around. App timers and requests keep running. **Continue** resumes the tests. **Stop** ends the run and starts cleanup.
 *
 * Each worker keeps its last page open. Rerun an earlier test to see its page.
 *
 * ## Repeat while developing
 *
 * Does checkout only fail in the full suite? Run it on its own, then shuffle the suite.
 *
 * ```sh
 * dyno --test 'checkout' --repeat 100
 * dyno --suite Checkout --repeat 100 --random
 * dyno --suite Checkout --repeat 100 --seed checkout-race
 * dyno --repeat 100 --replay .dyno/reports/<run-id>/schedule.json
 * ```
 *
 * `--repeat` needs a managed headless browser. Setup runs once. Each round gets its own `runTimeout` and fresh pages. [Reset shared data](guide.md#finish-work-before-reusing-resources) between tests.
 *
 * A failed test counts against the batch but doesn’t stop it. A round timeout or a browser, setup, cleanup or report error does. Ctrl-C saves results so far.
 *
 * ### Reproduce a failure
 *
 * Use the commands in the summary to replay the failed round or everything leading up to it. Try the latter if the failure disappears in isolation.
 *
 * `--random` prints a seed. Pass it to `--seed` to repeat the test priorities across rounds. `--replay` uses the same worker queues each round.
 *
 * Keep the app and data the same. A replay can’t reproduce exactly when a request finished.
 *
 * ## Bring your own browser
 *
 * ```sh
 * dyno --manual --host 0.0.0.0
 * ```
 *
 * Open the printed URL. If the popup was blocked, click **Start tests**. Keep both windows open. Reloading the test window interrupts the run.
 *
 * See [browser setup](browsers.md) for manual mode and [debugging](guide.md#editing-and-debugging) for watch mode.
 *
 * ## Use the output in CI
 *
 * `dyno --json` writes one event per line to stdout. Logs go to stderr. Exit codes are `0` for success, `1` for failure, `129` for SIGHUP, `130` for SIGINT and `143` for SIGTERM. Cleanup errors always exit `1`.
 *
 * Default output includes failures, source, console logs and rerun commands. Set `NO_COLOR` to disable color.
 *
 * ## Share a failure
 *
 * Use `--llm` for a short [Markdown report](guide.md#work-with-a-coding-agent). You can’t combine it with `--json`.
 *
 * [Saved reports](guide.md#saved-reports) include HTML, JSON and JUnit. Add `--report-images` for screenshots.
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
