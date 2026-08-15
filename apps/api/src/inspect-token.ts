import { stdin, stdout } from "node:process";
import { inspectHeader, verifyForInspection } from "./auth.js";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

if (stdin.isTTY) {
  throw new Error("Refusing echoed token input. Pipe a fresh token through stdin as documented in the experiment runbook.");
}

let token = "";
for await (const chunk of stdin) {
  token += String(chunk);
  if (token.length > 16_384) throw new Error("App token input is unexpectedly large");
}
token = token.trim();

stdout.write(`Unverified JOSE header (use only to choose an explicit experiment algorithm):\n${JSON.stringify(inspectHeader(token), null, 2)}\n`);
const payload = await verifyForInspection(token, {
  algorithm: required("AZURE_APP_TOKEN_ALGORITHM"),
  secrets: required("AZURE_APP_TOKEN_SECRETS").split(",").map((value) => value.trim())
});
stdout.write(`Verified diagnostic payload (restricted experiment data):\n${JSON.stringify(payload, null, 2)}\n`);
