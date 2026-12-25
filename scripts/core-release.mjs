// Apache-2.0: the T2K releases that every example, pattern, test and text of this repository uses.
// To move to a newer Core: change these values and the pin in package.json, run
// `npm install --ignore-scripts` and `npm test`, and compare the results with the previous release.
// core-release.test.mjs fails while any code or text still names another release.
export const CORE_VERSION="0.12.0";
export const CORE_BUILD_HASH="2607c2305ced5b925915a5325ba771eeeb57c41bd53ba69f47428ffae4555165";
export const CORE_BUILD_FILES=35;
export const ENGINE="@t2kai/core@"+CORE_VERSION;
// Not needed by the examples. Both pin the same Core release.
export const MCP_VERSION="0.7.0";
export const CREATE_T2K_VERSION="0.8.0";
