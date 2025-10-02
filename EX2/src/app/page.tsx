import { Terminal } from '@/components/rocket-terminal/Terminal';

export default function Home() {
  return (
    <main className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Rocket Launch Terminal</h1>
      <Terminal />
    </main>
  );
}
