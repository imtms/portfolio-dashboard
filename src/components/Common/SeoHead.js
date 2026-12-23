import Head from "next/head";
import { useWeChatShare } from "../../hooks/useWeChatShare";
import { absoluteUrl, copyrightOwner, defaultOgImage, defaultWeChatImage, siteName } from "../../lib/site";

export default function SeoHead({
  title,
  description,
  path,
  type = "website",
  locale = "zh_CN",
  publishedTime,
  modifiedTime,
  ogImage = defaultOgImage,
  wechatImage = defaultWeChatImage,
  structuredData,
}) {
  const url = absoluteUrl(path);
  const ogImgUrl = absoluteUrl(ogImage);
  const wechatImgUrl = absoluteUrl(wechatImage);

  const thumbnailRef = useWeChatShare({ title, description, url, imgUrl: wechatImgUrl });

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="author" content={copyrightOwner} />
        <link rel="canonical" href={url} />

        {/* WeChat / QQ / Schema.org card metadata */}
        <meta itemProp="name" content={title} />
        <meta itemProp="description" content={description} />
        <meta itemProp="image" content={wechatImgUrl} />

        {/* Open Graph */}
        <meta property="og:type" content={type} />
        <meta property="og:site_name" content={siteName} />
        <meta property="og:locale" content={locale} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={ogImgUrl} />
        <meta property="og:image:secure_url" content={ogImgUrl} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={title} />

        {/* Twitter / X */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={ogImgUrl} />

        {type === "article" && <meta property="article:author" content={copyrightOwner} />}
        {publishedTime && <meta property="article:published_time" content={publishedTime} />}
        {modifiedTime && <meta property="article:modified_time" content={modifiedTime} />}
        {structuredData && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
          />
        )}
      </Head>
      {/* Offscreen >=300x300 cover image (not display:none) for WeChat WebView fallback thumbnail scraping */}
      <div className="wechat-share-thumb" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={thumbnailRef} src={wechatImgUrl} width={600} height={600} alt="" loading="lazy" decoding="async" />
      </div>
    </>
  );
}
