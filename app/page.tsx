import dynamic from "next/dynamic";
import styles from "./page.module.css";

const GameCanvas = dynamic(() => import("../components/GameCanvas"), {
  ssr: false,
  loading: () => <div className={styles.loading}>Warming up the arena…</div>
});

export default function Home() {
  return (
    <main className={styles.main}>
      <section className={styles.content}>
        <div className={styles.copy}>
          <h1>Pogo Stickman Trials</h1>
          <p>
            Hop, flip, and survive this single-level Happy Wheels inspired stunt course.
            Use your pogo stick skills to clear hazards, grab the finish token, and stick
            the landing.
          </p>
          <ul>
            <li>Arrow keys tilt left/right</li>
            <li>Space to charge and fire pogo thrust</li>
            <li>Shift to tuck for faster flips</li>
            <li>Reach the glowing goal token to win</li>
          </ul>
        </div>
        <GameCanvas />
      </section>
    </main>
  );
}
