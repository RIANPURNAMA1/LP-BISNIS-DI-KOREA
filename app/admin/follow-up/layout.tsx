import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Follow Up Peserta",
};

export default function FollowUpLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
