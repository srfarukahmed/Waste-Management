import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
} from "recharts";
import {
  Package,
  ChartColumnIncreasing,
  Wallet,
  Users,
  Truck,
  CalendarDays,
  Recycle,
  Leaf,
  Trash2,
} from "lucide-react";
import { Data, money } from "../lib";

const palette = [
  "#39b393",
  "#ffa44c",
  "#a56beb",
  "#429afa",
  "#f37a85",
  "#317a86",
];
const format = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const weekly = "Requests · last 7 days";
function week(requests: Data["requests"]) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() + 6 * 3600000 - (6 - i) * 86400000);
    return {
      key: date.toISOString().slice(0, 10),
      name: date.toLocaleDateString("en-US", {
        timeZone: "UTC",
        weekday: "short",
      }),
      value: 0,
    };
  });
  for (const r of requests) {
    const day = days.find(
      (d) =>
        d.key ===
        new Date(Date.parse(r.createdAt) + 21600000).toISOString().slice(0, 10),
    );
    if (day) day.value++;
  }
  return days;
}
export function Overview({ data }: { data: Data }) {
  const { stats, charts, requests } = data;
  const [view, change] = useState(weekly);
  const main = [
    "Total requests",
    "Total assigned requests",
    "Total collected (kg)",
    "Revenue",
    "Total paid",
    "Total customers",
    "Scheduled pickups",
    "Completed collections",
  ]
    .filter((k) => k in stats)
    .slice(0, 4);
  const rest = Object.keys(stats).filter(
    (k) => !main.includes(k) && k !== "Recycled (kg)",
  );
  const points = view === weekly ? week(requests) : charts[view];
  const peak = Math.max(...points.map((p) => p.value), 0);
  const weights = charts["Weight by category (kg)"]
    .filter((p) => p.value > 0)
    .map((p, i) => ({ ...p, fill: palette[i % palette.length] }));
  const [itemTotal, residual] = requests
    .flatMap((r) => r.items)
    .reduce(
      ([a, b], item) => [a + (item.recycled ?? 0), b + (item.residual ?? 0)],
      [0, 0],
    );
  const recycled = stats["Recycled (kg)"] ?? itemTotal;
  const processed = recycled + residual;
  const rate = processed ? Math.round((recycled / processed) * 100) : 0;
  return (
    <>
      <div className="metrics">
        {main.map((key, i) => {
          const Icon = [
            Package,
            ChartColumnIncreasing,
            /paid|Revenue/.test(key) ? Wallet : CalendarDays,
            key === "Total customers" ? Users : Truck,
          ][i];
          return (
            <div className="tile" key={key}>
              <div>
                <i style={{ backgroundColor: palette[[0, 1, 3, 2][i]] }}>
                  <Icon size={21} />
                </i>
                {key}
              </div>
              <strong>
                {/paid|Revenue/.test(key)
                  ? money(stats[key])
                  : format(stats[key])}
              </strong>
            </div>
          );
        })}
      </div>
      <div className="reports">
        <div className="tile">
          <h3>Collection overview</h3>
          <div className="subStats">
            {rest.map((k, i) => {
              const Icon = [Truck, CalendarDays, Package, Recycle, Users][i];
              return (
                <div key={k}>
                  <Icon size={19} />
                  {k}
                  <strong>{format(stats[k])}</strong>
                </div>
              );
            })}
          </div>
        </div>
        <div className="tile">
          <select
            aria-label="Activity report"
            value={view}
            onChange={(e) => change(e.target.value)}
          >
            {[weekly, ...Object.keys(charts)].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {points.length ? (
            <ResponsiveContainer width="100%" height={214}>
              <BarChart
                margin={{ top: 18, right: 14, bottom: 5 }}
                data={points.map((p) => ({
                  ...p,
                  fill: p.value === peak ? "#069873" : "#e4e8ef",
                }))}
              >
                <CartesianGrid vertical={false} strokeDasharray="4 5" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                />
                <YAxis
                  width={50}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  allowDecimals={/kg|revenue/.test(view)}
                  tickFormatter={(n) =>
                    Intl.NumberFormat("en", { notation: "compact" }).format(n)
                  }
                />
                <Tooltip cursor={{ fill: "#edf9f6" }} />
                <Bar
                  name={view}
                  dataKey="value"
                  maxBarSize={46}
                  radius={[7, 7, 3, 3]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p>No activity yet.</p>
          )}
        </div>
        <div className="tile impact">
          <h3>
            <Recycle size={19} />
            Environmental impact
          </h3>
          <div>Recycled share of processed waste</div>
          <div className="meter">
            <div style={{ width: rate + "%" }} />
            <b>{processed ? rate + "%" : "—"}</b>
          </div>
          {processed
            ? format(processed) + " kg processed"
            : "No processed waste yet"}
          <div className="totals">
            <div>
              <Leaf size={18} />
              <strong>{format(recycled)} kg</strong>Recycled
            </div>
            <div>
              <Trash2 size={18} />
              <strong>{format(residual)} kg</strong>Residual
            </div>
          </div>
        </div>
        <div className="tile">
          <h3>Materials breakdown</h3>
          {weights.length ? (
            <div className="materials">
              <div>
                {weights.map((w) => (
                  <div key={w.name}>
                    <i style={{ backgroundColor: w.fill }} />
                    {w.name}
                    <b>{format(w.value)} kg</b>
                  </div>
                ))}
              </div>
              <ResponsiveContainer width="100%" height={188}>
                <PieChart>
                  <Pie
                    data={weights}
                    dataKey="value"
                    startAngle={90}
                    endAngle={-270}
                    innerRadius="66%"
                    outerRadius="95%"
                    paddingAngle={2}
                    cornerRadius={5}
                    isAnimationActive={false}
                  />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p>Collected materials will appear here after weighing.</p>
          )}
        </div>
      </div>
    </>
  );
}
