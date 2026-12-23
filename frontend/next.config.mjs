const awaitingApi = !!process.env.VERCEL && !process.env.API_ORIGIN;
export default {
  env: { NEXT_PUBLIC_AWAITING_API: String(awaitingApi) },
  async rewrites() {
    if (awaitingApi) return [];
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.API_ORIGIN || "http://localhost:4000") + "/api/:path*",
      },
    ];
  },
  devIndicators: false,
  experimental: { cpus: 2 },
};
