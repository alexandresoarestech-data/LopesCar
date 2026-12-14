import Link from "next/link";
import { SharkCarMark } from "@/components/brand/logo";
import { SignupForm } from "@/components/auth/signup-form";

export default function CadastroPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex flex-col items-center justify-center gap-2 font-semibold">
          <SharkCarMark className="animate-float size-20 drop-shadow-[0_12px_20px_rgba(0,0,0,.55)]" />
          Garage Control
        </Link>
        <SignupForm />
      </div>
    </main>
  );
}
