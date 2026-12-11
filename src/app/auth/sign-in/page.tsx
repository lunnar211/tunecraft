import { AuthForm } from "@/components/AuthForm";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Sign in — ${BRAND.name}`,
  description: `Sign in to ${BRAND.name} to save your song ideas.`,
};

export default function SignInPage() {
  return <AuthForm mode="sign-in" />;
}
