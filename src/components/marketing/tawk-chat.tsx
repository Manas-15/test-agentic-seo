"use client";

import { useEffect } from "react";
import Script from "next/script";

type TawkApi = {
  onLoad?: () => void;
  showWidget?: () => void;
  hideWidget?: () => void;
};

declare global {
  interface Window {
    Tawk_API?: TawkApi;
  }
}

// Tawk.to live-chat widget. Mounted only in the (marketing) layout, so the core app and admin never load it.
// Next.js does not remove scripts when a layout unmounts on client-side navigation, and Tawk keeps its
// bubble on the page after that. So hide the widget when this component unmounts and show it again on mount.
export function TawkChat() {
  useEffect(() => {
    let active = true;
    const api = (window.Tawk_API = window.Tawk_API || {});
    api.showWidget?.();
    // The script may finish loading after we have already left the marketing pages.
    api.onLoad = () => {
      if (!active) api.hideWidget?.();
    };
    return () => {
      active = false;
      window.Tawk_API?.hideWidget?.();
    };
  }, []);

  return (
    <Script id="tawk-to" strategy="afterInteractive">{`
var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
(function(){
var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
s1.async=true;
s1.src='https://embed.tawk.to/6b0d73c8d6d1cb3d0325795d/1k8m8oij9';
s1.charset='UTF-8';
s1.setAttribute('crossorigin','*');
s0.parentNode.insertBefore(s1,s0);
})();
`}</Script>
  );
}
