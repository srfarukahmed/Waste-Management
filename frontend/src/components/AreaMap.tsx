import { useState } from "react";
import { MapPin, ArrowUpRight } from "lucide-react";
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
  const area = selected || areas.find((a) => a.id === choice) || areas[0];
  if (!area) return <p>Service areas coming soon.</p>;
  const point =
    area.city.toLowerCase() === "dhaka" ? points[area.name] : undefined;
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
                onClick={() => pick(a.id)}
                aria-pressed={area.id === a.id}
              >
                {a.name}
              </button>
            ))}
          </div>
        )}
        <h3 className="row">
          <MapPin size={20} />
          {area.name}
        </h3>
        <p>{area.description}</p>
        <a href={link} target="_blank" rel="noreferrer" className="row">
          Open area map <ArrowUpRight size={16} />
        </a>
      </div>
      <div>
        {point && (
          <iframe
            key={area.id}
            loading="lazy"
            title={area.name + " area map"}
            src={url}
            referrerPolicy="no-referrer"
          />
        )}
        <small>
          {point ? "Approximate area centre · " : ""}© OpenStreetMap
          contributors
        </small>
      </div>
    </div>
  );
}
