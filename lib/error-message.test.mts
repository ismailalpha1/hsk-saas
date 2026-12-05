import assert from "node:assert/strict";
import test from "node:test";
import { errorText } from "./error-message.ts";

test("formats PostgREST errors with message, code, details, and hint", () => {
  assert.equal(errorText({
    message: "Could not find the function",
    code: "PGRST202",
    details: "No function matches the given name and argument types.",
    hint: "Apply the learning migration.",
  }), "Could not find the function · Code: PGRST202 · Details: No function matches the given name and argument types. · Hint: Apply the learning migration.");
});

test("formats native errors and other supported values", () => {
  assert.equal(errorText(new Error("network unavailable")), "network unavailable");
  assert.equal(errorText("failed"), "failed");
  assert.equal(errorText({ status: 500 }), "Unknown error object");
});
