// Keeps administrative boundary GeoJSONLayers in sync with the applied
// selection.
//
// Follows the same three rules as useStaffGraphicsLayer:
//
//   1. Layers are added to the EXISTING map. Rebuilding the MapView to change
//      boundaries would discard the user's pan/zoom, the case marker and the
//      staff layer - the same reason the basemap is swapped in place.
//   2. Everything updates in place where possible. Selection (within an
//      already-fetched level), language, theme and label suppression each
//      reassign one property; none of them recreate a layer, which would
//      re-download and re-parse the geometry for a colour change.
//   3. Draw order is set explicitly, never inferred from insertion order. Three
//      different components now add layers to this map.
//   4. A LEVEL THAT IS SWITCHED OFF IS NEVER BUILT. Not merely hidden - not
//      fetched, coloured or serialised at all. Under the MinIO source a level
//      costs one HTTP object per area (77 provinces, 928 districts nationwide)
//      plus a full main-thread colouring pass and JSON serialisation of the
//      result, so building one to draw nothing is seconds of blocked UI. The
//      case preview modal mounts this map with the District level off and every
//      area selected, which is exactly that case; see the build effect below.
//      Toggling a level OFF keeps its layer (switching it back on must stay
//      instant) - only the first build is deferred.
//
// ONE exception to rule 2: the "district" level is special-cased, because
// under orgAreaSource it is genuinely level-of-detail (see boundarySource.ts) -
// getLayerUrl("district", selection) fetches ONLY the selected provinces'
// district geometry, so a change to WHICH PROVINCES are selected has to
// re-fetch and swap that one layer's url, not just its definitionExpression.
// Country and province stay build-once (both sources always fetch their
// whole dataset for those two levels), and the district layer's OWN
// definitionExpression still applies afterward, to filter within whichever
// provinces' districts are currently fetched down to the ones actually
// checked (REQ: a province being fetched is not the same as every district
// in it being drawn).
//
// Labels are suppressed (not the fill/outline) while the staff layer is on:
// the ArcGIS label engine composites GeoJSONLayer labels in a pass above
// GraphicsLayer content regardless of `map.layers` order, so a cluster's icon
// and count can end up unreadable under a province/district/subdistrict name.
// `layer.labelsVisible` is the only runtime lever for this - there is no way
// to draw the staff graphics "above" the label pass instead.
//
// GeoJSONLayer rather than a GraphicsLayer of polygons: only a feature-based
// layer gives us the label engine (placement, deconfliction, scale ranges) and
// SQL filtering. Hand-drawn graphics would mean reimplementing all of it.
import { useEffect, useRef, useState } from "react";
import GeoJSONLayer from "@arcgis/core/layers/GeoJSONLayer.js";
import type esriMap from "@arcgis/core/Map.js";
import type { Language } from "@/core/config/i18n";
import { boundarySource } from "./boundarySource";
import { BOUNDARY_LEVELS, buildDefinitionExpression, outFieldsFor, type BoundaryLevelConfig } from "./boundaryLevels";
import { createBoundaryLabelClass, createBoundaryRenderer } from "./boundarySymbols";
import { EMPTY_BOUNDARY_SELECTION, type AdminLevel, type BoundaryLayerConfig } from "./boundaryTypes";

interface UseAdminBoundaryLayersOptions {
  mapRef: React.MutableRefObject<esriMap | null>;
  /** True once the MapView has resolved; refs are only safe to touch after this. */
  isReady: boolean;
  /** Undefined on maps that do not show boundaries at all. */
  boundaries?: BoundaryLayerConfig;
  language: Language;
  isDarkTheme: boolean;
  /** True while the staff layer is visible - see the header comment. */
  suppressLabels: boolean;
}

export interface UseAdminBoundaryLayersResult {
  /** True if any level failed to load, for the controls' status line. */
  isError: boolean;
}

/** Undefined only if a future level table drops "district" entirely. */
const DISTRICT_CONFIG: BoundaryLevelConfig | undefined = BOUNDARY_LEVELS.find(
  (config) => config.level === "district"
);

/** The level table by level, so a built layer can find its own config. */
const CONFIG_BY_LEVEL = new Map<AdminLevel, BoundaryLevelConfig>(
  BOUNDARY_LEVELS.map((config) => [config.level, config])
);

function buildLayer(
  config: BoundaryLevelConfig,
  url: string,
  selection: BoundaryLayerConfig["selection"],
  visible: boolean,
  language: Language,
  isDarkTheme: boolean,
  labelsVisible: boolean
): GeoJSONLayer {
  const layer = new GeoJSONLayer({
    id: `boundary-${config.level}`,
    url,
    objectIdField: "OBJECTID",
    // Every feature the source emits is a Polygon. Declared rather than
    // inferred so a level with nothing drawn yet (country today, and all
    // three for a brand-new org) stays a valid EMPTY polygon layer:
    // GeoJSONLayer infers `null` from an empty FeatureCollection, and
    // `isTable` (loaded && geometryType == null) makes the layer view refuse
    // to create with `featurelayerview:table-not-supported` - which
    // `layer.load()` below cannot catch, since a table loads just fine. This
    // also makes the SDK read ONLY Polygon features, so it has to change
    // alongside the MultiPolygon note in boundarySource.ts if the backend
    // starts returning multi-part geometry.
    geometryType: "polygon",
    outFields: outFieldsFor(config),
    // REQUIRED. A popup would swallow map clicks, breaking the reverse-geocode
    // in create mode and the staff hit-test in detail mode.
    popupEnabled: false,
    legendEnabled: false,
    visible,
    definitionExpression: buildDefinitionExpression(config, selection),
    renderer: createBoundaryRenderer(config, isDarkTheme),
    labelingInfo: [createBoundaryLabelClass(config, language, isDarkTheme)],
    labelsVisible
  });
  return layer;
}

export function useAdminBoundaryLayers({
  mapRef,
  isReady,
  boundaries,
  language,
  isDarkTheme,
  suppressLabels
}: UseAdminBoundaryLayersOptions): UseAdminBoundaryLayersResult {
  // Level -> live layer. A Map rather than an array indexed by the level table,
  // because a level is built the first time it is switched on rather than all at
  // once on mount (see the build effect), so "which slot is which" is no longer
  // the table's order.
  const layersRef = useRef<Map<AdminLevel, GeoJSONLayer>>(new Map());
  // Level -> the retained URL that layer is drawing from, so teardown can hand
  // each one back exactly once.
  const urlsRef = useRef<Map<AdminLevel, string>>(new Map());
  // The province set the district layer currently holds. Stops the rebuild effect
  // below from re-fetching a district layer the build effect has just created for
  // that same set (both effects run on the same mount).
  const districtBuiltKeyRef = useRef<string | null>(null);
  // Levels whose build is already running. A second build of the same level - the
  // build effect re-running because another level was switched on while the first
  // was still fetching - would otherwise install two layers over one map slot and
  // leak the loser's blob URL.
  const inFlightLevelsRef = useRef<Set<AdminLevel>>(new Set());
  // Bumped whenever a layer lands, so the district effect can notice a district
  // layer that arrived built for an older selection (the user picked a province
  // while the first build was still fetching) and re-fetch it.
  const [layerVersion, setLayerVersion] = useState(0);
  const [isError, setIsError] = useState(false);

  const isEnabled = Boolean(boundaries);
  const selection = boundaries?.selection;
  const visibility = boundaries?.visibility;
  // The set of selected provinces, as a stable primitive - selection.province
  // is a new array on every apply, so an effect keyed on the array itself
  // would re-run whenever ANY level's selection changed, not just province's.
  const districtProvinceKey = selection?.province.join(",") ?? "";

  // Which levels the map has been asked to show, as a stable primitive. This is
  // what the build effect keys on: it only ever grows, so a level that is toggled
  // off keeps its layer and toggling it back on stays instant.
  const wantedLevelsKey = BOUNDARY_LEVELS.filter((config) => visibility?.[config.level])
    .map((config) => config.level)
    .join(",");

  // The effects below read these through refs so that they can stay keyed on
  // primitives: including the objects as dependencies would tear down and
  // re-download every layer whenever the user changed a checkbox or flipped the
  // theme.
  const selectionRef = useRef(selection);
  const visibilityRef = useRef(visibility);
  const languageRef = useRef(language);
  const isDarkThemeRef = useRef(isDarkTheme);
  const suppressLabelsRef = useRef(suppressLabels);
  const districtProvinceKeyRef = useRef(districtProvinceKey);
  selectionRef.current = selection;
  visibilityRef.current = visibility;
  languageRef.current = language;
  isDarkThemeRef.current = isDarkTheme;
  suppressLabelsRef.current = suppressLabels;
  districtProvinceKeyRef.current = districtProvinceKey;

  /** Every currently-built layer paired with its config. */
  function forEachLayer(fn: (layer: GeoJSONLayer, config: BoundaryLevelConfig) => void): void {
    layersRef.current.forEach((layer, level) => {
      const config = CONFIG_BY_LEVEL.get(level);
      if (config) {
        fn(layer, config);
      }
    });
  }

  /** Remove and release every layer this hook built, leaving nothing behind. */
  function detachAllLayers(map: esriMap | null): void {
    layersRef.current.forEach((layer) => {
      map?.remove(layer);
      layer.destroy();
    });
    layersRef.current.clear();
    urlsRef.current.forEach((url) => boundarySource.releaseLayerUrl(url));
    urlsRef.current.clear();
    districtBuiltKeyRef.current = null;
  }

  // Build each level the first time it is switched on. Deliberately does NOT depend
  // on selection/language/theme - those are applied by the effects below, onto the
  // same layer objects.
  //
  // GATED ON VISIBILITY, not on the selection (rule 4 in the header): a level that is
  // off draws nothing, so fetching, colouring and serialising its whole dataset is
  // pure cost. Under the MinIO source the district level of a nationwide org is 928
  // HTTP objects plus ~2.2 s of adjacency colouring and a ~56 MB FeatureCollection -
  // seconds of blocked main thread per map mount, for a layer nobody can see.
  //
  // Async, because a server-backed source has to fetch before it can produce a URL
  // (see boundarySource.ts). The `isCancelled` guard covers unmount, and a URL that
  // arrives after cancellation is handed straight back - a blob: URL that is never
  // revoked leaks its whole FeatureCollection for the life of the document.
  useEffect(() => {
    const map = mapRef.current;

    // `boundaries` went away for this map: drop what was built rather than leaving
    // stale polygons under a map that no longer renders boundaries.
    if (!isEnabled) {
      detachAllLayers(map);
      return;
    }
    if (!isReady || !map) {
      return;
    }
    const pending = BOUNDARY_LEVELS.filter(
      (config) =>
        visibilityRef.current?.[config.level]
        && !layersRef.current.has(config.level)
        && !inFlightLevelsRef.current.has(config.level)
    );
    if (pending.length === 0) {
      return;
    }
    setIsError(false);

    let isCancelled = false;

    const build = async () => {
      let builtAny = false;
      for (const config of pending) {
        // Captured before the await: it is what the URL this call produces will be
        // built from, and the district rebuild effect compares against it.
        const requestedProvinceKey = districtProvinceKeyRef.current;
        inFlightLevelsRef.current.add(config.level);

        try {
          const url = await boundarySource.getLayerUrl(
            config.level,
            selectionRef.current ?? EMPTY_BOUNDARY_SELECTION
          );

          if (isCancelled) {
            boundarySource.releaseLayerUrl(url);
            return;
          }

          // Read AFTER the await, not before it. The selection is empty on the first
          // render and only fills in once the index resolves, so a value captured at
          // the top of the effect would usually be the empty one - and because the
          // selection effect below runs while the ref is still empty, its update
          // would be lost and every layer would stay filtered to "1=0", drawing
          // nothing at all. The ref is reassigned on every render, so by the time
          // this line runs it holds the current applied selection.
          const layer = buildLayer(
            config,
            url,
            selectionRef.current ?? EMPTY_BOUNDARY_SELECTION,
            visibilityRef.current?.[config.level] ?? false,
            languageRef.current,
            isDarkThemeRef.current,
            // From the ref, not a literal true: the effect below may already have
            // run and found no layers to suppress, so a layer built afterwards has
            // to start in whatever state that effect would have put it in.
            !suppressLabelsRef.current
          );

          layer.load().catch((error: unknown) => {
            console.error(`Failed to load the ${config.level} boundary layer`, error);
            setIsError(true);
          });

          map.add(layer);
          // Bottom of the stack, finest level highest within the group, so the case
          // marker and the staff layer always stay clickable above them. Done after
          // the add because reorder needs the layer to already be in the map.
          map.reorder(layer, config.drawIndex);
          layersRef.current.set(config.level, layer);
          urlsRef.current.set(config.level, url);
          if (config.level === "district") {
            districtBuiltKeyRef.current = requestedProvinceKey;
          }
          builtAny = true;
        }
        finally {
          inFlightLevelsRef.current.delete(config.level);
        }
      }

      // Lets the district effect re-check a district layer that landed built for a
      // selection that has since moved on.
      if (builtAny) {
        setLayerVersion((version) => version + 1);
      }
    };

    build().catch((error: unknown) => {
      if (isCancelled) {
        return;
      }
      console.error("Failed to build the administrative boundary layers", error);
      setIsError(true);
    });

    // Deliberately no teardown here: this effect re-runs whenever another level is
    // switched on, and destroying the layers built so far would throw away geometry
    // the user is already looking at. Teardown is the unmount effect below.
    return () => {
      isCancelled = true;
    };
  }, [isReady, isEnabled, mapRef, wantedLevelsKey]);

  // Tear every layer down when this hook goes away, or when the map it drew on is
  // replaced. Kept out of the build effect's cleanup for the reason stated there.
  useEffect(() => {
    return () => {
      // The ref is read in the cleanup on purpose: the map is built
      // asynchronously, so this effect can run while mapRef.current is still null.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      detachAllLayers(mapRef.current);
    };
  }, [isReady, mapRef]);

  // District: ALSO rebuilt whenever the set of selected provinces changes - see the
  // header comment. Every other level ignores selection changes entirely; this is
  // the one place a selection change re-fetches instead of just re-filtering.
  //
  // The FIRST build belongs to the effect above (which skips a level that is off).
  // This one only replaces an existing district layer, which is what keeps a modal
  // that opens with District hidden from ever touching the nationwide dataset.
  useEffect(() => {
    const map = mapRef.current;
    if (!isReady || !map || !isEnabled || !DISTRICT_CONFIG) {
      return;
    }
    if (!layersRef.current.has("district")) {
      return;
    }
    if (districtBuiltKeyRef.current === districtProvinceKey) {
      return;
    }

    let isCancelled = false;
    const config = DISTRICT_CONFIG;
    // The province set this run is fetching for. Checked again after the await, so
    // a slower run cannot install stale geometry over a newer one.
    const requestedProvinceKey = districtProvinceKey;

    const build = async () => {
      const selectionNow = selectionRef.current ?? EMPTY_BOUNDARY_SELECTION;
      const url = await boundarySource.getLayerUrl(config.level, selectionNow);

      if (isCancelled || districtProvinceKeyRef.current !== requestedProvinceKey) {
        // Torn down, or the selection moved on while this was fetching - the newer
        // run owns the layer now.
        boundarySource.releaseLayerUrl(url);
        return;
      }

      const previousLayer = layersRef.current.get(config.level) ?? null;
      const previousUrl = urlsRef.current.get(config.level) ?? null;

      const layer = buildLayer(
        config,
        url,
        selectionRef.current ?? EMPTY_BOUNDARY_SELECTION,
        visibilityRef.current?.[config.level] ?? false,
        languageRef.current,
        isDarkThemeRef.current,
        !suppressLabelsRef.current
      );
      layer.load().catch((error: unknown) => {
        console.error(`Failed to load the ${config.level} boundary layer`, error);
        setIsError(true);
      });

      // Swapped in before the old one goes: the previous layer's URL has to stay
      // alive until nothing draws from it, and the new geometry is only worth
      // showing once it is actually in the map.
      map.add(layer);
      map.reorder(layer, config.drawIndex);
      layersRef.current.set(config.level, layer);
      urlsRef.current.set(config.level, url);
      districtBuiltKeyRef.current = requestedProvinceKey;

      if (previousLayer) {
        map.remove(previousLayer);
        previousLayer.destroy();
      }
      if (previousUrl) {
        boundarySource.releaseLayerUrl(previousUrl);
      }
    };

    build().catch((error: unknown) => {
      if (isCancelled) {
        return;
      }
      console.error("Failed to build the district boundary layer", error);
      setIsError(true);
    });

    return () => {
      isCancelled = true;
    };
    // districtProvinceKey (not selection itself) is the dependency: a change to
    // which DISTRICTS are checked within an already-selected province must not
    // re-fetch - only a change to the set of selected PROVINCES should.
    // layerVersion re-checks after the first build lands, in case the selection
    // moved while it was fetching.
  }, [isReady, isEnabled, mapRef, districtProvinceKey, layerVersion]);

  // Applied selection -> which areas are drawn, within whatever each layer has
  // already fetched. Still a pure client-side filter: country/province always
  // hold their whole dataset, and district holds every district of whichever
  // provinces are currently selected (see the district effect above) - so
  // narrowing to the actually-checked codes is definitionExpression's job in
  // all three cases, same as before this file supported level-of-detail.
  useEffect(() => {
    if (!isReady || !selection) {
      return;
    }
    forEachLayer((layer, config) => {
      layer.definitionExpression = buildDefinitionExpression(config, selection);
    });
  }, [isReady, selection]);

  // Level toggles. Instant by design - unlike the selection, these are not gated
  // behind the picker's Apply button. Label suppression rides along here rather
  // than getting its own effect: same layers, same iteration, same "isReady"
  // gate - a level that's already invisible just gets its (invisible) labels
  // toggled too, which is harmless.
  useEffect(() => {
    if (!isReady || !visibility) {
      return;
    }
    forEachLayer((layer, config) => {
      layer.visible = visibility[config.level];
      layer.labelsVisible = !suppressLabels;
    });
  }, [isReady, visibility, suppressLabels]);

  // Language and theme. Both rebuild their object rather than mutating it -
  // Accessor does not observe mutation of a nested symbol, so editing the
  // existing TextSymbol in place would appear to do nothing.
  useEffect(() => {
    if (!isReady) {
      return;
    }
    forEachLayer((layer, config) => {
      layer.renderer = createBoundaryRenderer(config, isDarkTheme);
      layer.labelingInfo = [createBoundaryLabelClass(config, language, isDarkTheme)];
    });
  }, [isReady, language, isDarkTheme]);

  return { isError };
}
