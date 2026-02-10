function cleanCompanyFromHost(hostname = "") {
  const root = hostname
    .replace(/^www\./, "")
    .split(".")
    .filter(Boolean);

  if (!root.length) {
    return "Unknown Company";
  }

  const candidates = root
    .slice(0, -1)
    .filter((segment) => !["jobs", "careers", "apply", "boards", "job", "myworkdayjobs"].includes(segment));

  const chosen = candidates[candidates.length - 1] || root[0];
  return chosen
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function decodeHtml(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function pullTitle(html = "") {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = decodeHtml(titleMatch?.[1] || "");
  if (!rawTitle) {
    return "Unknown Role";
  }

  const [candidate] = rawTitle.split("|");
  const [left] = candidate.split("-");
  return left.trim() || rawTitle;
}

function pullMetaDescription(html = "") {
  const metaMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([\s\S]*?)["']/i)
    || html.match(/<meta\s+content=["']([\s\S]*?)["']\s+name=["']description["']/i)
    || html.match(/<meta\s+property=["']og:description["']\s+content=["']([\s\S]*?)["']/i)
    || html.match(/<meta\s+content=["']([\s\S]*?)["']\s+property=["']og:description["']/i);

  return decodeHtml(metaMatch?.[1] || "");
}

function pullLdJsonDescription(html = "") {
  const scripts = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const script of scripts) {
    const block = script[1]?.trim();
    if (!block) {
      continue;
    }

    try {
      const data = JSON.parse(block);
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) {
        if (node && typeof node === "object" && String(node["@type"] || "").toLowerCase().includes("jobposting")) {
          if (node.description) {
            return decodeHtml(String(node.description));
          }
        }
      }
    } catch {
      continue;
    }
  }

  return "";
}

function pullCompanyFromTitle(title = "") {
  const byAt = title.match(/\bat\s+([A-Za-z0-9 .&'-]{2,})/i);
  if (byAt?.[1]) {
    return byAt[1].trim();
  }

  const byDash = title.split("-").map((x) => x.trim()).filter(Boolean);
  if (byDash.length >= 2) {
    return byDash[byDash.length - 1];
  }

  return "";
}

function fallbackRoleFromPath(pathname = "") {
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) {
    return "Unknown Role";
  }

  const guess = decodeURIComponent(parts[parts.length - 1])
    .replace(/[-_]/g, " ")
    .replace(/\b(job|jobs|careers|position|requisition|req)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!guess) {
    return "Unknown Role";
  }

  return guess
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function extractJobMetadataFromUrl(jobUrl) {
  let parsed;
  try {
    parsed = new URL(jobUrl);
  } catch {
    throw new Error("Please enter a valid application URL.");
  }

  const heuristicCompany = cleanCompanyFromHost(parsed.hostname);
  const heuristicRole = fallbackRoleFromPath(parsed.pathname);

  let html = "";
  const warnings = [];

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow"
    });

    if (!response.ok) {
      warnings.push(`Metadata fetch returned HTTP ${response.status}.`);
    } else {
      html = await response.text();
    }
  } catch {
    warnings.push("Could not fetch page content. Using URL-based inference.");
  }

  const title = pullTitle(html);
  const descriptionFromMeta = pullMetaDescription(html);
  const descriptionFromLd = pullLdJsonDescription(html);

  const role = title !== "Unknown Role" ? title : heuristicRole;
  const companyFromTitle = pullCompanyFromTitle(title);
  const company = companyFromTitle || heuristicCompany;
  const jobDescription = descriptionFromLd || descriptionFromMeta || "";

  return {
    jobUrl: parsed.toString(),
    company,
    role,
    jobDescription,
    source: html ? "fetched_page" : "url_inference",
    warnings
  };
}
