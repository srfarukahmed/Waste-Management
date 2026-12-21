export default {
  async redirects() {
    return [
      { source: "/500", destination: "/server-error", permanent: false },
      { source: "/404", destination: "/page-not-found", permanent: false },
    ];
  },
  async rewrites() {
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
