import { Html, Head, Main, NextScript } from "next/document";
import { copyrightOwner, siteName } from "../lib/site";

const themeInitScript = `
(function(){
  try {
    var stored = localStorage.getItem("portfolio-theme");
    var hasStored = stored === "dark" || stored === "light";
    var dark = hasStored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.content = hasStored ? stored : "light dark";
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = dark ? "#0b0f13" : "#f3f5f6";
  } catch (e) {}
})();
`;

export default function Document({ __NEXT_DATA__ }) {
  const page = __NEXT_DATA__?.page || "/";
  const isZh = page.startsWith("/articles") || page.startsWith("/reports");

  return (
    <Html lang={isZh ? "zh-CN" : "en"}>
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#f3f5f6" />
        <meta name="application-name" content={siteName} />
        <meta name="author" content={copyrightOwner} />
        <meta name="copyright" content={`© ${copyrightOwner}`} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon.png" sizes="64x64" type="image/png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
