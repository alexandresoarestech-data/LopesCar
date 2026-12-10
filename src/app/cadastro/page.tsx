import Link from "next/link";
import { Car } from "lucide-react";
import { SignupForm } from "@/components/auth/signup-form";

export default function CadastroPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2 font-semibold">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary"><Car className="size-4" /></span>
          Garage Control
        </Link>
        <SignupForm />
      </div>
    </main>
  );
}
