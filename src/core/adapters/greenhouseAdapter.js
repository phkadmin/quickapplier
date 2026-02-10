import { ATS_TYPE } from "../models.js";
import { isSafeField } from "./common.js";

export const GreenhouseAdapter = {
  key: "greenhouse.form.v1",
  atsType: ATS_TYPE.GREENHOUSE,
  detect(url) {
    return String(url || "").toLowerCase().includes("greenhouse");
  },
  requiresAuth() {
    return false;
  },
  buildSteps(application) {
    const steps = [
      { id: "gh-profile", type: "fill", fieldKey: "first_name", label: "Fill personal information", source: "profile" },
      { id: "gh-email", type: "fill", fieldKey: "email", label: "Fill contact details", source: "profile" },
      { id: "gh-resume", type: "fill", fieldKey: "resume_upload", label: "Attach resume", source: "profile" },
      { id: "gh-links", type: "fill", fieldKey: "portfolio", label: "Attach portfolio links", source: "profile" },
      { id: "gh-comp", type: "fill", fieldKey: "compensation", label: "Fill compensation", source: "compensation" }
    ];

    const description = String(application.jobDescription || "").toLowerCase();
    if (description.includes("statement") || description.includes("tell us")) {
      steps.push({
        id: "gh-hitl-statement",
        type: "hitl",
        reason: "free_text_prompt",
        question: "Greenhouse asks for a custom statement. Provide your answer.",
        constraints: { maxChars: 1000 }
      });
    }

    steps.push({ id: "gh-preview", type: "preview", label: "Preview before submit" });
    steps.push({ id: "gh-submit", type: "submit", label: "Submit application" });
    return steps.filter((step) => !step.fieldKey || isSafeField(step.fieldKey));
  }
};
