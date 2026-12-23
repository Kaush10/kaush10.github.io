import { fontVariables } from "@/app/fonts";
import "./studio.css";

export const metadata = { title: "World Studio · Kaush Rajesh", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={fontVariables}><body>{children}</body></html>;
}
