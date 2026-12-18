import "server-only";

/** Takes a screenshot of a public URL. Returns JPEG bytes. */
export async function takeScreenshot(accessKey: string, url: string): Promise<{ mime: string; data: Buffer }> {
  const params = new URLSearchParams({
    access_key: accessKey,
    url,
    format: "jpg",
    image_quality: "80",
    viewport_width: "1280",
    viewport_height: "800",
    device_scale_factor: "1",
    block_ads: "true",
    block_cookie_banners: "true",
    block_banners_by_heuristics: "true",
    block_chats: "true",
    delay: "2",
    timeout: "60",
  });
  const res = await fetch(`https://api.screenshotone.com/take?${params}`);
  if (!res.ok) throw new Error(`ScreenshotOne error ${res.status} for ${url}: ${(await res.text()).slice(0, 200)}`);
  return { mime: res.headers.get("content-type") || "image/jpeg", data: Buffer.from(await res.arrayBuffer()) };
}

export async function screenshotTest(accessKey: string) {
  const res = await fetch(`https://api.screenshotone.com/usage?access_key=${encodeURIComponent(accessKey)}`);
  if (!res.ok) throw new Error(`ScreenshotOne error ${res.status}`);
  const data = (await res.json()) as { total?: number; available?: number; used?: number };
  return `Connected. Used ${data.used ?? "?"} of ${data.total ?? "?"} screenshots this period.`;
}
