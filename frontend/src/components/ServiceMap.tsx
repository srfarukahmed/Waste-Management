import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
export function ServiceMap({
  lat,
  lng,
  title,
}: {
  lat: number;
  lng: number;
  title: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let active = true,
      dispose = () => {};
    fail(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        import("leaflet")
          .then((L) => {
            if (!active) return;
            const map = L.map(el, {
              scrollWheelZoom: false,
              attributionControl: false,
            }).setView([lat, lng], 14);
            const tiles = L.tileLayer(
              "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
              { maxZoom: 19 },
            );
            let loaded = false;
            tiles.on("tileload", () => {
              loaded = true;
              fail(false);
            });
            tiles.on("load", () => fail(!loaded));
            tiles.addTo(map);
            L.circleMarker([lat, lng], {
              radius: 10,
              color: "#fff",
              weight: 3,
              fillColor: "#048567",
              fillOpacity: 1,
            }).addTo(map);
            const resizer = new ResizeObserver(() => map.invalidateSize());
            resizer.observe(el);
            dispose = () => {
              resizer.disconnect();
              map.remove();
            };
          })
          .catch(() => {
            if (active) fail(true);
          });
      },
      { rootMargin: "180px" },
    );
    observer.observe(el);
    return () => {
      active = false;
      observer.disconnect();
      dispose();
    };
  }, [lat, lng]);
  return (
    <div className="serviceMap">
      <div role="region" ref={ref} aria-label={title} className="mapCanvas" />
      {failed && (
        <p role="status">Map unavailable — use the map link instead</p>
      )}
      <a
        className="mapCredit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
