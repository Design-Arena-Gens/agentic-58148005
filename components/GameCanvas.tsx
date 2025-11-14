"use client";

import { useEffect, useRef, useState } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { Body as BodyType, Composite as CompositeType, Engine, Render, IEventCollision } from "matter-js";
import {
  Bodies,
  Body,
  Composite,
  Constraint,
  Engine as MatterEngine,
  Events,
  Render as MatterRender,
  Runner as MatterRunner,
  Vector,
  World
} from "matter-js";
import styles from "./GameCanvas.module.css";

type GameStatus = "loading" | "running" | "victory" | "crashed";

type HeroParts = {
  composite: CompositeType;
  head: BodyType;
  torso: BodyType;
  pelvis: BodyType;
  pogoStick: BodyType;
  pogoFoot: BodyType;
};

type ControlState = {
  left: boolean;
  right: boolean;
  space: boolean;
  shift: boolean;
};

const defaultControls: ControlState = {
  left: false,
  right: false,
  space: false,
  shift: false
};

const LEVEL_TAGS = {
  hazard: "hazard",
  finishToken: "finish-token",
  finishSensor: "finish-sensor"
} as const;

export default function GameCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const renderRef = useRef<Render | null>(null);
  const heroRef = useRef<HeroParts | null>(null);
  const controlsRef = useRef<ControlState>({ ...defaultControls });
  const startTimeRef = useRef<number | null>(null);

  const [status, setStatus] = useState<GameStatus>("loading");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [bestTime, setBestTime] = useState<number | null>(null);
  const [tip, setTip] = useState("Hold space to charge a pogo launch. R to reset.");

  useEffect(() => {
    if (!containerRef.current) return;

    const engine = MatterEngine.create({
      gravity: { x: 0, y: 1.2 }
    });
    engineRef.current = engine;

    const render = MatterRender.create({
      element: containerRef.current,
      engine,
      options: {
        width: 1280,
        height: 720,
        background: "transparent",
        wireframes: false,
        pixelRatio: window.devicePixelRatio || 1
      }
    });
    renderRef.current = render;
    MatterRender.run(render);

    const runner = MatterRunner.create();
    MatterRunner.run(runner, engine);

    const level = buildLevel();
    World.add(engine.world, level);

    const respawnHero = () => {
      if (heroRef.current) {
        Composite.remove(engine.world, heroRef.current.composite, true);
      }
      const created = createPogoStickman(250, 520);
      heroRef.current = created;
      World.add(engine.world, created.composite);
      controlsRef.current = { ...defaultControls };
      startTimeRef.current = performance.now();
      setStatus("running");
      setTip("Hit the glowing ring to finish. Avoid spikes!");
      return created;
    };

    respawnHero();
    setStatus("running");
    startTimeRef.current = performance.now();

    const detachControls = registerControls(controlsRef, heroRef, () => {
      respawnHero();
      setTip("Fresh start! Keep your balance.");
    });

    const detachResize = keepCanvasResponsive(containerRef, render);

    const detachLoop = startGameLoop(
      engine,
      render,
      heroRef,
      controlsRef,
      () => {
        setStatus("crashed");
        setTip("Press R to respawn.");
      },
      setElapsedSeconds,
      startTimeRef
    );

    const detachCollision = registerCollisionHandlers(
      engine,
      heroRef,
      () => respawnHero(),
      setStatus,
      setTip,
      setBestTime,
      startTimeRef,
      setElapsedSeconds
    );

    return () => {
      detachCollision();
      detachLoop();
      detachControls();
      detachResize();
      MatterRender.stop(render);
      MatterRunner.stop(runner);
      World.clear(engine.world, false);
      MatterEngine.clear(engine);
      render.canvas.remove();
    };
  }, []);

  const badge = status === "victory"
    ? <div className={styles.badge}>Victory!</div>
    : status === "crashed"
      ? <div className={`${styles.badge} ${styles.badgeFailure}`}>Stickman Down</div>
      : null;

  return (
    <div className={styles.wrapper}>
      <div ref={containerRef} className={styles.canvasHost} />
      <div className={styles.hud}>
        <div>
          Time: <span>{elapsedSeconds.toFixed(2)}s</span>
        </div>
        <div>
          Best: <span>{bestTime ? `${bestTime.toFixed(2)}s` : "--"}</span>
        </div>
        <div>{tip}</div>
      </div>
      {badge ? <div className={styles.overlay}>{badge}</div> : null}
      <div className={styles.toast}>Controls: arrows, space, shift, R to reset</div>
    </div>
  );
}

function createPogoStickman(x: number, y: number): HeroParts {
  const head = Bodies.circle(x, y - 110, 20, {
    label: "hero-head",
    density: 0.0008,
    friction: 0.05,
    restitution: 0.3,
    render: {
      fillStyle: "#ffe6c7",
      strokeStyle: "#1d1d21",
      lineWidth: 2
    }
  });

  const torso = Bodies.rectangle(x, y - 60, 32, 74, {
    label: "hero-torso",
    chamfer: { radius: 16 },
    density: 0.0022,
    friction: 0.2,
    render: {
      fillStyle: "#304ffe",
      strokeStyle: "#0d1335",
      lineWidth: 2
    }
  });

  const pelvis = Bodies.rectangle(x, y - 15, 34, 26, {
    label: "hero-pelvis",
    chamfer: { radius: 12 },
    density: 0.0024,
    friction: 0.5,
    render: {
      fillStyle: "#1c265f",
      strokeStyle: "#0d1335",
      lineWidth: 2
    }
  });

  const pogoStick = Bodies.rectangle(x, y + 90, 18, 170, {
    label: "hero-pogo-stick",
    chamfer: { radius: 8 },
    density: 0.002,
    friction: 0.8,
    render: {
      fillStyle: "#f5c518",
      strokeStyle: "#4f3815",
      lineWidth: 2
    }
  });

  const pogoFoot = Bodies.rectangle(x, y + 180, 88, 26, {
    label: "pogo-foot",
    chamfer: { radius: 18 },
    density: 0.002,
    friction: 1,
    restitution: 0.4,
    render: {
      fillStyle: "#292d3e",
      strokeStyle: "#05070d",
      lineWidth: 2
    }
  });

  Body.setMass(pogoFoot, pogoFoot.mass * 1.8);
  Body.setMass(pogoStick, pogoStick.mass * 1.2);

  const handlebars = Bodies.rectangle(x, y + 10, 120, 12, {
    label: "hero-bar",
    density: 0.0004,
    friction: 0.5,
    render: {
      fillStyle: "#ff3d71",
      strokeStyle: "#6d1a32",
      lineWidth: 2
    }
  });

  const neck = Constraint.create({
    bodyA: head,
    pointA: { x: 0, y: 20 },
    bodyB: torso,
    pointB: { x: 0, y: -38 },
    length: 4,
    stiffness: 0.46,
    damping: 0.1
  });

  const spine = Constraint.create({
    bodyA: torso,
    pointA: { x: 0, y: 42 },
    bodyB: pelvis,
    pointB: { x: 0, y: -10 },
    length: 4,
    stiffness: 0.78,
    damping: 0.16
  });

  const hip = Constraint.create({
    bodyA: pelvis,
    pointA: { x: 0, y: 16 },
    bodyB: pogoStick,
    pointB: { x: 0, y: -72 },
    length: 6,
    stiffness: 0.68,
    damping: 0.12
  });

  const pogoSpring = Constraint.create({
    bodyA: pogoStick,
    pointA: { x: 0, y: 74 },
    bodyB: pogoFoot,
    pointB: { x: 0, y: -10 },
    stiffness: 0.3,
    damping: 0.18,
    length: 20
  });

  const barLink = Constraint.create({
    bodyA: handlebars,
    pointA: { x: 0, y: 0 },
    bodyB: pogoStick,
    pointB: { x: 0, y: -50 },
    length: 14,
    stiffness: 0.5,
    damping: 0.18
  });

  const gripLeft = Constraint.create({
    bodyA: handlebars,
    pointA: { x: -58, y: 0 },
    bodyB: torso,
    pointB: { x: -16, y: -12 },
    length: 40,
    stiffness: 0.2,
    damping: 0.12
  });

  const gripRight = Constraint.create({
    bodyA: handlebars,
    pointA: { x: 58, y: 0 },
    bodyB: torso,
    pointB: { x: 16, y: -12 },
    length: 40,
    stiffness: 0.2,
    damping: 0.12
  });

  const heroComposite = Composite.create({ label: "pogo-stickman" });
  Composite.add(heroComposite, [
    head,
    torso,
    pelvis,
    pogoStick,
    pogoFoot,
    handlebars,
    neck,
    spine,
    hip,
    pogoSpring,
    barLink,
    gripLeft,
    gripRight
  ]);

  return { composite: heroComposite, head, torso, pelvis, pogoStick, pogoFoot };
}

function buildLevel() {
  const ground = Bodies.rectangle(900, 860, 2400, 180, {
    isStatic: true,
    render: { fillStyle: "#1f232f" }
  });

  const starterSlope = Bodies.rectangle(420, 720, 420, 42, {
    isStatic: true,
    angle: -0.22,
    render: { fillStyle: "#1a1e2a" }
  });

  const launchPad = Bodies.rectangle(1020, 640, 360, 30, {
    isStatic: true,
    angle: 0.26,
    render: { fillStyle: "#1a1e2a" }
  });

  const landing = Bodies.rectangle(1480, 760, 520, 50, {
    isStatic: true,
    angle: -0.1,
    render: { fillStyle: "#1a1e2a" }
  });

  const hazard1 = Bodies.polygon(820, 780, 3, 52, {
    isStatic: true,
    label: LEVEL_TAGS.hazard,
    render: {
      fillStyle: "#ff3d71",
      strokeStyle: "#8d1733",
      lineWidth: 2
    }
  });

  const hazard2 = Bodies.polygon(1260, 720, 3, 56, {
    isStatic: true,
    label: LEVEL_TAGS.hazard,
    render: {
      fillStyle: "#ff3d71",
      strokeStyle: "#8d1733",
      lineWidth: 2
    }
  });

  const hazardPit = Bodies.rectangle(980, 830, 320, 40, {
    isStatic: true,
    render: { fillStyle: "#10141e" }
  });

  const finishToken = Bodies.circle(1760, 520, 40, {
    isStatic: true,
    label: LEVEL_TAGS.finishToken,
    render: {
      fillStyle: "rgba(102, 252, 241, 0.45)",
      strokeStyle: "#1fd9d9",
      lineWidth: 4
    }
  });

  const finishSensor = Bodies.circle(1760, 520, 70, {
    isStatic: true,
    isSensor: true,
    label: LEVEL_TAGS.finishSensor,
    render: {
      fillStyle: "rgba(55, 178, 255, 0.18)",
      strokeStyle: "rgba(55, 178, 255, 0.6)",
      lineWidth: 2
    }
  });

  const ceiling = Bodies.rectangle(960, -120, 2400, 40, {
    isStatic: true,
    render: { fillStyle: "transparent" },
    collisionFilter: { mask: 0 }
  });

  return [
    ground,
    starterSlope,
    launchPad,
    landing,
    hazard1,
    hazard2,
    hazardPit,
    finishToken,
    finishSensor,
    ceiling
  ];
}

function registerControls(
  controlsRef: MutableRefObject<ControlState>,
  heroRef: MutableRefObject<HeroParts | null>,
  onReset: () => void
) {
  let charge = 0;
  let charging = false;
  let chargeStart = 0;

  const onKeyDown = (event: KeyboardEvent) => {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        controlsRef.current.left = true;
        break;
      case "ArrowRight":
      case "KeyD":
        controlsRef.current.right = true;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        controlsRef.current.shift = true;
        break;
      case "Space":
        if (!controlsRef.current.space) {
          charging = true;
          chargeStart = performance.now();
        }
        controlsRef.current.space = true;
        break;
      case "KeyR":
        onReset();
        break;
      default:
        break;
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        controlsRef.current.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        controlsRef.current.right = false;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        controlsRef.current.shift = false;
        break;
      case "Space": {
        controlsRef.current.space = false;
        if (charging) {
          const held = Math.min(performance.now() - chargeStart, 1400);
          charge = Math.min(1, held / 800);
          const pogoFoot = heroRef.current?.pogoFoot;
          if (pogoFoot) {
            firePogo(pogoFoot, charge);
          }
          charging = false;
          charge = 0;
        }
        break;
      }
      default:
        break;
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  };
}

function firePogo(foot: BodyType, charge: number) {
  if (charge <= 0.05) return;
  const clamped = Math.min(1.8, Math.max(0.45, charge * 1.8));
  Body.applyForce(foot, { ...foot.position }, { x: 0, y: -0.022 * clamped });
  Body.setAngularVelocity(foot, -0.45 * clamped);
}

function keepCanvasResponsive(container: MutableRefObject<HTMLDivElement | null>, render: Render) {
  const update = () => {
    if (!container.current) return;
    const { width, height } = container.current.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;

    render.canvas.width = width * pixelRatio;
    render.canvas.height = height * pixelRatio;
    render.canvas.style.width = `${width}px`;
    render.canvas.style.height = `${height}px`;
    render.options.pixelRatio = pixelRatio;
  };

  update();

  const observer = new ResizeObserver(update);
  if (container.current) {
    observer.observe(container.current);
  }

  return () => observer.disconnect();
}

function startGameLoop(
  engine: Engine,
  render: Render,
  heroRef: MutableRefObject<HeroParts | null>,
  controlsRef: MutableRefObject<ControlState>,
  onCrash: () => void,
  setElapsedSeconds: (seconds: number) => void,
  startTimeRef: MutableRefObject<number | null>
) {
  let tick = 0;
  let flaggedCrash = false;
  let lastHeroId: number | null = null;

  const beforeUpdate = () => {
    const hero = heroRef.current;
    if (!hero) return;

    if (hero.pelvis.id !== lastHeroId) {
      flaggedCrash = false;
      lastHeroId = hero.pelvis.id;
    }

    const controls = controlsRef.current;
    const pelvis = hero.pelvis;
    const mass = pelvis.mass;

    if (controls.left) {
      Body.applyForce(pelvis, pelvis.position, { x: -0.00095 * mass, y: 0 });
      Body.setAngularVelocity(hero.torso, hero.torso.angularVelocity - 0.0022);
    }

    if (controls.right) {
      Body.applyForce(pelvis, pelvis.position, { x: 0.00095 * mass, y: 0 });
      Body.setAngularVelocity(hero.torso, hero.torso.angularVelocity + 0.0022);
    }

    if (controls.shift) {
      Body.applyForce(hero.torso, hero.torso.position, { x: 0, y: -0.0008 * mass });
    }

    if (controls.space) {
      Body.applyForce(hero.pogoStick, hero.pogoStick.position, { x: 0, y: -0.00045 * mass });
    }

    if (startTimeRef.current !== null) {
      const elapsed = (performance.now() - startTimeRef.current) / 1000;
      if (tick % 6 === 0) {
        setElapsedSeconds(elapsed);
      }
    }

    const head = hero.head.position;
    if (!flaggedCrash && (head.y > 1200 || head.y < -200 || head.x < -240)) {
      flaggedCrash = true;
      onCrash();
    }

    tick += 1;
  };

  const afterUpdate = () => {
    const hero = heroRef.current;
    if (!hero) return;

    const focusX = hero.pelvis.position.x + 240;
    const focusY = hero.pelvis.position.y;
    const halfWidth = 480;
    const halfHeight = 270;

    const min = Vector.create(focusX - halfWidth, focusY - halfHeight);
    const max = Vector.create(focusX + halfWidth, focusY + halfHeight);

    MatterRender.lookAt(render, { min, max });
  };

  Events.on(engine, "beforeUpdate", beforeUpdate);
  Events.on(engine, "afterUpdate", afterUpdate);

  return () => {
    Events.off(engine, "beforeUpdate", beforeUpdate);
    Events.off(engine, "afterUpdate", afterUpdate);
  };
}

function registerCollisionHandlers(
  engine: Engine,
  heroRef: MutableRefObject<HeroParts | null>,
  respawnHero: () => HeroParts,
  setStatus: Dispatch<SetStateAction<GameStatus>>,
  setTip: Dispatch<SetStateAction<string>>,
  setBestTime: Dispatch<SetStateAction<number | null>>,
  startTimeRef: MutableRefObject<number | null>,
  setElapsedSeconds: Dispatch<SetStateAction<number>>
) {
  let finished = false;
  let pendingReset: ReturnType<typeof setTimeout> | null = null;

  const clearPending = () => {
    if (pendingReset) {
      clearTimeout(pendingReset);
      pendingReset = null;
    }
  };

  const scheduleRespawn = () => {
    clearPending();
    pendingReset = setTimeout(() => {
      finished = false;
      respawnHero();
    }, 800);
  };

  const handleCollisionStart = (event: IEventCollision<Engine>) => {
    const hero = heroRef.current;
    if (!hero) return;

    for (const pair of event.pairs) {
      const labels = new Set([pair.bodyA.label, pair.bodyB.label]);

      if (labels.has(LEVEL_TAGS.hazard) && (labels.has(hero.head.label) || labels.has(hero.torso.label))) {
        if (!finished) {
          setStatus("crashed");
          setTip("Brutal! Watch those spikes.");
          scheduleRespawn();
        }
        return;
      }

      if (labels.has(LEVEL_TAGS.finishToken) || labels.has(LEVEL_TAGS.finishSensor)) {
        if (!finished) {
          finished = true;
          clearPending();
          setStatus("victory");
          setTip("Nice! Press R to go again.");
          if (startTimeRef.current !== null) {
            const elapsed = (performance.now() - startTimeRef.current) / 1000;
            setElapsedSeconds(elapsed);
            setBestTime((prev) => (prev === null ? elapsed : Math.min(prev, elapsed)));
          }
          startTimeRef.current = null;
        }
        return;
      }
    }
  };

  const handleCollisionActive = (event: IEventCollision<Engine>) => {
    const hero = heroRef.current;
    if (!hero || finished) return;

    for (const pair of event.pairs) {
      const labels = new Set([pair.bodyA.label, pair.bodyB.label]);
      if (labels.has(LEVEL_TAGS.hazard) && labels.has(hero.pogoFoot.label)) {
        setStatus("crashed");
        setTip("Stick the landing next time.");
        scheduleRespawn();
        return;
      }
    }
  };

  Events.on(engine, "collisionStart", handleCollisionStart as unknown as (...args: unknown[]) => void);
  Events.on(engine, "collisionActive", handleCollisionActive as unknown as (...args: unknown[]) => void);

  return () => {
    clearPending();
    Events.off(engine, "collisionStart", handleCollisionStart as unknown as (...args: unknown[]) => void);
    Events.off(engine, "collisionActive", handleCollisionActive as unknown as (...args: unknown[]) => void);
  };
}
