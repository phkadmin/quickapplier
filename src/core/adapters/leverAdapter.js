import { ATS_TYPE } from "../models.js";
import { isSafeField } from "./common.js";

export const LeverAdapter = {
  key: "lever.form.v1",
  atsType: ATS_TYPE.LEVER,
  detect(url) {
    return String(url || "").toLowerCase().includes("lever");
  },
  requiresAuth() {
    return false;
  },
  buildSteps(application) {
    const steps = [
      { id: "lv-personal", type: "fill", fieldKey: "first_name", label: "Fill personal details", source: "profile" },
      { id: "lv-resume", type: "fill", fieldKey: "resume_upload", label: "Upload resume", source: "profile" },
      { id: "lv-links", type: "fill", fieldKey: "portfolio", label: "Fill links", source: "profile" },
      { id: "lv-comp", type: "fill", fieldKey: "compensation", label: "Fill compensation", source: "compensation" }
    ];

    const description = String(application.jobDescription || "").toLowerCase();
    if (description.includes("what excites") || description.includes("why join")) {
      steps.push({
        id: "lv-hitl-why",
        type: "hitl",
        reason: "free_text_prompt",
        question: "Lever requires a custom answer. Draft your response.",
        constraints: { maxChars: 700 }
      });
    }

    steps.push({ id: "lv-preview", type: "preview", label: "Preview before submit" });
    steps.push({ id: "lv-submit", type: "submit", label: "Submit application" });
    return steps.filter((step) => !step.fieldKey || isSafeField(step.fieldKey));
  }
};
