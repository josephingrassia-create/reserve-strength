"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="splash">
      <div>
        <h1>Something went wrong</h1>
        <p>Reserve Strength hit a snag. Your saved workouts are still there.</p>
        <button className="btn primary" type="button" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </main>
  );
}
