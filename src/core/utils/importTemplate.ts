// /src/core/utils/importTemplate.ts
/**
 * Turning a "template file lives in public/" path into a URL that survives a
 * sub-path deployment.
 *
 * `import.meta.env.BASE_URL` is the `base` from vite.config.ts ("/" by default, a
 * sub-path when the app is served under one). Building the URL from it is what
 * keeps a template at `public/import/x.csv` reachable both at `/import/x.csv` and
 * at `/crm/import/x.csv` without a second configuration value per environment.
 */

/**
 * Joins a `public/`-relative path onto a base URL.
 *
 * The base is a parameter rather than read directly so the join can be proved in a
 * test for both cases - a sub-path deploy is not reproducible in the dev server,
 * where the base is always "/".
 */
export const resolvePublicAssetUrl = (
  publicPath: string,
  baseUrl: string = import.meta.env.BASE_URL || "/"
): string => {
  const base = baseUrl || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const normalizedPath = publicPath.replace(/^\/+/, "");

  return `${normalizedBase}${normalizedPath}`;
};

/**
 * The same join, or `null` while no template is configured.
 *
 * `null` is the signal a dialog uses to hide the download action - never an empty
 * href, which would resolve to the current page and look like a working link that
 * silently downloads HTML.
 */
export const resolveOptionalPublicAssetUrl = (
  publicPath: string | undefined | null,
  baseUrl?: string
): string | null => {
  const path = (publicPath ?? "").trim();

  if (!path) {
    return null;
  }

  return resolvePublicAssetUrl(path, baseUrl);
};
