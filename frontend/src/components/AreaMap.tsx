import { useState } from "react";
import { LocateFixed, MapPin, ArrowUpRight } from "lucide-react";
import type { Entry } from "../lib";

// Neighbourhood centres, never private pickup addresses.
const points: Record<string, [number, number]> = {
  Dhanmondi: [23.7465, 90.376],
  "Mirpur 10": [23.8069, 90.3686],
  Uttara: [23.872, 90.394],
  Banani: [23.7937, 90.4043],
  Mohammadpur: [23.765, 90.358],
  Gulshan: [23.7925, 90.4145],
  "Bashundhara R/A": [23.816, 90.433],
  Badda: [23.7805, 90.426],
};
export function AreaMap({
  areas,
  selected,
}: {
  areas: Entry[];
  selected?: Entry;
}) {
  const [choice, pick] = useState("");
  const [position, locate] = useState<[number, number]>();
  const [waiting, busy] = useState(false),
    [error, report] = useState("");
  function findMe() {
    report("");
    if (!navigator.geolocation) {
      report("Location is unavailable. Choose an area manually.");
      return;
    }
    busy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const latitude = Number(coords.latitude.toFixed(3)),
          longitude = Number(coords.longitude.toFixed(3));
        locate([latitude, longitude]);
        busy(false);
        if (!selected) {
          const nearby = areas
            .flatMap((a) => {
              const p =
                a.city.toLowerCase() === "dhaka" ? points[a.name] : undefined;
              if (!p) return [];
              const distance =
                111 *
                Math.hypot(
                  p[0] - latitude,
                  (p[1] - longitude) * Math.cos((latitude * Math.PI) / 180),
                );
              return [{ id: a.id, distance }];
            })
            .sort((a, b) => a.distance - b.distance)[0];
          if (nearby && nearby.distance < 5) pick(nearby.id);
          else
            report(
              "No mapped area centre within 5 km. Check the service list before booking.",
            );
        }
      },
      (e) => {
        busy(false);
        report(
          e.code === 1
            ? "Location permission denied. Choose an area manually."
            : "Could not locate you. Try again or use the area list.",
        );
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false },
    );
  }
  const area = selected || areas.find((a) => a.id === choice) || areas[0];
  if (!area) return <p>Service areas coming soon.</p>;
  const point =
    position ??
    (area.city.toLowerCase() === "dhaka" ? points[area.name] : undefined);
  const [lat, lng] = point || [23.803, 90.397];
  const bounds = point
    ? [lng - 0.023, lat - 0.016, lng + 0.023, lat + 0.016]
    : [90.315, 23.69, 90.49, 23.91];
  const url =
    "https://www.openstreetmap.org/export/embed.html?bbox=" +
    bounds.join("%2C") +
    "&layer=mapnik" +
    (point ? "&marker=" + lat + "%2C" + lng : "");
  const link = point
    ? "https://www.openstreetmap.org/?mlat=" +
      lat +
      "&mlon=" +
      lng +
      "#map=15/" +
      lat +
      "/" +
      lng
    : "https://www.openstreetmap.org/search?query=" +
      encodeURIComponent(area.name + ", " + area.city);
  return (
    <div className={"coverage " + (selected ? "compactMap" : "")}>
      <div>
        <small>Service area · {area.city}</small>
        {!selected && (
          <div className="areaPicker">
            {areas.map((a) => (
              <button
                type="button"
                key={a.id}
                onClick={() => {
                  locate(undefined);
                  report("");
                  pick(a.id);
                }}
                disabled={waiting}
                aria-pressed={area.id === a.id}
              >
                {a.name}
              </button>
            ))}
          </div>
        )}
        <div className="locate">
          <button
            type="button"
            disabled={waiting}
            onClick={() => {
              if (position) {
                locate(undefined);
                report("");
              } else findMe();
            }}
          >
            <LocateFixed size={17} />
            {position
              ? "Show area centre"
              : waiting
                ? "Locating…"
                : "Use my location"}
          </button>
          <p>
            With permission, OpenStreetMap receives your approximate location to
            display the map. Your pickup address stays unchanged.
          </p>
          <div role="status">
            {error ||
              (position
                ? selected
                  ? "Showing your location."
                  : "Showing your location. Nearest listed area shown below, subject to availability."
                : "")}
          </div>
        </div>
        <h3 className="row">
          <MapPin size={20} />
          {area.name}
        </h3>
        <p>{area.description}</p>
        <a href={link} target="_blank" rel="noreferrer" className="row">
          {position ? "Open location map" : "Open area map"}{" "}
          <ArrowUpRight size={16} />
        </a>
      </div>
      <div>
        {point && (
          <iframe
            key={area.id}
            loading="lazy"
            title={
              position ? "Your approximate location" : area.name + " area map"
            }
            src={url}
            referrerPolicy="no-referrer"
          />
        )}
        <small>
          {position
            ? "Approximate location · "
            : point
              ? "Approximate area centre · "
              : ""}
          © OpenStreetMap contributors
        </small>
      </div>
    </div>
  );
}
