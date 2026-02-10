import { ATS_TYPE } from "../models.js";
import { isSafeField } from "./common.js";

export const WorkdayAdapter = {
  key: "workday.apply.v1",
  atsType: ATS_TYPE.WORKDAY,
  detect(url) {
    return String(url || "").toLowerCase().includes("workday");
  },
  requiresAuth(url) {
    const lower = String(url || "").toLowerCase();
    return lower.includes("auth") || lower.includes("signin") || lower.includes("login");
  },
  buildSteps(application) {
    const steps = [
      { id: "wd-auth", type: "auth_check", label: "Verify Workday session" },
      { id: "wd-profile", type: "fill", fieldKey: "first_name", label: "Fill personal information", source: "profile" },
      { id: "wd-resume", type: "fill", fieldKey: "resume_upload", label: "Upload resume", source: "profile" },
      { id: "wd-portfolio", type: "fill", fieldKey: "portfolio", label: "Fill portfolio links", source: "profile" },
      { id: "wd-comp", type: "fill", fieldKey: "compensation", label: "Fill compensation", source: "compensation" },
      { id: "wd-eeo", type: "fill", fieldKey: "eeo_gender", label: "Apply EEO preference", source: "settings" }
    ];

    const description = String(application.jobDescription || "").toLowerCase();
    if (description.includes("cover letter") || description.includes("why") || description.includes("motivation")) {
      steps.push({
        id: "wd-hitl-why",
        type: "hitl",
        reason: "free_text_prompt",
        question: "Provide a tailored response for this Workday long-form prompt.",
        constraints: { maxChars: 1200 }
      });
    }

    steps.push({ id: "wd-preview", type: "preview", label: "Preview before submit" });
    steps.push({ id: "wd-submit", type: "submit", label: "Submit application" });
    return steps.filter((step) => !step.fieldKey || isSafeField(step.fieldKey));
  }
};
