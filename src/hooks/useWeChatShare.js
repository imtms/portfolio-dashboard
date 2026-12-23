import { useEffect, useRef } from "react";

const WX_SDK_SRC = "https://res.wx.qq.com/open/js/jweixin-1.6.0.js";
let wxSdkPromise = null;

function isWeChatBrowser() {
  return typeof navigator !== "undefined" && /MicroMessenger/i.test(navigator.userAgent);
}

function loadWeChatSdk() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.wx) return Promise.resolve(window.wx);
  wxSdkPromise ??= new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = WX_SDK_SRC;
    script.async = true;
    script.onload = () => resolve(window.wx || null);
    script.onerror = () => {
      wxSdkPromise = null;
      resolve(null);
    };
    document.head.append(script);
  });
  return wxSdkPromise;
}

export function useWeChatShare({ title, description, url, imgUrl }) {
  const thumbnailRef = useRef(null);

  useEffect(() => {
    if (!isWeChatBrowser()) return undefined;
    // Load the offscreen fallback in WeChat even when the SDK is disabled.
    if (thumbnailRef.current) thumbnailRef.current.loading = "eager";
    let cancelled = false;
    const currentUrl = window.location.href.split("#")[0];
    const shareLink = url || currentUrl;

    async function configure() {
      try {
        const res = await fetch(`/api/wechat-signature?url=${encodeURIComponent(currentUrl)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!data?.enabled || cancelled) return;

        const wx = await loadWeChatSdk();
        if (!wx || cancelled) return;

        wx.config({
          debug: false,
          appId: data.appId,
          timestamp: data.timestamp,
          nonceStr: data.nonceStr,
          signature: data.signature,
          jsApiList: ["updateAppMessageShareData", "updateTimelineShareData"],
        });

        wx.ready(() => {
          if (cancelled) return;
          wx.updateAppMessageShareData?.({
            title,
            desc: description,
            link: shareLink,
            imgUrl,
          });
          wx.updateTimelineShareData?.({
            title,
            link: shareLink,
            imgUrl,
          });
        });
      } catch {
        // Silently degrade to Open Graph / itemprop / fallback cover image
      }
    }

    configure();
    return () => {
      cancelled = true;
    };
  }, [title, description, url, imgUrl]);

  return thumbnailRef;
}
