#!/usr/bin/env node
import { createRequire } from 'node:module';

import { runCli } from './index.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

const result = runCli(process.argv.slice(2), version);
if (result.stdout) console.log(result.stdout);
if (result.stderr) console.error(result.stderr);
process.exitCode = result.exitCode;
