/** Log-in page. Reads ?expired=1 (set when a session ends) and hands it to the form. */
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const { expired } = await searchParams;
  return <LoginForm expired={expired === "1"} />;
}
