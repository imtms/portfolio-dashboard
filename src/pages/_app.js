import "@fontsource-variable/inter";
import "@fontsource-variable/newsreader";
import "../styles/globals.css";
import Head from "next/head";
import { Analytics } from "@vercel/analytics/next";
import SiteFooter from "../components/Layout/SiteFooter";

export default function MyApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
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
