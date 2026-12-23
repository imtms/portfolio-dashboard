import { useEffect, useId, useMemo, useRef, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { absoluteUrl, buildWeChatShareText, copyrightOwner, defaultWeChatImage, siteName } from "../../lib/site";
import styles from "../../styles/Share.module.css";

const noopSubscribe = () => () => {};
const getIsWeChatSnapshot = () => typeof navigator !== "undefined" && /MicroMessenger/i.test(navigator.userAgent);
const getCanNativeShareSnapshot = () => typeof navigator !== "undefined" && typeof navigator.share === "function";
const getFalseSnapshot = () => false;

const copyTimers = new WeakMap();
let copyListenerInstalled = false;
let lastAnnouncement = "";

function legacyCopy(text) {
  const previousFocus = document.activeElement;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

function reportCopyStatus(button, ok) {
  const tip = button.nextElementSibling;
  if (!tip) return;
  clearTimeout(copyTimers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");

  const okLabel = button.getAttribute("data-copy-ok") || "已复制";
  const failLabel = button.getAttribute("data-copy-fail") || "复制失败";
  let message = ok ? okLabel : failLabel;
  if (message === lastAnnouncement) message += "\u00A0";
  lastAnnouncement = message;

  tip.textContent = "";
  void button.offsetWidth;
  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  requestAnimationFrame(() => {
    tip.textContent = message;
  });
  copyTimers.set(
    button,
    setTimeout(() => {
      button.removeAttribute("data-copied");
      button.removeAttribute("data-failed");
      tip.textContent = "";
    }, 2000),
  );
}

async function copyFromTarget(button, target) {
  if (!button || !target) return;
  const text = target.matches("input, textarea") ? target.value : target.innerText.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    reportCopyStatus(button, true);
  } catch {
    try {
      if (!legacyCopy(text)) throw new Error("Copy failed");
      reportCopyStatus(button, true);
    } catch {
      reportCopyStatus(button, false);
    }
  }
}

function ensureCopyCommandListener() {
  if (typeof window === "undefined" || copyListenerInstalled) return;
  copyListenerInstalled = true;

  if ("CommandEvent" in window) {
    document.addEventListener(
      "command",
      (event) => {
        if (event.command === "--copy") {
          copyFromTarget(event.source, event.target);
        }
      },
      true,
    );
  } else {
    document.addEventListener("click", (event) => {
      if (event.defaultPrevented) return;
      const button = event.target?.closest?.('button[command="--copy"]');
      if (!button) return;
      const targetId = button.getAttribute("commandfor");
      const target = targetId ? document.getElementById(targetId) : null;
      if (target) copyFromTarget(button, target);
    });
  }
}

function buildQrSvgPath(url) {
  try {
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const margin = 2;
    let d = "";
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (data[y * size + x]) {
          d += `M${x + margin},${y + margin}h1v1h-1z`;
        }
      }
    }
    return { viewBox: `0 0 ${size + margin * 2} ${size + margin * 2}`, d };
  } catch {
    return null;
  }
}

function WeChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={styles.icon}>
      <path d="M9.5 4C5.36 4 2 6.84 2 10.35c0 1.98 1.07 3.74 2.74 4.9L4 17.8l2.73-1.36c.87.26 1.8.41 2.77.41.29 0 .57-.02.85-.05a5.5 5.5 0 0 1-.27-1.7c0-3.13 2.91-5.67 6.5-5.67.22 0 .44.01.66.03C16.69 6.37 13.43 4 9.5 4Zm-2.6 4.7a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm5.2 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM16.58 10.6c-3.0 0-5.42 2.07-5.42 4.62 0 2.56 2.42 4.63 5.42 4.63.69 0 1.35-.11 1.96-.31l2.11 1.05-.56-1.97c1.18-.85 1.91-2.06 1.91-3.4 0-2.55-2.43-4.62-5.42-4.62Zm-1.88 3.32a.85.85 0 1 1 0 1.7.85.85 0 0 1 0-1.7Zm3.76 0a.85.85 0 1 1 0 1.7.85.85 0 0 1 0-1.7Z" />
    </svg>
  );
}

function CopySwapIcon() {
  return (
    <span className={styles.copyIconSwap} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={styles.copyGlyph}>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </svg>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={styles.checkGlyph}>
        <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export default function ShareBar({
  title,
  description,
  path,
  lang = "zh-CN",
  compact = false,
  className = "",
}) {
  const isEn = lang === "en";
  const dialogRef = useRef(null);
  const baseId = useId();
  const dialogTitleId = `${baseId}-title`;
  const urlFieldId = `${baseId}-url`;
  const textFieldId = `${baseId}-text`;

  const isWeChat = useSyncExternalStore(noopSubscribe, getIsWeChatSnapshot, getFalseSnapshot);
  const canNativeShare = useSyncExternalStore(noopSubscribe, getCanNativeShareSnapshot, getFalseSnapshot);

  const canonicalUrl = absoluteUrl(path);
  const wechatSnippet = useMemo(
    () => buildWeChatShareText({ title, description, url: canonicalUrl }),
    [title, description, canonicalUrl],
  );
  const qr = useMemo(() => buildQrSvgPath(canonicalUrl), [canonicalUrl]);

  useEffect(() => {
    ensureCopyCommandListener();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (typeof HTMLDialogElement === "undefined" || "closedBy" in HTMLDialogElement.prototype) {
      return undefined;
    }
    const onBackdropClick = (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!isDialogContent) dialog.close();
    };
    dialog.addEventListener("click", onBackdropClick);
    return () => dialog.removeEventListener("click", onBackdropClick);
  }, []);

  const openModal = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title, text: description, url: canonicalUrl });
    } catch {
      // User dismissed native share sheet
    }
  };

  return (
    <div className={`${styles.shareBar}${compact ? ` ${styles.shareBarCompact}` : ""}${className ? ` ${className}` : ""}`}>
      <textarea id={urlFieldId} readOnly tabIndex={-1} aria-hidden="true" className="visually-hidden" value={canonicalUrl} />
      <textarea id={textFieldId} readOnly tabIndex={-1} aria-hidden="true" className="visually-hidden" value={wechatSnippet} />

      <button type="button" onClick={openModal} className={`${styles.shareBtn} ${styles.wechatBtn}`}>
        <WeChatIcon />
        <span>{isEn ? "WeChat Share" : "微信分享"}</span>
      </button>

      <span className={styles.copyWrap}>
        <button
          type="button"
          className={styles.shareBtn}
          {...{ command: "--copy", commandfor: urlFieldId }}
          data-copy-ok={isEn ? "Copied" : "已复制"}
          data-copy-fail={isEn ? "Copy failed" : "复制失败"}
        >
          <CopySwapIcon />
          <span>{isEn ? "Copy link" : "复制链接"}</span>
        </button>
        <span className={styles.copyTip} role="status" />
      </span>

      {canNativeShare && !compact && (
        <button type="button" onClick={handleNativeShare} className={styles.shareBtn}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={styles.icon}>
            <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{isEn ? "Share" : "更多分享"}</span>
        </button>
      )}

      <dialog
        ref={dialogRef}
        {...{ closedby: "any" }}
        aria-labelledby={dialogTitleId}
        className={styles.dialog}
      >
        <div className={styles.dialogInner}>
          <header className={styles.dialogHeader}>
            <div className={styles.dialogHeading}>
              <WeChatIcon />
              <h2 id={dialogTitleId}>{isEn ? "Share on WeChat" : "微信分享"}</h2>
            </div>
            <form method="dialog">
              <button type="submit" className={styles.closeBtn} aria-label={isEn ? "Close dialog" : "关闭弹窗"}>
                ×
              </button>
            </form>
          </header>

          {isWeChat ? (
            <div className={styles.wechatHintBanner}>
              <strong>{isEn ? "Opened in WeChat" : "当前已在微信内打开"}</strong>
              <p>
                {isEn
                  ? "Tap “···” at the top-right corner of WeChat to forward this card to friends or share to Moments."
                  : "请点击微信右上角「···」，选择「转发给朋友」或「分享到朋友圈」，系统将自动带入标题、摘要与封面图。"}
              </p>
            </div>
          ) : (
            <div className={styles.qrBlock}>
              {qr && (
                <div className={styles.qrFrame} role="img" aria-label={isEn ? "WeChat scan QR code" : "微信扫一扫二维码"}>
                  <svg viewBox={qr.viewBox} className={styles.qrSvg} shapeRendering="crispEdges">
                    <rect width="100%" height="100%" fill="#ffffff" />
                    <path d={qr.d} fill="#101720" />
                  </svg>
                </div>
              )}
              <div className={styles.qrMeta}>
                <strong>{isEn ? "Scan with WeChat" : "微信扫一扫分享"}</strong>
                <p>
                  {isEn
                    ? "Scan the QR code in WeChat to open this page and forward directly to chats or Moments."
                    : "打开微信扫一扫进入本页，再点击右上角「···」即可转发给微信好友或分享到朋友圈。"}
                </p>
              </div>
            </div>
          )}

          <div className={styles.cardPreview} aria-label={isEn ? "Share card preview" : "微信卡片预览"}>
            <div className={styles.cardPreviewBody}>
              <div className={styles.cardPreviewTitle}>{title}</div>
              <div className={styles.cardPreviewDesc}>{description}</div>
              <div className={styles.cardPreviewFoot}>{siteName} · © {copyrightOwner}</div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={defaultWeChatImage} width={64} height={64} alt="" className={styles.cardPreviewThumb} />
          </div>

          <div className={styles.dialogActions}>
            <span className={styles.copyWrap}>
              <button
                type="button"
                className={`${styles.dialogActionBtn} ${styles.dialogActionPrimary}`}
                {...{ command: "--copy", commandfor: textFieldId }}
                data-copy-ok={isEn ? "Snippet copied" : "文案已复制"}
                data-copy-fail={isEn ? "Copy failed" : "复制失败"}
              >
                <CopySwapIcon />
                <span>{isEn ? "Copy WeChat message" : "复制微信推荐文案"}</span>
              </button>
              <span className={styles.copyTip} role="status" />
            </span>

            <span className={styles.copyWrap}>
              <button
                type="button"
                className={styles.dialogActionBtn}
                {...{ command: "--copy", commandfor: urlFieldId }}
                data-copy-ok={isEn ? "Link copied" : "链接已复制"}
                data-copy-fail={isEn ? "Copy failed" : "复制失败"}
              >
                <CopySwapIcon />
                <span>{isEn ? "Copy link" : "仅复制链接"}</span>
              </button>
              <span className={styles.copyTip} role="status" />
            </span>
          </div>
        </div>
      </dialog>
    </div>
  );
}
