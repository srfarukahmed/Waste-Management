import { Pickup, users, scope } from "./db.js";
import type { PipelineStage } from "mongoose";
export async function report(u: any) {
  const group = (
    key: any,
    value: any = 1,
  ): PipelineStage.FacetPipelineStage[] => [
    { $group: { _id: key, value: { $sum: value } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, name: "$_id", value: { $round: ["$value", 2] } } },
  ];
  const month = (key: string) => ({
    $dateToString: { date: key, format: "%Y-%m", timezone: "Asia/Dhaka" },
  });
  const [r] = await Pickup.aggregate([
    { $match: scope(u) },
    {
      $facet: {
        status: group("$status"),
        monthly: group(month("$createdAt")),
        revenue: [
          { $match: { payment: "PAID" } },
          ...group(month("$paidAt"), "$final"),
        ],
        area: [
          { $match: { collectedAt: { $exists: true } } },
          ...group("$area.name"),
        ],
        weights: [
          { $unwind: "$items" },
          { $match: { "items.actual": { $exists: true } } },
          ...group("$items.name", "$items.actual"),
        ],
        collected: [
          { $unwind: "$items" },
          { $match: { collectedAt: { $exists: true } } },
          ...group(month("$collectedAt"), "$items.actual"),
        ],
        centers: [
          { $unwind: "$items" },
          { $match: { "items.processing": "PROCESSED" } },
          ...group(
            { $ifNull: ["$items.center", "Unspecified"] },
            "$items.recycled",
          ),
        ],
        totals: [
          { $unwind: "$items" },
          {
            $group: {
              _id: null,
              recycled: { $sum: "$items.recycled" },
              residual: { $sum: "$items.residual" },
            },
          },
        ],
      },
    },
  ]);
  const sum = (a: any[]) => a.reduce((n, x) => n + x.value, 0);
  const count = (k: string) =>
    r.status.find((x: any) => x.name === k)?.value || 0;
  const { recycled = 0, residual = 0 } = r.totals[0] || {};
  const admin = u.role === "admin",
    op = u.role === "operator";
  return {
    stats: {
      ...(admin
        ? {
            "Total customers": await users.countDocuments({ role: "customer" }),
            "Total admins": await users.countDocuments({ role: "admin" }),
            "Total operators": await users.countDocuments({ role: "operator" }),
          }
        : {}),
      [op ? "Total assigned requests" : "Total requests"]: sum(r.status),
      ...(op
        ? {
            "New assigned requests": count("APPROVED"),
            "Collected requests": sum(r.area),
          }
        : { "Pending requests": count("REQUESTED") }),
      "Scheduled pickups": count("SCHEDULED"),
      "Completed collections": count("COMPLETED"),
      "Total collected (kg)": sum(r.weights),
      ...(admin
        ? { "Recycled (kg)": recycled, Revenue: sum(r.revenue) }
        : op
          ? {}
          : { "Total paid": sum(r.revenue) }),
    },
    charts: {
      "Request status": r.status,
      "Weight by category (kg)": r.weights,
      "Monthly collection (kg)": r.collected,
      ...(admin
        ? {
            "Monthly requests": r.monthly,
            "Monthly revenue (৳)": r.revenue,
            "Collections by area": r.area,
            "Center recovery (kg)": r.centers,
            "Sorted waste (kg)": [
              { name: "Recycled", value: recycled },
              { name: "Residual", value: residual },
            ],
          }
        : {}),
    },
  };
}
