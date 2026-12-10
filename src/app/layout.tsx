import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Huvoxa Coach", template: "%s · Huvoxa Coach" },
  description: "Your voice, your coaching.",
  icons: { apple: "/icons/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var m=localStorage.getItem("hc-theme")||"auto";var d=m==="dark"||(m==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
