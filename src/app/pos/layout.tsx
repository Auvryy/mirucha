import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Zeezty POS",
  description: "Zeezty point of sale.",
};

export default function PosLayout({ children }: LayoutProps<"/pos">) {
  return children;
}
