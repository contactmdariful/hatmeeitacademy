import { safeConsoleArguments } from "./error-diagnostics";
// No raw last-error slot: errors from concurrent requests cannot be misattributed.
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  originalConsoleError(...safeConsoleArguments(args));
};
