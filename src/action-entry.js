import { main } from './action.js';

main().catch((err) => {
  console.log(`::error::${err.message}`);
  process.exitCode = 1;
});
