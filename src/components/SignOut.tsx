"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SignOut() {
  const router = useRouter();
  return (
    <button className="btn ghost" onClick={async () => { await authClient.signOut(); router.push("/login"); }}>
      Sign out
    </button>
  );
}
