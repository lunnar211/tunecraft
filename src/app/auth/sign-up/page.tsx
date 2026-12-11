import { AuthForm } from "@/components/AuthForm";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Create account — ${BRAND.name}`,
  description: `Create a free ${BRAND.name} account.`,
};

export default function SignUpPage() {
  return <AuthForm mode="sign-up" />;
}
