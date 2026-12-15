import { fontVariables } from "@/app/fonts";
import "./world.css";

export default function WorldLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
