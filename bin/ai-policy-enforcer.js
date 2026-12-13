#!/usr/bin/env node
import { main } from '../src/cli.js';

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write(`ai-policy-enforcer: ${err.message}\n`);
    process.exitCode = 2;
  },
);
