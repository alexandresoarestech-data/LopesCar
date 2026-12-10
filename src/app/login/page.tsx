import Link from "next/link";
import { Car } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2 font-semibold">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary"><Car className="size-4" /></span>
          Garage Control
        </Link>
        <LoginForm />
      </div>
    </main>
  );
}
