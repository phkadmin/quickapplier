import { normalizeText, weightedAverage } from "../utils.js";

const MUST_HAVE_KEYWORDS = ["director", "lead", "senior", "strategy", "ownership", "cross-functional"];

function keywordOverlapScore(job, source) {
  const jobWords = new Set(normalizeText(job).split(" ").filter(Boolean));
  const sourceWords = new Set(normalizeText(source).split(" ").filter(Boolean));
  if (!jobWords.size || !sourceWords.size) {
    return 0;
  }

  let overlap = 0;
  for (const word of jobWords) {
    if (sourceWords.has(word)) {
      overlap += 1;
    }
  }
  return Math.round((overlap / jobWords.size) * 100);
}

function seniorityAlignment(jobText, profileName) {
  const j = normalizeText(jobText);
  const p = normalizeText(profileName);
  const seniorTokens = ["director", "vp", "executive", "principal", "staff", "head"];
  const profileHasSenior = seniorTokens.some((token) => p.includes(token));
  const jobHasSenior = seniorTokens.some((token) => j.includes(token));
  if (profileHasSenior && jobHasSenior) {
    return 85;
  }
  if (!profileHasSenior && !jobHasSenior) {
    return 70;
  }
  return 40;
}

function mustHavePenalty(jobText, sources) {
  const joined = normalizeText(sources.join(" "));
  let missing = 0;
  for (const kw of MUST_HAVE_KEYWORDS) {
    if (normalizeText(jobText).includes(kw) && !joined.includes(kw)) {
      missing += 1;
    }
  }
  return Math.min(missing * 12, 40);
}

export function computeMatchScore({ jobDescription, profile }) {
  const resume = profile.resumeText || "";
  const bio = profile.bioText || "";
  const portfolio = (profile.portfolioLinks || []).join(" ");

  const keywordScore = keywordOverlapScore(jobDescription, `${resume} ${bio}`);
  const portfolioScore = keywordOverlapScore(jobDescription, portfolio);
  const seniorityScore = seniorityAlignment(jobDescription, profile.name || "");
  const penalty = mustHavePenalty(jobDescription, [resume, bio, portfolio]);

  const score = Math.max(
    0,
    weightedAverage([
      { value: keywordScore, weight: 0.5 },
      { value: portfolioScore, weight: 0.2 },
      { value: seniorityScore, weight: 0.3 }
    ]) - penalty
  );

  const reasons = [];
  if (keywordScore >= 60) {
    reasons.push("Strong overlap in role keywords.");
  } else {
    reasons.push("Limited keyword overlap with job description.");
  }
  if (portfolioScore >= 50) {
    reasons.push("Portfolio content aligns with role context.");
  } else {
    reasons.push("Portfolio links show limited topical alignment.");
  }
  if (seniorityScore >= 80) {
    reasons.push("Profile seniority aligns well with target role.");
  } else {
    reasons.push("Seniority alignment may be weaker than ideal.");
  }
  if (penalty > 0) {
    reasons.push("Missing probable must-have requirements in application assets.");
  }

  return {
    score,
    reasons
  };
}
