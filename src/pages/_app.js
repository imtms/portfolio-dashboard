import "../styles/globals.css";
import Head from "next/head";
import { Inter, Newsreader } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import SiteFooter from "../components/Layout/SiteFooter";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export default function MyApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <style jsx global>{`
        :root {
          --font-inter: ${inter.style.fontFamily};
          --font-newsreader: ${newsreader.style.fontFamily};
        }
      `}</style>
      <div className="app-shell">
        <div className="app-shell-body">
          <Component {...pageProps} />
        </div>
        <SiteFooter />
      </div>
      <Analytics />
    </>
  );
}
