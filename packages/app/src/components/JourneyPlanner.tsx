import { useEffect, useMemo, useRef } from "react";
import { displayName, type JourneyResult } from "@nodal/core";
import { t } from "../i18n.js";
import { stationDisplayName, useEditor } from "../store/useEditor.js";
import { CloseIcon } from "./Icons.js";

/**
 * Floating route planner card. The route itself is computed by the canvas and
 * passed in, so the canvas overlay and the itinerary always show one result.
 */
export function JourneyPlanner({ result }: { result: JourneyResult | null }) {
  const map = useEditor((s) => s.map);
  const journeyFrom = useEditor((s) => s.journeyFrom);
  const journeyTo = useEditor((s) => s.journeyTo);
  const setJourneyFrom = useEditor((s) => s.setJourneyFrom);
  const setJourneyTo = useEditor((s) => s.setJourneyTo);
  const swapJourney = useEditor((s) => s.swapJourney);
  const clearJourney = useEditor((s) => s.clearJourney);
  const closeJourney = useEditor((s) => s.closeJourney);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (k: string) => t(uiLang, k);

  const from = journeyFrom && map.stations[journeyFrom] ? journeyFrom : null;
  const to = journeyTo && map.stations[journeyTo] ? journeyTo : null;
  const stations = useMemo(
    () =>
      Object.values(map.stations).sort((a, b) =>
        stationDisplayName(map, a.id, uiLang).localeCompare(stationDisplayName(map, b.id, uiLang)),
      ),
    [map, uiLang],
  );

  // Frame the route when the pair of endpoints changes. Editing the map while
  // the planner is open keeps the current view instead of jumping around.
  // On a wide canvas the card takes the top-left corner, so frame the route in
  // the open area to its right; on narrow screens keep it below the card.
  const lastFit = useRef<string | null>(null);
  useEffect(() => {
    if (!from || !to || !result?.found || from === to) {
      lastFit.current = null;
      return;
    }
    const key = `${from}\u0000${to}`;
    if (lastFit.current === key) return;
    lastFit.current = key;
    const canvasWidth =
      typeof document !== "undefined"
        ? document.querySelector<SVGSVGElement>(".canvas-svg")?.getBoundingClientRect().width ?? 0
        : 0;
    const insets = canvasWidth >= 760 ? { left: 360, top: 12 } : { top: 340 };
    useEditor.getState().focusStations(result.stations, insets);
  }, [from, to, result]);

  const sameStation = Boolean(from && to && from === to);
  const empty = !from || !to;

  return (
    <section className="journey-card" role="region" aria-label={tr("JourneyPlanner")}>
      <div className="journey-head">
        <span className="journey-title">{tr("JourneyPlanner")}</span>
        <div className="journey-head-actions">
          {(from || to) && (
            <button
              type="button"
              className="journey-icon-btn"
              onClick={clearJourney}
              title={tr("JourneyClear")}
              aria-label={tr("JourneyClear")}
            >
              ↺
            </button>
          )}
          <button
            type="button"
            className="journey-icon-btn"
            onClick={closeJourney}
            title={tr("JourneyClose")}
            aria-label={tr("JourneyClose")}
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      <div className="journey-fields">
        <label className="journey-field">
          <span>{tr("JourneyFrom")}</span>
          <select
            className="prop-input"
            aria-label={tr("JourneyFrom")}
            value={from ?? ""}
            onChange={(e) => setJourneyFrom(e.target.value || null)}
          >
            <option value="">{tr("JourneyChooseStation")}</option>
            {stations.map((station) => (
              <option key={station.id} value={station.id}>
                {stationDisplayName(map, station.id, uiLang, tr("Station"))}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="journey-swap"
          onClick={swapJourney}
          title={tr("JourneySwap")}
          aria-label={tr("JourneySwap")}
          disabled={!from && !to}
        >
          ⇄
        </button>
        <label className="journey-field">
          <span>{tr("JourneyTo")}</span>
          <select
            className="prop-input"
            aria-label={tr("JourneyTo")}
            value={to ?? ""}
            onChange={(e) => setJourneyTo(e.target.value || null)}
          >
            <option value="">{tr("JourneyChooseStation")}</option>
            {stations.map((station) => (
              <option key={station.id} value={station.id}>
                {stationDisplayName(map, station.id, uiLang, tr("Station"))}
              </option>
            ))}
          </select>
        </label>
      </div>

      {empty ? (
        <p className="journey-note">{tr("JourneyPickStations")}</p>
      ) : sameStation ? (
        <p className="journey-note">{tr("JourneySameStation")}</p>
      ) : result?.found ? (
        <>
          <div className="journey-stats">
            <span className="journey-stat">
              <strong>{result.stops}</strong>
              {tr("JourneyStops")}
            </span>
            <span className="journey-stat">
              <strong>{result.transfers}</strong>
              {tr("JourneyTransfers")}
            </span>
            <span className="journey-stat">
              <strong>{result.walks}</strong>
              {tr("JourneyWalks")}
            </span>
          </div>
          <ol className="journey-legs">
            {result.legs.map((leg, index) =>
              leg.kind === "ride" ? (
                <li key={`${leg.lineId}-${index}`} className="journey-leg" data-kind="ride">
                  <div className="journey-leg-head">
                    <span
                      className="journey-swatch"
                      style={{ background: map.lines[leg.lineId]?.color ?? "var(--color-text-tertiary)" }}
                    />
                    <span className="journey-leg-name">
                      {map.lines[leg.lineId]
                        ? displayName(map.lines[leg.lineId]!.name, map.lines[leg.lineId]!.id, uiLang)
                        : leg.lineId}
                    </span>
                  </div>
                  <div className="journey-stops">
                    {leg.stations.map((id, stopIndex) => (
                      <span key={`${id}-${stopIndex}`}>
                        {stopIndex > 0 && (
                          <span className="journey-arrow" aria-hidden="true">
                            {" → "}
                          </span>
                        )}
                        {stationDisplayName(map, id, uiLang, tr("Station"))}
                      </span>
                    ))}
                  </div>
                </li>
              ) : (
                <li key={`walk-${index}`} className="journey-leg journey-leg-walk" data-kind="walk">
                  <div className="journey-leg-head">
                    <span className="journey-walk-label">{tr("JourneyWalk")}</span>
                  </div>
                  <div className="journey-stops">
                    {stationDisplayName(map, leg.from, uiLang, tr("Station"))}
                    <span className="journey-arrow" aria-hidden="true">
                      {" → "}
                    </span>
                    {stationDisplayName(map, leg.to, uiLang, tr("Station"))}
                  </div>
                </li>
              ),
            )}
          </ol>
        </>
      ) : (
        <p className="journey-note journey-note-error">{tr("JourneyNoRoute")}</p>
      )}
    </section>
  );
}
