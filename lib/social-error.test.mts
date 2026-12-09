import assert from "node:assert/strict";
import test from "node:test";
import { friendRequestErrorText } from "./social-error.ts";

test("friend search gives a privacy-preserving message for unavailable usernames", () => {
  assert.equal(
    friendRequestErrorText(
      { message: "Username was not found or is not discoverable", code: "P0001" },
      "No matching discoverable username.",
    ),
    "No matching discoverable username.",
  );
});

test("friend search formats other Supabase errors", () => {
  assert.equal(
    friendRequestErrorText({ message: "Network unavailable", code: "500" }, "No match."),
    "Network unavailable · Code: 500",
  );
});
