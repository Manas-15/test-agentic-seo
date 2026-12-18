import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Home-screen icon for iPhone and iPad: the same mark as icon.svg (iOS rounds the corners itself).
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg, #3f9360, #337046)", alignItems: "center", justifyContent: "center" }}>
        <svg width="150" height="150" viewBox="8 8 48 48">
          <path d="M18 15h28a6 6 0 0 1 6 6v17a6 6 0 0 1-6 6H32l-9 8v-8h-5a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6z" fill="#ffffff" />
          <path d="M32 19.5c1.1 6.2 4.3 9.4 10.5 10.5-6.2 1.1-9.4 4.3-10.5 10.5-1.1-6.2-4.3-9.4-10.5-10.5 6.2-1.1 9.4-4.3 10.5-10.5z" fill="#337046" />
        </svg>
      </div>
    ),
    size,
  );
}
