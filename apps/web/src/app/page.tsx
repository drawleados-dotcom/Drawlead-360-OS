import Link from 'next/link';

export default function IndexPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-4 py-16 text-center">
      <h1 className="text-balance text-3xl text-black sm:text-[42px] sm:leading-tight">
        Build Your Business Overview
      </h1>
      <Link
        href="/Landingpage#signup"
        className="mt-16 inline-flex h-[46px] w-[200px] items-center justify-center rounded-md border border-black text-base text-neutral-600 hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black sm:mt-24"
      >
        Start to Build
      </Link>
    </main>
  );
}
