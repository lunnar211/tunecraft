import { AuthForm } from "@/components/AuthForm";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Sign in — ${BRAND.name}`,
  description: `Optional sign-in for ${BRAND.name}. Everything works without an account.`,
};

export default function SignInPage() {
  return <AuthForm mode="sign-in" />;
}
