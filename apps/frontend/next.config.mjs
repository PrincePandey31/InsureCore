import path from "node:path";

const api = process.env.INSURECORE_API_ORIGIN ?? "http://127.0.0.1:5085";
const parsed = new URL(api);
if (parsed.protocol !== "http:" || parsed.origin !== api) throw Error("Expected internal API HTTP origin");
const development = process.env.NODE_ENV !== "production";
export default {
  devIndicators: false,
  poweredByHeader: false,
  ...(process.env.INSURECORE_STANDALONE === "1"
    ? { output: "standalone", outputFileTracingRoot: path.resolve(import.meta.dirname, "../..") }
    : {}),
  async headers() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" + (development ? " 'unsafe-eval'" : ""),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'" + (development ? " ws:" : ""),
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join("; ");
    return [{
      source: "/:path*",
      headers: [
        {key:"X-Content-Type-Options",value:"nosniff"},
        {key:"X-Frame-Options",value:"DENY"},
        {key:"Referrer-Policy",value:"no-referrer"},
        {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
        {key:"Content-Security-Policy",value:csp},
      ]
    }];
  },
  async rewrites() {
    return ["/ready", "/api/v1/:path*"].map(source => ({
      source,
      destination: api + source,
    }));
  },
};
