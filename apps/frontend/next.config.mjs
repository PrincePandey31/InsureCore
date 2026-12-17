export default {
  devIndicators: false,
  async rewrites() {
    return ["/ready", "/api/v1/:path*"].map((source) => ({
      source,
      destination: "http://127.0.0.1:5085" + source,
    }));
  },
};
