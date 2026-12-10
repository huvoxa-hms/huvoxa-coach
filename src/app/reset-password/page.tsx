import ForgotForm from "@/components/ForgotForm";
export const metadata = { title: "Choose a new password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  return <ForgotForm mode="reset" token={token} linkError={!!error} />;
}
