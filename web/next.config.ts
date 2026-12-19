import type { NextConfig } from "next";

const imgSrcHosts = [
  "'self'",
  "data:",
  "blob:",
  "https://telegra.ph",
  "https://*.telegra.ph",
  "https://*.telegram.org",
  "https://*.telesco.pe",
  "https://raw.githubusercontent.com",
  "https://user-images.githubusercontent.com",
  "https://camo.githubusercontent.com",
  "https://github.com",
  "https://i.postimg.cc",
  "https://postimg.cc",
  "https://i.ibb.co",
  "https://ibb.co",
  "https://lh3.googleusercontent.com",
  "https://*.crdroid.net",
  "https://*.lineageos.org",
  "https://*.evolution-x.org",
  "https://*.pixelos.net",
  "https://*.grapheneos.org",
].join(" ");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `img-src ${imgSrcHosts};`,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
