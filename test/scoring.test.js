import test from "node:test";
import assert from "node:assert/strict";
import { computeMatchScore } from "../src/core/services/scoringService.js";

test("returns score and reason codes", () => {
  const result = computeMatchScore({
    jobDescription: "Senior Director of Product Strategy with cross-functional ownership",
    profile: {
      name: "Director Product Leader",
      resumeText: "Led product strategy and ownership across teams",
      bioText: "Senior leader with cross-functional execution",
      portfolioLinks: ["https://portfolio.example.com/product-strategy"]
    }
  });

  assert.equal(typeof result.score, "number");
  assert.equal(Array.isArray(result.reasons), true);
  assert.equal(result.reasons.length > 0, true);
});
