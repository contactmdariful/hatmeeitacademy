import { Head } from '@inertiajs/react';

export default function Home({ appName }: { appName: string }) {
  return (
    <>
      <Head title={appName} />
      <main className="min-h-screen bg-zinc-950 text-zinc-100 grid place-items-center p-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold">{appName}</h1>
          <p className="mt-2 text-zinc-400">Laravel + React + MySQL — migration in progress.</p>
        </div>
      </main>
    </>
  );
}
