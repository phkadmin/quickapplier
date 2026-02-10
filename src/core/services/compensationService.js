import { clamp } from "../utils.js";

export function computeCompensation(compLogic = {}, context = {}) {
  const {
    baseExpectation = "open",
    geoMultiplier = 1,
    companyOverride,
    riskTolerance = 50
  } = compLogic;

  if (baseExpectation === "open") {
    return "Open to discussion";
  }

  const riskFactor = 1 + ((clamp(Number(riskTolerance), 0, 100) - 50) / 500);
  const multiplier = Number(companyOverride) || Number(geoMultiplier) || 1;

  if (Array.isArray(baseExpectation)) {
    const [min, max] = baseExpectation.map((v) => Math.round(Number(v) * multiplier * riskFactor));
    return `$${min.toLocaleString()} - $${max.toLocaleString()}`;
  }

  const adjusted = Math.round(Number(baseExpectation) * multiplier * riskFactor);
  return `$${adjusted.toLocaleString()}`;
}
