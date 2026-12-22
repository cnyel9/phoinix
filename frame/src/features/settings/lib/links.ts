export const WEBSITE = "https://github.com/cnyel9/phoinix";

/** Phoinix has no website, docs site or social accounts yet: the repository
 *  is the one public home, and issues are the support channel. */
export const links = [
  { id: "github", url: WEBSITE, label: () => "GitHub" },
  { id: "issues", url: `${WEBSITE}/issues`, label: () => "Issues" },
] as const;
