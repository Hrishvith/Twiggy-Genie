"use client";
/**
 * The decorative 3D background: a low-poly diner at a table, taking bites of a pizza slice,
 * with toppings floating around. Built only from three.js primitive shapes (no model files),
 * so every part is readable here. It is decoration: no data, no clicks, hidden from screen readers
 * by its wrapper (scene-background.tsx).
 *
 * Coordinates: the table top is y = 0, the diner sits behind it at z = -0.9, the camera looks
 * from the front (+z). The bite timing comes from lib/ui/bite-cycle.ts.
 */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type Ref, useEffect, useRef } from "react";
import { type Group, Matrix4, type Mesh, Vector3 } from "three";
import { biteCycle } from "@/lib/ui/bite-cycle";

const COLORS = {
  skin: "#b9784f",
  hair: "#2a1a10",
  shirt: "#e4572e",
  mouth: "#5a1a12",
  cheek: "#e98a7a",
  cheese: "#f6c453",
  crust: "#d9913f",
  pepperoni: "#b3261e",
  basil: "#2e8b3a",
  tomato: "#e8452c",
  olive: "#2a1a10",
  chili: "#c62828",
  table: "#8a5a3b",
  plate: "#fffaf3",
  lassi: "#f2a93b",
};

/** Where the slice's tip goes during a bite (just in front of the mouth). */
const MOUTH = new Vector3(0, 1.55, -0.42);
const SHOULDER_R = new Vector3(0.45, 0.98, -0.85);
const SHOULDER_L = new Vector3(-0.45, 0.98, -0.85);
/** Right hand positions: resting over the table, and holding the slice up to the mouth. */
const HAND_REST = new Vector3(0.8, 0.25, 0.1);
const HAND_BITE = new Vector3(0.45, 1.3, 0.03);
/** Where the slice points while resting: inwards and forward, roughly flat. */
const REST_AIM = new Vector3(0.2, 0.3, 0.5);
const HAND_L = new Vector3(-0.75, 0.12, -0.15);
/** Upper arm and forearm length. */
const BONE = 0.68;
/** Half the angle of one pizza slice: the pizza is cut into five. */
const HALF_SLICE = Math.PI / 5 / 2;

const UP = new Vector3(0, 1, 0);
/** Which way the cheese side of the slice should face: up and a little towards the camera. */
const CHEESE_UP = new Vector3(0, 1, 0.6).normalize();
// Scratch objects, reused every frame so the animation allocates nothing.
const tmp = { a: new Vector3(), b: new Vector3(), c: new Vector3(), m: new Matrix4() };

/** Stretch a unit-tall cylinder so it runs from one point to another (an arm bone). */
function placeBone(mesh: Mesh, from: Vector3, to: Vector3) {
  const dir = tmp.a.subVectors(to, from);
  const length = dir.length();
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.scale.set(1, length, 1);
}

/**
 * Two-bone arm: find the elbow for a shoulder and hand, bending towards `bend`.
 * Both bones have length BONE, so the elbow sits above the midpoint by Pythagoras.
 */
function elbowFor(shoulder: Vector3, hand: Vector3, bend: Vector3, out: Vector3) {
  const dir = tmp.b.subVectors(hand, shoulder);
  const half = Math.min(dir.length(), BONE * 2 * 0.999) / 2;
  dir.normalize();
  const side = tmp.c.copy(bend).addScaledVector(dir, -bend.dot(dir)).normalize();
  const rise = Math.sqrt(BONE * BONE - half * half);
  return out.addVectors(shoulder, hand).multiplyScalar(0.5).addScaledVector(side, rise);
}

type Placement = "side" | "center";

export default function PizzaScene({
  placement,
  animate,
}: {
  placement: Placement;
  animate: boolean;
}) {
  return (
    <Canvas
      frameloop={animate ? "always" : "demand"}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      camera={{ position: [0, 1.6, 6.5], fov: 38 }}
      onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}
      fallback={null}
    >
      <ambientLight intensity={0.55} />
      <hemisphereLight args={["#fff3e0", "#8a5a3b", 1]} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} />
      <Stage placement={placement} animate={animate} />
    </Canvas>
  );
}

/** Positions the whole picture for the screen shape, and turns it gently with the pointer. */
function Stage({ placement, animate }: { placement: Placement; animate: boolean }) {
  const stage = useRef<Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const { width, height } = useThree((state) => state.viewport);
  const wide = width > height * 1.15;

  useEffect(() => {
    // The canvas sits behind the page and takes no clicks, so read the pointer from the window.
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame(() => {
    const g = stage.current;
    if (!g || !animate) return;
    // Ease towards the pointer so the turn feels soft.
    g.rotation.y += (-0.3 + pointer.current.x * 0.2 - g.rotation.y) * 0.05;
    g.rotation.x += (pointer.current.y * 0.06 - g.rotation.x) * 0.05;
  });

  const side = placement === "side" && wide;
  return (
    <group
      ref={stage}
      position={side ? [width * 0.22, -0.15, 0] : [0, wide ? -0.2 : -1, 0]}
      rotation={[0, -0.3, 0]}
      scale={wide ? 1 : 0.72}
    >
      <Table />
      <Diner animate={animate} />
      <FloatingToppings animate={animate} />
    </group>
  );
}

function Table() {
  return (
    <group>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[1.6, 1.6, 0.12, 20]} />
        <meshStandardMaterial color={COLORS.table} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.95, 0]}>
        <cylinderGeometry args={[0.12, 0.2, 1.7, 8]} />
        <meshStandardMaterial color={COLORS.table} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[-0.15, 0.025, 0.45]}>
        <cylinderGeometry args={[0.9, 0.8, 0.05, 18]} />
        <meshStandardMaterial color={COLORS.plate} flatShading roughness={0.5} />
      </mesh>
      {/* The pizza with one slice gone (the gap faces the diner). */}
      <group position={[-0.15, 0.05, 0.45]}>
        <Pizza thetaStart={Math.PI + HALF_SLICE} thetaLength={Math.PI * 2 - HALF_SLICE * 2} />
        {[0, 0.9, 1.9, -0.9, -1.9].map((angle) => (
          <Pepperoni
            key={angle}
            position={[Math.sin(angle) * 0.42, 0.05, Math.cos(angle) * 0.42]}
          />
        ))}
        <Pepperoni position={[0.12, 0.05, 0.12]} />
      </group>
      {/* A mango lassi. */}
      <mesh position={[-1.1, 0.25, 0.3]}>
        <cylinderGeometry args={[0.17, 0.14, 0.5, 10]} />
        <meshStandardMaterial color={COLORS.lassi} flatShading roughness={0.3} />
      </mesh>
      <mesh position={[-1.04, 0.62, 0.3]} rotation={[0, 0, -0.25]}>
        <cylinderGeometry args={[0.025, 0.025, 0.45, 6]} />
        <meshStandardMaterial color={COLORS.shirt} />
      </mesh>
    </group>
  );
}

/** A pizza wedge (or the whole pizza minus a wedge): cheese on top of a slightly wider crust. */
function Pizza({ thetaStart, thetaLength }: { thetaStart: number; thetaLength: number }) {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.76, 0.76, 0.06, 16, 1, false, thetaStart, thetaLength]} />
        <meshStandardMaterial color={COLORS.crust} flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.68, 0.68, 0.05, 16, 1, false, thetaStart, thetaLength]} />
        <meshStandardMaterial color={COLORS.cheese} flatShading roughness={0.6} />
      </mesh>
    </group>
  );
}

function Pepperoni({ position }: { position: [number, number, number] }) {
  return (
    <mesh position={position}>
      <cylinderGeometry args={[0.09, 0.09, 0.02, 9]} />
      <meshStandardMaterial color={COLORS.pepperoni} flatShading />
    </mesh>
  );
}

/** The person: body, head with face, a resting left arm and a right arm that lifts the slice. */
function Diner({ animate }: { animate: boolean }) {
  const head = useRef<Group>(null);
  const mouth = useRef<Mesh>(null);
  const eyes = useRef<Group>(null);
  const upperR = useRef<Mesh>(null);
  const foreR = useRef<Mesh>(null);
  const handR = useRef<Mesh>(null);
  const upperL = useRef<Mesh>(null);
  const foreL = useRef<Mesh>(null);
  const slice = useRef<Group>(null);
  const hand = useRef(new Vector3());
  const elbow = useRef(new Vector3());
  const elbowL = useRef(new Vector3());
  const aim = useRef(new Vector3());

  useFrame(({ clock }) => {
    // With reduced motion the scene is drawn once, frozen mid-lift.
    const t = animate ? clock.elapsedTime : 0.9;
    const { lift, mouth: open } = biteCycle(t);
    if (!head.current || !mouth.current || !eyes.current || !slice.current) return;
    if (!upperR.current || !foreR.current || !handR.current) return;
    if (!upperL.current || !foreL.current) return;

    // Right hand travels from rest to the mouth along a small arc.
    const h = hand.current.lerpVectors(HAND_REST, HAND_BITE, lift);
    h.y += Math.sin(lift * Math.PI) * 0.12;
    const e = elbowFor(SHOULDER_R, h, tmp.a.set(1, -0.6, -0.2), elbow.current);
    placeBone(upperR.current, SHOULDER_R, e);
    placeBone(foreR.current, e, h);
    handR.current.position.copy(h);

    // The slice sits in the hand and points its tip at the mouth as it rises.
    slice.current.position.copy(h);
    const target = aim.current.copy(HAND_REST).add(REST_AIM).lerp(MOUTH, lift);
    // Matrix4.lookAt(target, from, up) turns +z towards the target, keeping the cheese facing up.
    slice.current.quaternion.setFromRotationMatrix(tmp.m.lookAt(target, h, CHEESE_UP));

    // The left arm rests on the table.
    const eL = elbowFor(SHOULDER_L, HAND_L, tmp.a.set(-1, -0.6, -0.2), elbowL.current);
    placeBone(upperL.current, SHOULDER_L, eL);
    placeBone(foreL.current, eL, HAND_L);

    // Face: lean in for the bite, chew, blink every few seconds.
    head.current.rotation.x = lift * 0.12;
    mouth.current.scale.y = 0.25 + open * 0.75;
    eyes.current.scale.y = animate && t % 3.7 < 0.12 ? 0.15 : 1;
  });

  return (
    <group>
      {/* Body */}
      <mesh position={[0, 0.45, -0.9]}>
        <capsuleGeometry args={[0.55, 0.6, 4, 10]} />
        <meshStandardMaterial color={COLORS.shirt} flatShading roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.2, -0.9]}>
        <cylinderGeometry args={[0.16, 0.18, 0.3, 8]} />
        <meshStandardMaterial color={COLORS.skin} flatShading />
      </mesh>
      {/* Head, tilted from the neck. Face parts sit on the front of the sphere. */}
      <group ref={head} position={[0, 1.3, -0.9]}>
        <group position={[0, 0.45, 0]}>
          <mesh>
            <icosahedronGeometry args={[0.5, 1]} />
            <meshStandardMaterial color={COLORS.skin} flatShading roughness={0.8} />
          </mesh>
          <mesh rotation={[-0.25, 0, 0]}>
            <sphereGeometry args={[0.53, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
            <meshStandardMaterial color={COLORS.hair} flatShading roughness={0.9} />
          </mesh>
          <group ref={eyes} position={[0, 0.07, 0.46]}>
            <mesh position={[-0.17, 0, 0]}>
              <sphereGeometry args={[0.055, 8, 6]} />
              <meshStandardMaterial color={COLORS.hair} />
            </mesh>
            <mesh position={[0.17, 0, 0]}>
              <sphereGeometry args={[0.055, 8, 6]} />
              <meshStandardMaterial color={COLORS.hair} />
            </mesh>
          </group>
          {[-0.28, 0.28].map((x) => (
            <mesh key={x} position={[x, -0.09, 0.4]} scale={[1, 0.6, 0.4]}>
              <sphereGeometry args={[0.08, 8, 6]} />
              <meshStandardMaterial color={COLORS.cheek} />
            </mesh>
          ))}
          <mesh ref={mouth} position={[0, -0.2, 0.46]} scale={[1, 0.25, 0.5]}>
            <sphereGeometry args={[0.1, 10, 8]} />
            <meshStandardMaterial color={COLORS.mouth} />
          </mesh>
        </group>
      </group>
      {/* Arms: unit cylinders that placeBone() stretches between joints each frame. */}
      <Bone ref={upperR} color={COLORS.shirt} />
      <Bone ref={foreR} color={COLORS.skin} />
      <Bone ref={upperL} color={COLORS.shirt} />
      <Bone ref={foreL} color={COLORS.skin} />{" "}
      <mesh ref={handR}>
        <icosahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color={COLORS.skin} flatShading />
      </mesh>
      <mesh position={HAND_L}>
        <icosahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color={COLORS.skin} flatShading />
      </mesh>
      {/* The slice in hand. Its crust is at the hand and its tip points along +z. */}
      <group ref={slice}>
        <group position={[0, 0, 0.7]} rotation={[0, Math.PI, 0]}>
          <Pizza thetaStart={-HALF_SLICE} thetaLength={HALF_SLICE * 2} />
          <Pepperoni position={[0, 0.05, 0.3]} />
          <Pepperoni position={[0.05, 0.05, 0.52]} />
        </group>
      </group>
    </group>
  );
}

/** One arm bone: a unit-tall cylinder that placeBone() moves and stretches. */
function Bone({ ref, color }: { ref: Ref<Mesh>; color: string }) {
  return (
    <mesh ref={ref}>
      <cylinderGeometry args={[0.12, 0.12, 1, 8]} />
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  );
}

/** A fixed ring of toppings drifting around the diner. Positions are worked out, not random. */
const TOPPINGS = Array.from({ length: 14 }, (_, i) => {
  const angle = i * 2.4;
  const radius = 2.2 + (i % 3) * 0.45;
  return {
    kind: i % 6,
    position: [
      Math.cos(angle) * radius,
      0.3 + ((i * 0.37) % 2.6),
      Math.sin(angle) * radius * 0.6 - 0.4,
    ] as [number, number, number],
    phase: i * 1.3,
    spin: 0.3 + (i % 4) * 0.15,
  };
});

function FloatingToppings({ animate }: { animate: boolean }) {
  const refs = useRef<(Group | null)[]>([]);

  useFrame(({ clock }, delta) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    TOPPINGS.forEach((topping, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.y = topping.position[1] + Math.sin(t * 0.8 + topping.phase) * 0.15;
      g.rotation.x += delta * topping.spin;
      g.rotation.y += delta * topping.spin * 0.7;
    });
  });

  return (
    <group>
      {TOPPINGS.map((topping, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          position={topping.position}
          rotation={[topping.phase, topping.phase * 0.5, 0]}
        >
          <Topping kind={topping.kind} />
        </group>
      ))}
    </group>
  );
}

function Topping({ kind }: { kind: number }) {
  switch (kind) {
    case 0:
      return (
        <mesh>
          <cylinderGeometry args={[0.14, 0.14, 0.035, 10]} />
          <meshStandardMaterial color={COLORS.pepperoni} flatShading />
        </mesh>
      );
    case 1:
      return (
        <mesh scale={[1, 0.25, 0.6]}>
          <icosahedronGeometry args={[0.15, 0]} />
          <meshStandardMaterial color={COLORS.basil} flatShading />
        </mesh>
      );
    case 2:
      return (
        <mesh>
          <icosahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial color={COLORS.tomato} flatShading />
        </mesh>
      );
    case 3:
      return (
        <mesh>
          <torusGeometry args={[0.08, 0.035, 6, 10]} />
          <meshStandardMaterial color={COLORS.olive} flatShading />
        </mesh>
      );
    case 4:
      return (
        <mesh>
          <coneGeometry args={[0.06, 0.35, 6]} />
          <meshStandardMaterial color={COLORS.chili} flatShading />
        </mesh>
      );
    default:
      return (
        <mesh>
          <boxGeometry args={[0.16, 0.12, 0.12]} />
          <meshStandardMaterial color={COLORS.cheese} flatShading />
        </mesh>
      );
  }
}
