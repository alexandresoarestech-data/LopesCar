import Link from "next/link";
import { SharkCarMark } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex flex-col items-center justify-center gap-2 font-semibold">
          <SharkCarMark className="animate-float size-20 drop-shadow-[0_12px_20px_rgba(0,0,0,.55)]" />
          Garage Control
        </Link>
        <LoginForm />
      </div>
    </main>
  );
}
