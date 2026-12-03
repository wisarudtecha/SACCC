// /src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts
/**
 * Configuration for the Area Management import that is not part of the API
 * contract (the endpoint and its GraphQL names live in `@/cms/utils/areaImportContract`).
 */

/**
 * Where the downloadable import template lives, relative to `public/`.
 *
 * The file is committed at public/import/templates/areaLists_with_IDs.csv - the
 * same template the area data was built from, with the column order the import
 * expects (Country ID / Country Name / Province ID / Province Name / District ID /
 * District Name, TH + EN).
 *
 * The path is relative to `public/` and must not start with "/": the leading slash
 * is added against the deployed base URL by getAreaImportTemplateUrl, so a build
 * served from a sub-path keeps working.
 */
export const AREA_IMPORT_TEMPLATE_PUBLIC_PATH = "import/templates/areaLists_with_IDs.csv";

/**
 * Joins a `public/`-relative path onto a base URL.
 *
 * `baseUrl` defaults to Vite's `BASE_URL`, which is the `base` from vite.config.ts
 * ("/" by default, a sub-path when the app is deployed under one). Building the
 * URL from it is what keeps a template at `public/x.csv` reachable both at
 * `/x.csv` and at `/crm/x.csv` without a second configuration value.
 *
 * The base is a parameter rather than read directly so the join can be proved in a
 * test for both cases - a sub-path deploy is not reproducible in the dev server.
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
 * The template's URL, or `null` while no template is configured.
 *
 * `null` is the signal the dialog uses to hide the download action - never an
 * empty href, which would resolve to the current page and look like a working
 * link that silently downloads HTML.
 */
export const getAreaImportTemplateUrl = (): string | null => {
  const path = AREA_IMPORT_TEMPLATE_PUBLIC_PATH.trim();

  if (!path) {
    return null;
  }

  return resolvePublicAssetUrl(path);
};
