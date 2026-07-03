import { describe, it } from "vitest";
import {
  Command,
  MiddlewareCommand,
  Subject,
  type Template,
  type CommandObject,
  type CommandReturn,
  type CommandName,
  type SubjectResolverName,
  type CommandSubjectUnion,
  type MiddlewareTemplate,
  type Runnable,
} from "codascon";

function strictEqual<T>(actual: T, expected: T, msg?: string) {
  if (actual !== expected) throw new Error(msg ?? `Expected ${expected}, got ${actual}`);
}
function deepEqual<T>(actual: T, expected: T, msg?: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(
      msg ?? `Deep equal failed:\n  ${JSON.stringify(actual)}\n  ${JSON.stringify(expected)}`,
    );
}

// ═══════════════════════════════════════════════════════════════════
// TEST FIXTURES — Core domain (needed for §11, §14)
// ═══════════════════════════════════════════════════════════════════

interface Person {
  name: string;
}

class Dog extends Subject implements Person {
  readonly resolverName = "resolveDog" as const;
  constructor(
    public readonly name: string,
    public readonly breed: string,
  ) {
    super();
  }
}

class Cat extends Subject implements Person {
  readonly resolverName = "resolveCat" as const;
  constructor(
    public readonly name: string,
    public readonly indoor: boolean,
  ) {
    super();
  }
}

class Bird extends Subject implements Person {
  readonly resolverName = "resolveBird" as const;
  constructor(
    public readonly name: string,
    public readonly canFly: boolean,
  ) {
    super();
  }
}

interface Clinic {
  name: string;
  hasEmergency: boolean;
}
interface FeedResult {
  fed: boolean;
  food: string;
  amount: number;
}
interface GroomResult {
  groomed: boolean;
  service: string;
  cost: number;
}

class FeedCommand extends Command<Person, { time: string }, FeedResult, [Dog, Cat, Bird]> {
  readonly commandName = "feed" as const;

  resolveDog(dog: Dog, obj: Readonly<{ time: string }>): Template<FeedCommand, Dog> {
    return {
      execute: (subject: Dog, object: { time: string }): FeedResult => ({
        fed: true,
        food: subject.breed === "Labrador" ? "large kibble" : "small kibble",
        amount: subject.breed === "Labrador" ? 3 : 1.5,
      }),
    };
  }

  resolveCat(cat: Cat, obj: Readonly<{ time: string }>): Template<FeedCommand, Cat> {
    return {
      execute: (subject: Cat, object: { time: string }): FeedResult => ({
        fed: true,
        food: subject.indoor ? "indoor formula" : "outdoor mix",
        amount: 1,
      }),
    };
  }

  resolveBird(bird: Bird, obj: Readonly<{ time: string }>): Template<FeedCommand, Bird> {
    return {
      execute: (subject: Bird, object: { time: string }): FeedResult => ({
        fed: bird.canFly,
        food: bird.canFly ? "seed mix" : "pellets",
        amount: 0.2,
      }),
    };
  }
}

class GroomCommand extends Command<Person, Clinic, GroomResult, [Dog, Cat]> {
  readonly commandName = "groom" as const;

  resolveDog(dog: Dog, clinic: Readonly<Clinic>): Template<GroomCommand, Dog> {
    return {
      execute: (subject: Dog, object: Clinic): GroomResult => ({
        groomed: true,
        service: subject.breed === "Poodle" ? "full clip" : "bath & brush",
        cost: subject.breed === "Poodle" ? 80 : 40,
      }),
    };
  }

  resolveCat(cat: Cat, clinic: Readonly<Clinic>): Template<GroomCommand, Cat> {
    return {
      execute: (subject: Cat, object: Clinic): GroomResult => ({
        groomed: cat.indoor,
        service: cat.indoor ? "nail trim" : "skipped — outdoor cat",
        cost: cat.indoor ? 25 : 0,
      }),
    };
  }
}

class AsyncFeedCommand extends Command<Person, { time: string }, Promise<FeedResult>, [Dog, Cat]> {
  readonly commandName = "asyncFeed" as const;

  resolveDog(dog: Dog, obj: Readonly<{ time: string }>) {
    return {
      execute: async (subject: Dog, object: { time: string }): Promise<FeedResult> => {
        await new Promise((r) => setTimeout(r, 10));
        return { fed: true, food: "async kibble", amount: 2 };
      },
    };
  }

  resolveCat(cat: Cat, obj: Readonly<{ time: string }>) {
    return {
      execute: async (subject: Cat, object: { time: string }): Promise<FeedResult> => {
        await new Promise((r) => setTimeout(r, 10));
        return { fed: true, food: "async wet food", amount: 1 };
      },
    };
  }
}

interface LogEntry {
  action: string;
  subject: string;
}

class LogCommand extends Command<Person, { action: string }, LogEntry, [Dog, Cat, Bird]> {
  readonly commandName = "log" as const;
  resolveDog(d: Dog) {
    return {
      execute: (s: Dog, o: { action: string }): LogEntry => ({ action: o.action, subject: s.name }),
    };
  }
  resolveCat(c: Cat) {
    return {
      execute: (s: Cat, o: { action: string }): LogEntry => ({ action: o.action, subject: s.name }),
    };
  }
  resolveBird(b: Bird) {
    return {
      execute: (s: Bird, o: { action: string }): LogEntry => ({
        action: o.action,
        subject: s.name,
      }),
    };
  }
}

class DogOnlyCommand extends Command<Person, string, number, [Dog]> {
  readonly commandName = "dogOnly" as const;
  resolveDog(dog: Dog, obj: Readonly<string>) {
    return {
      execute: (s: Dog, o: string): number => s.name.length + o.length,
    };
  }
}

// ═══════════════════════════════════════════════════════════════════
// TEST FIXTURES — Middleware domain (needed for §MC)
// ═══════════════════════════════════════════════════════════════════

class Rock extends Subject {
  readonly resolverName = "resolveRock" as const;
  constructor(public readonly weight: number) {
    super();
  }
}

class Gem extends Subject {
  readonly resolverName = "resolveGem" as const;
  constructor(public readonly value: number) {
    super();
  }
}

type Ctx = { factor: number };
type Res = number;

class MeasureCommand extends Command<object, Ctx, Res, [Rock, Gem]> {
  readonly commandName = "measure" as const;

  resolveRock(_r: Rock, _ctx: Readonly<Ctx>): Template<MeasureCommand, Rock> {
    return { execute: (s, o) => s.weight * o.factor };
  }

  resolveGem(_g: Gem, _ctx: Readonly<Ctx>): Template<MeasureCommand, Gem> {
    return { execute: (s, o) => s.value * o.factor };
  }
}

class TraceMiddleware extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem]> {
  readonly commandName = "trace" as const;

  constructor(
    private readonly label: string,
    private readonly log: string[],
  ) {
    super();
  }

  resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<TraceMiddleware, Rock> {
    const { label, log } = this;
    return {
      execute<T extends Rock>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>): Res {
        log.push(`before:${label}`);
        const result = inner.run(s, o);
        log.push(`after:${label}`);
        return result;
      },
    };
  }

  resolveGem(_: Gem, __: Readonly<Ctx>): MiddlewareTemplate<TraceMiddleware, Gem> {
    const { label, log } = this;
    return {
      execute<T extends Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>): Res {
        log.push(`before:${label}`);
        const result = inner.run(s, o);
        log.push(`after:${label}`);
        return result;
      },
    };
  }
}

// ═══════════════════════════════════════════════════════════════════
// §11 · TYPE-LEVEL ASSERTIONS
// §14 · COMPILE-TIME CONSTRAINT TESTS
// §MC · MIDDLEWARE COMPILE-TIME CONSTRAINTS
// (moved from core.test.ts, middleware.test.ts, resolver.test.ts)
// ═══════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════
// §11 · TYPE-LEVEL ASSERTIONS
// ═══════════════════════════════════════════════════════════════════

// Helper: assert type equality at compile time
type Expect<T extends true> = T;
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// SubjectResolverName extracts literal
type _T1 = Expect<Equal<SubjectResolverName<Dog>, "resolveDog">>;
type _T2 = Expect<Equal<SubjectResolverName<Cat>, "resolveCat">>;
type _T3 = Expect<Equal<SubjectResolverName<Bird>, "resolveBird">>;

// SubjectResolverName returns `never` for non-literal resolverNames. Enforcement is via
// RequireLiteralResolverNames<BSL> in Command.run's this constraint, which fires at
// the call site with concrete BSL rather than inside the method body.
class BadSubject extends Subject {
  readonly resolverName: string = "oops";
}
type _T4 = Expect<Equal<SubjectResolverName<BadSubject>, never>>;

// CommandName extracts literal
type _T5 = Expect<Equal<CommandName<FeedCommand>, "feed">>;
type _T6 = Expect<Equal<CommandName<GroomCommand>, "groom">>;

// CommandObject extracts object type
type _T7 = Expect<Equal<CommandObject<FeedCommand>, { time: string }>>;
type _T8 = Expect<Equal<CommandObject<GroomCommand>, Clinic>>;

// CommandReturn extracts return type
type _T9 = Expect<Equal<CommandReturn<FeedCommand>, FeedResult>>;
type _T10 = Expect<Equal<CommandReturn<GroomCommand>, GroomResult>>;

// CommandReturn works with async
type _T11 = Expect<Equal<CommandReturn<AsyncFeedCommand>, Promise<FeedResult>>>;

// Template resolves to its execute contract
type SimpleTemplate = Template<FeedCommand>;
type _T12 = Expect<
  Equal<
    SimpleTemplate,
    {
      execute: <T extends Dog | Cat | Bird>(
        subject: T,
        object: { time: string },
        inner: never,
      ) => FeedResult;
    }
  >
>;

// CommandSubjectUnion extracts the subject union
type _T13 = Expect<Equal<CommandSubjectUnion<FeedCommand>, Dog | Cat | Bird>>;
type _T14 = Expect<Equal<CommandSubjectUnion<GroomCommand>, Dog | Cat>>;

// CommandSubjectUnion resolves to the concrete union — not `any` — for concrete Command
// subclasses. This guards against the regression where B=any in the conditional type
// collapsed the CSU constraint to Subject[], causing TypeScript to short-circuit to any.
// Equal<any, T> = true (any-blind), so we use IsAny to assert the result is not `any`.
type IsAny<T> = 0 extends 1 & T ? true : false;
type _T13_notAny = Expect<Equal<IsAny<CommandSubjectUnion<FeedCommand>>, false>>;
type _T14_notAny = Expect<Equal<IsAny<CommandSubjectUnion<GroomCommand>>, false>>;

// CommandName returns an error string (not never) for non-literal commandName —
// so a non-literal name surfaces a descriptive error rather than silently widening.
abstract class _WidenedCmd extends Command<object, { time: string }, FeedResult, []> {
  commandName: string = "widened";
}
type _T15 = Expect<
  Equal<
    CommandName<_WidenedCmd>,
    "commandName must be a literal. Fix: readonly commandName = 'myCommand' as const"
  >
>;
// Plain objects (no _commandBrand) are rejected entirely — returns never
type _T15b = Expect<Equal<CommandName<{ commandName: string }>, never>>;

// Utility types return never for non-Command inputs.
type _T16 = Expect<Equal<CommandObject<string>, never>>;
type _T17 = Expect<Equal<CommandReturn<string>, never>>;
type _T18 = Expect<Equal<CommandSubjectUnion<string>, never>>;

// CommandSubjectStrategies is an internal type (not exported) used as the `this`
// constraint on Command.run(). It cannot be directly imported or asserted against
// here — doing so would require exporting it, which would strip it from the .d.ts
// via @internal + stripInternal and create a dangling reference in run()'s signature.
//
// The constraint is proven indirectly:
// - _CSS3 below: a correctly implemented Command satisfies the constraint
//   (cmd.run() compiles; if any resolver method were missing, the call site would fail)
// - §14: incorrect implementations are rejected (missing resolver method, wrong types, etc.)
//
// Shape note (documented in typescript-gotchas.md): CommandSubjectStrategies<FeedCommand>
// (concrete class) evaluates to {} due to circular inference in run()'s this constraint.
// The base class form Command<B, O, R, CSU> evaluates correctly to the expected
// intersection of per-subject resolver methods, but requires the type to be importable.

// A correctly implemented Command satisfies its own CommandSubjectStrategies —
// proved by the function body compiling: if FeedCommand violated the this constraint,
// tsc would reject cmd.run() at the call site.
const _css3Proof = (cmd: FeedCommand, dog: Dog) => cmd.run(dog, { time: "x" });
type _CSS3 = Expect<
  typeof _css3Proof extends (cmd: FeedCommand, dog: Dog) => FeedResult ? true : false
>;

describe("§11 type-level assertions", () => {
  it("type assertions verified by tsc --build (compile-time proof)", () => {
    // All type assertions above (_T1–_T18, _T13_notAny, _T14_notAny, _CSS3) are verified at
    // compile time by tsc --build, which includes core.test.ts via tsconfig.json
    // include: ["src"]. If any assertion fails, tsc fails — no runtime check needed.
    void 0;
  });
});

// ═══════════════════════════════════════════════════════════════════
// §14 · COMPILE-TIME CONSTRAINT TESTS
//
//   Every @ts-expect-error must trigger.  If the directive is unused,
//   tsc --noEmit fails — proving the framework ALLOWS something it
//   should reject.  Compilation success = all constraints hold.
// ═══════════════════════════════════════════════════════════════════

// ── 14a. Missing resolver method on Command ─────────────────────────

{
  class IncompleteFeedCommand extends Command<
    Person,
    { time: string },
    FeedResult,
    [Dog, Cat, Bird]
  > {
    readonly commandName = "incompleteFeed" as const;
    resolveDog() {
      return {
        execute: (s: Dog, o: { time: string }): FeedResult => ({ fed: true, food: "x", amount: 1 }),
      };
    }
    resolveCat() {
      return {
        execute: (s: Cat, o: { time: string }): FeedResult => ({ fed: true, food: "x", amount: 1 }),
      };
    }
    // resolveBird intentionally missing — error surfaces at call site
  }
  const cmd = new IncompleteFeedCommand();
  const _14a = () => {
    // @ts-expect-error — `this` constraint unsatisfied: resolveBird missing
    cmd.run(new Dog("x", "y"), { time: "am" });
  };
}

// ── 14b. Running command on unsupported subject ──────────────────

{
  const dogOnly = new DogOnlyCommand();
  const _14b = () => {
    // @ts-expect-error — DogOnlyCommand only visits [Dog], Cat is not in the union
    dogOnly.run(new Cat("Mimi", true), "hello");

    // @ts-expect-error — Bird also not in the union
    dogOnly.run(new Bird("Tweety", true), "hello");
  };
}

// ── 14e. Non-literal resolverName — compile error at run() call site ─
//
//   When resolverName is `string` (not a literal), WithLiteralResolverNames<CSU>
//   resolves to an impossible structural requirement on run()'s `this`
//   parameter: { "Error: One or more Subjects...": never }.
//   Since no Command class has this property, run() becomes uncallable
//   at the call site — a compile-time error instead of a silent runtime failure.

{
  class DynamicResolverName extends Subject implements Person {
    readonly resolverName: string = "dynamic";
    constructor(public readonly name: string) {
      super();
    }
  }
  class DynamicCommand extends Command<Person, string, string, [DynamicResolverName]> {
    readonly commandName = "dynamic" as const;
  }
  const _cmd = new DynamicCommand();
  const _14e = () => {
    // @ts-expect-error — DynamicResolverName.resolverName is 'string' not a literal;
    // ValidResolverNames<[DynamicResolverName]> produces { [WidenedResolverNameError]: never } — run() uncallable
    _cmd.run(new DynamicResolverName("x"), "test");
  };
}

// ── 14f. Wrong return type from resolver method ─────────────────────

{
  class WrongReturnCommand extends Command<Person, { time: string }, FeedResult, [Dog]> {
    readonly commandName = "wrongReturn" as const;
    resolveDog() {
      return { execute: (s: Dog, o: { time: string }): string => "not a FeedResult" };
    }
  }
  const cmd = new WrongReturnCommand();
  const _14f = () => {
    // @ts-expect-error — resolveDog returns execute:()=>string, but run expects FeedResult
    cmd.run(new Dog("x", "y"), { time: "am" });
  };
}

// ── 14g. Wrong object type in template execute ───────────────────

{
  class WrongObjectTemplate {
    execute(subject: Dog, object: number): FeedResult {
      return { fed: true, food: "x", amount: 1 };
    }
  }

  class WrongObjectCommand extends Command<Person, { time: string }, FeedResult, [Dog]> {
    readonly commandName = "wrongObj" as const;
    resolveDog() {
      return new WrongObjectTemplate();
    }
  }
  const cmd = new WrongObjectCommand();
  const _14g = () => {
    // @ts-expect-error — WrongObjectTemplate.execute expects number, not { time: string }
    cmd.run(new Dog("x", "y"), { time: "am" });
  };
}

// ── 14h. Subject not extending Subject base class ────────────────

{
  class NotASubject {
    readonly resolverName = "resolveNotASubject" as const;
  }

  // @ts-expect-error — NotASubject doesn't extend Subject, so [NotASubject]
  // doesn't satisfy CSU extends (B & Subject)[]
  class BadSubjectCommand extends Command<{}, string, string, [NotASubject]> {
    readonly commandName = "badSubject" as const;
    resolveNotASubject() {
      return { execute: () => "x" };
    }
  }
}

// ── 14i. Duplicate visit names — two subjects with same resolverName ─

{
  class Impostor extends Subject {
    readonly resolverName = "resolveDog" as const; // same as Dog!
    constructor(public readonly name: string) {
      super();
    }
  }

  // Both Dog and Impostor resolve to "resolveDog" — the UnionToIntersection
  // merges their handlers into (subject: Dog & Impostor, ...) => ...,
  // making the handler impossible to implement correctly.
  class ConflictCommand extends Command<Person, string, string, [Dog, Impostor]> {
    readonly commandName = "conflict" as const;
    resolveDog(s: Dog & Impostor) {
      return { execute: (s: Dog & Impostor, o: string): string => s.name };
    }
  }
  const cmd = new ConflictCommand();
  const _14i = () => {
    // @ts-expect-error — Dog doesn't satisfy Dog & Impostor
    cmd.run(new Dog("Rex", "Lab"), "test");
  };
}

// ── 14i2. Duplicate resolverName — structurally IDENTICAL subjects ─
//
// §14i's impossible-intersection only fires when the duplicated Subjects differ
// structurally. Structurally identical duplicates intersect to a satisfiable
// handler type, so without further checking they would compile and dispatch to a
// wrong-typed resolver at runtime. The literal-level guard on run()'s subject
// parameter rejects them: the roster scan is independent of the Subjects'
// structure.

{
  class SameTwinA extends Subject {
    readonly resolverName = "resolveTwin" as const;
    constructor(public readonly value: number) {
      super();
    }
  }
  // Identical shape to SameTwinA — indistinguishable structurally.
  class SameTwinB extends Subject {
    readonly resolverName = "resolveTwin" as const;
    constructor(public readonly value: number) {
      super();
    }
  }
  class IdenticalDupCommand extends Command<object, string, string, [SameTwinA, SameTwinB]> {
    readonly commandName = "identicalDup" as const;
    resolveTwin(_s: SameTwinA, _o: string): Template<IdenticalDupCommand, SameTwinA> {
      return { execute: (s: SameTwinA): string => String(s.value) };
    }
  }
  const cmd = new IdenticalDupCommand();
  const _14i2 = () => {
    // @ts-expect-error — duplicate resolverName in the roster: run()'s subject
    // parameter is intersected with the error-keyed guard naming "resolveTwin".
    cmd.run(new SameTwinA(1), "test");
  };
}

// ── 14j6. MiddlewareCommand.run() uncallable on the DIST surface ─
//
// This file compiles against dist/index.d.ts, so this proof pins the published
// surface: the run(this: never) override must survive into the d.ts. If it is
// stripped (e.g. by marking the override with the JSDoc internal tag), consumers
// inherit the callable base Command.run, this directive goes unused, and
// typecheck fails.

{
  const mw = new TraceMiddleware("dist", []);
  const _14j6 = () => {
    // @ts-expect-error — MiddlewareCommand.run() declares `this: never` in the
    // published d.ts; direct invocation is a compile error for consumers too.
    mw.run(new Rock(1), { factor: 1 });
  };
}

describe("§14 compile-time constraint tests", () => {
  // All constraints are verified at compile time by tsc --build (which includes
  // core.test.ts via tsconfig.json include: ["src"]). Each @ts-expect-error
  // block above proves the framework rejects the invalid usage — if the error
  // disappears, tsc fails. No runtime assertions are needed; compilation = proof.

  it("14a: missing resolver method rejected at call site", () => void 0);
  it("14b: unsupported subject rejected at call site", () => void 0);
  it("14e: non-literal resolverName — run() rejected at call site", () => void 0);
  it("14f: wrong return type from execute rejected at call site", () => void 0);
  it("14g: wrong object type in execute rejected at call site", () => void 0);
  it("14h: non-Subject in CSU tuple rejected", () => void 0);
  it("14i: duplicate resolverName — conflicting handlers rejected", () => void 0);
  it("14i2: duplicate resolverName on structurally identical subjects rejected", () => void 0);
  it("14j6: MiddlewareCommand.run uncallable on the dist surface", () => void 0);

  it("14j: resolver method returning wrong-SU template rejected at call site", () => {
    // A resolver method declared to return Template<C, Dog> must return a Template
    // whose execute accepts Dog. Returning a Cat-scoped Template is a compile error
    // because execute<T extends Cat> is incompatible with execute<T extends Dog>.
    class WrongSUCommand extends Command<{}, string, string, [Dog, Cat]> {
      readonly commandName = "wrongSU" as const;
      resolveDog(d: Dog, o: string): Template<WrongSUCommand, Dog> {
        // @ts-expect-error — CatOnlyTemplate.execute<T extends Cat> is incompatible
        // with Template<WrongSUCommand, Dog> which requires execute<T extends Dog>
        return new CatOnlyTemplate();
      }
      resolveCat(c: Cat, o: string): Template<WrongSUCommand, Cat> {
        return new CatOnlyTemplate();
      }
    }

    class CatOnlyTemplate implements Template<WrongSUCommand, Cat> {
      execute(subject: Cat, object: string): string {
        return subject.name;
      }
    }

    void WrongSUCommand;
  });
});

// ═══════════════════════════════════════════════════════════════════
// §MC · MIDDLEWARE COMPILE-TIME CONSTRAINTS
// ═══════════════════════════════════════════════════════════════════

// §MC1 — A concrete MiddlewareCommand missing a resolver method has an
// unsatisfied `this` constraint on its own `run()`.
{
  class IncompleteMiddleware extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem]> {
    readonly commandName = "incomplete" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<IncompleteMiddleware, Rock> {
      return { execute: () => 0 };
    }
    // resolveGem intentionally omitted
  }
  const _mc1 = new IncompleteMiddleware();
  const _mc1_run = () => {
    // @ts-expect-error — resolveGem missing; run() this constraint unsatisfied
    _mc1.run(new Rock(1), { factor: 1 });
  };
}

// §MC1b — moved to src.check.ts (depends on @internal MiddlewareCommand.run() this: never)

// §MC2 — A MiddlewareCommand typed for a structurally incompatible Command
// (different BSL) cannot be placed in another Command's middleware array.
{
  class OtherCommand extends Command<object, Ctx, Res, [Rock]> {
    readonly commandName = "other" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): Template<OtherCommand, Rock> {
      return { execute: (s, o) => s.weight * o.factor };
    }
  }

  class OtherMiddleware extends MiddlewareCommand<object, Ctx, Res, [Rock]> {
    readonly commandName = "otherMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<OtherMiddleware, Rock> {
      return { execute: (s, o) => s.weight * o.factor };
    }
  }

  class _mc2Cmd extends MeasureCommand {
    // @ts-expect-error — MiddlewareCommand<..,[Rock]> missing resolveGem; doesn't cover [Rock,Gem]
    override get middleware() {
      return [new OtherMiddleware()];
    }
  }
}

// §MC4 — A MiddlewareCommand resolver returning wrong-SU MiddlewareTemplate is rejected.
// execute: (s: Rock, ...) is incompatible with MiddlewareTemplate<..., Gem> which requires
// execute<T extends Gem>. The subject type constraint mismatch (Rock vs Gem) catches this.
{
  class RockOnlyMwTemplate {
    execute: <T extends Rock>(subject: T, object: Ctx, inner: Runnable<T, Ctx, Res>) => Res = (
      s,
      o,
      inner,
    ) => inner.run(s, o);
  }

  class WrongSUMwCmd extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem]> {
    readonly commandName = "wrongSUMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<WrongSUMwCmd, Rock> {
      return new RockOnlyMwTemplate();
    }
    resolveGem(_: Gem, __: Readonly<Ctx>): MiddlewareTemplate<WrongSUMwCmd, Gem> {
      // @ts-expect-error — RockOnlyMwTemplate.execute<T extends Rock> is incompatible
      // with MiddlewareTemplate<..., Gem> which requires execute<T extends Gem>
      return new RockOnlyMwTemplate();
    }
  }

  void WrongSUMwCmd;
}

// §MC5 — A full-union MiddlewareTemplate (SU = Rock|Gem) is assignable to a narrow
// resolver's return type (MiddlewareTemplate<..., Rock>). Regression guard for
// `inner: Runnable<T>`: if inner regresses to Runnable<SU> or Runnable<CommandSubjectUnion<C>>,
// the Runnable<Rock|Gem> produced by a full-union execute would no longer satisfy the
// narrow Runnable<T=Rock> required by the resolver, causing this assignment to fail.
{
  class FullUnionMwTemplate implements MiddlewareTemplate<TraceMiddleware, Rock | Gem> {
    execute<T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>): Res {
      return inner.run(s, o);
    }
  }
  const t = new FullUnionMwTemplate();
  const _narrow: MiddlewareTemplate<TraceMiddleware, Rock> = t; // must compile
  const _wide: MiddlewareTemplate<TraceMiddleware, Rock | Gem> = t; // must compile
  void _narrow;
  void _wide;
}

// §MC6 — A partitioned MiddlewareCommand (resolve some subjects, default the rest) registers
// via the host's per-subject coverage: Rock is covered by resolveRock, Gem by the defaultResolver.
{
  class PartedMw extends MiddlewareCommand<object, Ctx, Res, [Rock], [Gem]> {
    readonly commandName = "partedMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<PartedMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
    override readonly defaultResolver: (
      subject: Gem,
      object: Ctx,
    ) => MiddlewareTemplate<PartedMw, Gem> = (subject, object) => ({
      execute: (s, o, inner) => inner.run(s, o),
    });
  }
  class _mc6Cmd extends MeasureCommand {
    override get middleware() {
      return [new PartedMw()]; // resolve-some/default-some covers [Rock, Gem] — must compile
    }
  }
  void _mc6Cmd;
}

// §MC7 — A MiddlewareCommand whose roster includes a resolved subject (Gem ∈ BRS) but omits its
// resolver, with no defaultResolver to cover it, is NOT registerable — the host's per-subject
// coverage rejects it (the partition's anti-silent-absorption at the registration site).
{
  class UncoveredMw extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem]> {
    readonly commandName = "uncoveredMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<UncoveredMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
    // resolveGem omitted; BDS = [] so there is no defaultResolver able to cover Gem
  }
  class _mc7Cmd extends MeasureCommand {
    // @ts-expect-error — UncoveredMw covers Rock but not Gem (no resolveGem, no covering default)
    override get middleware() {
      return [new UncoveredMw()];
    }
  }
  void _mc7Cmd;
}

// §MC8 — Partition honesty at registration. A middleware's defaultResolver covers a host
// Subject ONLY when the middleware DECLARED that subject defaulted (BDS): CoverOne's default
// branch demands the `declaredDefaultedSubjects` phantom map at the host subject, so a merely
// WIDENED defaultResolver signature no longer absorbs undeclared subjects, and the rejection
// names the missing resolver method (captured 2026-07-03, TS 5.9.3):
//   Types of property 'declaredDefaultedSubjects' are incompatible.
//     Property 'resolveGem' is missing in type '{}' but required in type
//     '{ resolveGem: "resolveGem"; }'.
{
  // §MC8a — Sneaky: Gem ∈ BRS with resolveGem omitted, BDS = []. The widened defaultResolver
  // satisfies the branch's function member contravariantly, but declaredDefaultedSubjects = {}
  // fails the map demand — registration rejected.
  class SneakyWidenedMw extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem]> {
    readonly commandName = "sneakyWidenedMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<SneakyWidenedMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
    override readonly defaultResolver = (subject: Rock | Gem, object: Ctx) => ({
      execute: <T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    });
  }
  class _mc8aCmd extends MeasureCommand {
    // @ts-expect-error — Gem is claimed resolved (BRS) but resolveGem is missing; the widened
    // default covers no subject the middleware did not declare defaulted
    override get middleware() {
      return [new SneakyWidenedMw()];
    }
  }
  void _mc8aCmd;

  // §MC8b — Sneaky with a non-empty BDS: Dog is declared defaulted, but the host subject Gem
  // is not (Gem ∈ BRS, resolver missing). declaredDefaultedSubjects = { resolveDog } lacks
  // resolveGem — registration rejected.
  class SneakyOtherDefaultMw extends MiddlewareCommand<object, Ctx, Res, [Rock, Gem], [Dog]> {
    readonly commandName = "sneakyOtherDefaultMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<SneakyOtherDefaultMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
    override readonly defaultResolver = (subject: Rock | Gem | Dog, object: Ctx) => ({
      execute: <T extends Rock | Gem | Dog>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    });
  }
  class _mc8bCmd extends MeasureCommand {
    // @ts-expect-error — Gem was not declared defaulted (BDS = [Dog]); widening the default
    // signature to include Gem does not register it
    override get middleware() {
      return [new SneakyOtherDefaultMw()];
    }
  }
  void _mc8bCmd;

  // §MC8c — Strict-subset roster: the middleware's whole roster is [Rock]; the host also
  // dispatches Gem. Pre-hardening this was silently absorbed by the widened default (the
  // roster-superset rule was unenforced for defaulted absorption); now rejected.
  class SubsetRosterMw extends MiddlewareCommand<object, Ctx, Res, [Rock]> {
    readonly commandName = "subsetRosterMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<SubsetRosterMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
    override readonly defaultResolver = (subject: Rock | Gem, object: Ctx) => ({
      execute: <T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    });
  }
  class _mc8cCmd extends MeasureCommand {
    // @ts-expect-error — Gem is outside the middleware's declared roster entirely
    override get middleware() {
      return [new SubsetRosterMw()];
    }
  }
  void _mc8cCmd;

  // §MC8d — Declared-but-no-default: Gem IS declared defaulted, but defaultResolver was never
  // assigned. The map demand passes; the branch's defaultResolver member rejects (its absence
  // would crash at runtime when Gem dispatches through the chain). Error tail:
  //   Type 'undefined' is not assignable to type '(subject: Gem, …) => …'.
  class DeclaredNoDefaultMw extends MiddlewareCommand<object, Ctx, Res, [Rock], [Gem]> {
    readonly commandName = "declaredNoDefaultMw" as const;
    resolveRock(_: Rock, __: Readonly<Ctx>): MiddlewareTemplate<DeclaredNoDefaultMw, Rock> {
      return { execute: (s, o, inner) => inner.run(s, o) };
    }
  }
  class _mc8dCmd extends MeasureCommand {
    // @ts-expect-error — declaring Gem defaulted without assigning defaultResolver is not coverage
    override get middleware() {
      return [new DeclaredNoDefaultMw()];
    }
  }
  void _mc8dCmd;

  // §MC8e — Catch-all by DECLARATION (the honest replacement for the old widened-default
  // pattern): every host subject declared defaulted (BRS = [], BDS = [Rock, Gem]) plus a
  // defaultResolver — registers via the map demand. Must compile.
  class CatchAllMw extends MiddlewareCommand<object, Ctx, Res, [], [Rock, Gem]> {
    readonly commandName = "catchAllMw" as const;
    readonly defaultResolver = (subject: Rock | Gem, object: Ctx) => ({
      execute: <T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    });
  }
  class _mc8eCmd extends MeasureCommand {
    override get middleware() {
      return [new CatchAllMw()]; // all host subjects declared defaulted — must compile
    }
  }
  void _mc8eCmd;

  // §MC8f — Complete middleware + harmlessly widened default (the 14j9 shape) REGISTERED:
  // the resolver branch of CoverOne wins for every host subject, so the widened default on a
  // fully-resolved middleware remains legal at registration. Must compile.
  class CompleteWidenedTrace extends TraceMiddleware {
    override readonly defaultResolver = (subject: Rock | Gem, object: Ctx) => ({
      execute: <T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    });
  }
  class _mc8fCmd extends MeasureCommand {
    override get middleware() {
      return [new CompleteWidenedTrace("t", [])]; // resolver branch covers all — must compile
    }
  }
  void _mc8fCmd;
}

describe("§MC middleware compile-time constraints", () => {
  it("MC1: MiddlewareCommand missing resolver makes its own run() uncallable", () => void 0);
  it("MC1b: complete MiddlewareCommand run() is still uncallable — MiddlewareTemplate (3-arg) incompatible with CommandSubjectStrategies (2-arg) this-constraint", () =>
    void 0);
  it("MC2: MiddlewareCommand for wrong Command type rejected in middleware array", () => void 0);
  it("MC4: MiddlewareCommand resolver returning wrong-SU MiddlewareTemplate rejected at return site", () =>
    void 0);
  it("MC5: full-union MiddlewareTemplate (SU=Rock|Gem) is assignable to narrow resolver return type (SU=Rock)", () =>
    void 0);
  it("MC6: partitioned MiddlewareCommand (resolve-some/default-some) registers via per-subject coverage", () =>
    void 0);
  it("MC7: MiddlewareCommand omitting a resolved subject's resolver (no covering default) is unregisterable", () =>
    void 0);
  it("MC8a: widened defaultResolver does not absorb an undeclared subject (BDS = [])", () =>
    void 0);
  it("MC8b: widened defaultResolver does not absorb a subject outside a non-empty BDS", () =>
    void 0);
  it("MC8c: middleware whose roster is a strict subset of the host's is unregisterable", () =>
    void 0);
  it("MC8d: declaring a subject defaulted without assigning defaultResolver is not coverage", () =>
    void 0);
  it("MC8e: catch-all middleware (all host subjects declared in BDS) registers", () => void 0);
  it("MC8f: complete middleware with harmlessly widened default still registers", () => void 0);

  it("14j5: MiddlewareCommand.run() is always uncallable (this: never)", () =>
    // Moved to src.check.ts — depends on @internal MiddlewareCommand.run() this: never
    void 0);

  it("14j6: MiddlewareCommand.defaultResolver accepts MiddlewareDefaultResolverTemplate (inner required)", () => {
    // MiddlewareCommand narrows defaultResolver? to MiddlewareDefaultResolverTemplate,
    // which surfaces inner as a required third argument in the execute signature.
    // MiddlewareDefaultResolverTemplate is a subtype of DefaultResolverTemplate via
    // parameter contravariance: never <: Runnable, so execute(s, o, inner: Runnable)
    // is assignable to execute(s, o, inner: never). No inner? or inner! needed.
    class DefMw extends MiddlewareCommand<Person, string, string, [Dog]> {
      readonly commandName = "defMw" as const;
      resolveDog(_d: Dog) {
        return {
          execute: <T extends Dog>(s: T, o: string, inner: Runnable<T, string, string>) =>
            inner.run(s, o),
        };
      }
      override readonly defaultResolver = (subject: Dog, object: string) => ({
        execute: <T extends Dog>(s: T, o: string, inner: Runnable<T, string, string>) =>
          inner.run(s, o),
      });
    }
    void DefMw;
  });

  it("14j9: MiddlewareTemplate<C,H,SU>-typed value is returnable from MiddlewareCommand.defaultResolver callable", () => {
    // Regression guard for the subtype chain:
    //   MiddlewareTemplate<C,H,SU>  →  MiddlewareTemplate<MiddlewareCommand<B,O,R,BSL>, BSL[number]>
    //                               →  Template<Command<B,O,R,BSL>, BSL[number]>
    //
    // Unlike 14j6 (inline object literal, types inferred from context), this test uses an
    // explicitly typed MiddlewareTemplate<C,H,SU> variable. TypeScript must resolve
    // CommandObject<C> and CommandReturn<C> from the MiddlewareCommand subclass to verify
    // the assignment. Guards against:
    //   (1) CommandObject<C>/CommandReturn<C> regressing to `never` (e.g. from a constraint
    //       change on MiddlewareTemplate's C parameter)
    //   (2) Template.execute losing `inner: never`, which would break the subtype chain
    //   (3) inner becoming optional in MiddlewareTemplate
    const catchAll: MiddlewareTemplate<TraceMiddleware, Rock | Gem> = {
      execute: <T extends Rock | Gem>(s: T, o: Ctx, inner: Runnable<T, Ctx, Res>) =>
        inner.run(s, o),
    };
    class TraceMwWithDefault extends TraceMiddleware {
      override readonly defaultResolver = (subject: Rock | Gem, object: Ctx) => catchAll; // must compile
    }
    void TraceMwWithDefault;
  });
});

// ═══════════════════════════════════════════════════════════════════
// §14 · COMPILE-TIME CONSTRAINT TESTS — defaultResolver
// (moved from resolver.test.ts)
// ═══════════════════════════════════════════════════════════════════

describe("§14 compile-time constraint tests — defaultResolver", () => {
  // All constraints are verified at compile time by tsc --build (which includes
  // resolver.test.ts via tsconfig.json include: ["src"]). Each @ts-expect-error
  // block above proves the framework rejects the invalid usage — if the error
  // disappears, tsc fails. No runtime assertions are needed; compilation = proof.

  it("14j2: all subjects defaulted (BRS empty) — run() callable without specific resolver methods", () => {
    // A Command with both subjects in BDS (BRS = []) requires no specific resolver
    // methods; the run() this constraint is satisfied by the declared defaultResolver.
    class DefaultCmd extends Command<Person, string, string, [], [Dog, Cat]> {
      readonly commandName = "defaultCmd" as const;
      readonly defaultResolver = (subject: Dog | Cat, object: string) => ({
        execute: (s: Dog | Cat, _o: string): string => s.name,
      });
    }

    void DefaultCmd;
    // If the above compiles without @ts-expect-error, the test passes.
    // The compile-time proof is that new DefaultCmd().run(new Dog(...), "") is typeable.
    const cmd = new DefaultCmd();
    cmd.run(new Dog("Rex", "Lab"), ""); // must compile
  });

  it("14j3: resolved subject with no resolver method (BDS empty) — run() uncallable", () => {
    class EmptyCmd extends Command<Person, string, string, [Dog]> {
      readonly commandName = "emptyCmd" as const;
      // Dog is in BRS but resolveDog is absent, and BDS is empty (no defaultResolver).
    }

    const cmd = new EmptyCmd();
    const _14j3 = () => {
      // @ts-expect-error — resolveDog is required for the resolved subject Dog
      cmd.run(new Dog("Rex", "Lab"), "");
    };
    void _14j3;
  });

  it("14j4: defaultResolver with wrong type — compile error at implementation site", () => {
    // The defaultResolver field requires a callable `(subject, object) => Template`.
    // Assigning a plain string must be rejected. Dog is in BDS so the field is operative.
    class BadDefaultCmd extends Command<Person, string, string, [], [Dog]> {
      readonly commandName = "badDefault" as const;
      // @ts-expect-error — `string` is not assignable to the defaultResolver callable type
      readonly defaultResolver = "not a template";
    }
    void BadDefaultCmd;
  });

  it("14j7: resolverName 'defaultResolver' is reserved — run() uncallable", () => {
    // ValidResolverNames produces ReservedResolverNameError for any Subject whose
    // resolverName is "defaultResolver", making run() uncallable at the call site.
    class ReservedSubject extends Subject {
      readonly resolverName = "defaultResolver" as const;
      constructor() {
        super();
      }
    }
    class ReservedCmd extends Command<Subject, string, string, [ReservedSubject]> {
      readonly commandName = "reservedCmd" as const;
    }
    const cmd = new ReservedCmd();
    const _14j7 = () => {
      // @ts-expect-error — resolverName 'defaultResolver' is reserved;
      // ValidResolverNames produces ReservedResolverNameError making run() uncallable.
      cmd.run(new ReservedSubject(), "");
    };
    void _14j7;
  });

  it("14j8: wrong-typed resolved resolver, with defaulting present → run() uncallable", () => {
    // Declaring defaulted subjects (BDS) does NOT relax type-checking of the resolved
    // half: a wrong-typed resolver for a BRS subject still makes run() uncallable, even
    // when an unrelated subject is defaulted.
    class BadResolverCmd extends Command<Subject, string, string, [Dog], [Cat]> {
      readonly commandName = "badResolverCmd" as const;
      readonly defaultResolver = (subject: Cat, object: string) => ({
        execute: (_s: Cat, _o: string): string => "",
      });
      resolveDog(_d: Dog) {
        // Returns wrong shape — missing execute method; run() must be uncallable.
        return { notATemplate: true };
      }
    }
    const cmd = new BadResolverCmd();
    const _14j8 = () => {
      // @ts-expect-error — resolveDog returns wrong type; the resolved subject Dog is
      // still type-checked despite Cat being defaulted.
      cmd.run(new Dog("Rex", "Lab"), "");
    };
    void _14j8;
  });

  it("14j9: resolved subject omitted while another is defaulted → run() uncallable (no silent absorption)", () => {
    // The headline guarantee: declaring a defaultResolver/BDS does not absorb a forgotten
    // resolved subject. Bird is defaulted; Dog has a resolver; Cat is in BRS but its
    // resolver is absent — so run() is uncallable. (Under the old all-or-nothing
    // defaultResolver, Cat would have been silently absorbed.)
    class ForgotCatCmd extends Command<Person, string, string, [Dog, Cat], [Bird]> {
      readonly commandName = "forgotCat" as const;
      readonly defaultResolver = (subject: Bird, object: string) => ({
        execute: (_s: Bird, _o: string): string => "default",
      });
      resolveDog(_d: Dog) {
        return { execute: (_s: Dog, _o: string): string => "dog" };
      }
      // resolveCat intentionally absent — Cat is in BRS, so this must NOT compile away.
    }
    const cmd = new ForgotCatCmd();
    const _14j9 = () => {
      // @ts-expect-error — resolveCat is required (Cat is resolved, not defaulted)
      cmd.run(new Cat("Whiskers", true), "");
    };
    void _14j9;
  });

  it("14j10: defaulted subjects declared (BDS non-empty) but no defaultResolver → run() uncallable", () => {
    // When BDS is non-empty, run() requires a defaultResolver. Omitting it is a compile error.
    class MissingDefaultCmd extends Command<Person, string, string, [Dog], [Cat]> {
      readonly commandName = "missingDefault" as const;
      resolveDog(_d: Dog) {
        return { execute: (_s: Dog, _o: string): string => "dog" };
      }
      // Cat is defaulted but no defaultResolver is declared.
    }
    const cmd = new MissingDefaultCmd();
    const _14j10 = () => {
      // @ts-expect-error — defaultResolver is required because BDS = [Cat]
      cmd.run(new Dog("Rex", "Lab"), "");
    };
    void _14j10;
  });

  it("14j11: defaultResolver must cover every defaulted subject (BDS) → too-narrow execute rejected", () => {
    // defaultResolver is typed to CommandDefaultedSubjects<C> (= BDS[number]). An execute
    // that accepts only a subset of BDS is rejected at the assignment site.
    class NarrowDefaultCmd extends Command<Person, string, string, [], [Dog, Cat]> {
      readonly commandName = "narrowDefault" as const;
      // @ts-expect-error — returned template's execute accepts only Dog but BDS = [Dog, Cat]; must accept Dog | Cat
      readonly defaultResolver = (subject: Dog | Cat, object: string) => ({
        execute: (_s: Dog, _o: string): string => "dog-only",
      });
    }
    void NarrowDefaultCmd;
  });

  it("14j12: full partition (some resolved, some defaulted, all provided) → run() callable", () => {
    // Positive proof: a Command split across BRS and BDS with the resolved resolver(s)
    // and a covering defaultResolver compiles and run() is callable for both halves.
    class PartitionedCmd extends Command<Person, string, string, [Dog], [Cat]> {
      readonly commandName = "partitioned" as const;
      readonly defaultResolver = (subject: Cat, object: string) => ({
        execute: (_s: Cat, _o: string): string => "cat-default",
      });
      resolveDog(_d: Dog) {
        return { execute: (_s: Dog, _o: string): string => "dog" };
      }
    }
    const cmd = new PartitionedCmd();
    cmd.run(new Dog("Rex", "Lab"), ""); // resolved — must compile
    cmd.run(new Cat("Whiskers", true), ""); // defaulted — must compile
  });

  it("14j13: defaultResolver as a bare (non-callable) Template object is rejected", () => {
    // The breaking change: defaultResolver is a `(subject, object) => Template` callable, not a
    // bare Template value. Assigning a Template-shaped object directly (the pre-change form) must
    // be rejected — an object literal is not assignable to the callable type.
    class BareTemplateDefaultCmd extends Command<Person, string, string, [], [Dog]> {
      readonly commandName = "bareTemplateDefault" as const;
      // @ts-expect-error — `{ execute }` object is not a `(subject, object) => Template` callable
      readonly defaultResolver = { execute: (_s: Dog, _o: string): string => "bare" };
    }
    void BareTemplateDefaultCmd;
  });
});

describe("§14k candidate-set: multi-candidate resolver union return type (odetovibe codegen)", () => {
  // odetovibe emits a multi-candidate resolver whose declared return type is the union of
  // the candidate Strategy classes (e.g. `GrantAccess | DenyAccess`). Once a candidate
  // Strategy carries distinguishing implementation, tsc enforces candidate membership at
  // the return site — returning a non-candidate is a compile error.
  //
  // Note: empty, structurally-identical stub classes (`class X extends Tpl {}`) stay
  // mutually assignable under TypeScript structural typing, so the union does not reject a
  // bare sibling stub. The guarantee bites as soon as strategies gain real members — which
  // is the realistic case. This proof uses strategies with distinct members.

  abstract class AccessTemplate implements Template<CandidateCommand, Dog> {
    execute(_s: Dog, _o: string): string {
      return "access";
    }
  }
  class GrantAccess extends AccessTemplate {
    grant(): boolean {
      return true;
    }
  }
  class DenyAccess extends AccessTemplate {
    readonly reason: string = "denied";
  }
  class AuditOnly extends AccessTemplate {
    audit(): void {}
  }

  class CandidateCommand extends Command<Person, string, string, [Dog]> {
    readonly commandName = "candidate" as const;
    // Multi-candidate resolver: declared codomain is the union of the candidates.
    resolveDog(_d: Dog): GrantAccess | DenyAccess {
      return new GrantAccess(); // a candidate — compiles
    }
  }

  it("14k1: a non-candidate strategy with distinct implementation is rejected by the union return", () => {
    class CandidateCommandBad extends Command<Person, string, string, [Dog]> {
      readonly commandName = "candidateBad" as const;
      resolveDog(_d: Dog): GrantAccess | DenyAccess {
        // @ts-expect-error — AuditOnly is neither GrantAccess (lacks grant()) nor DenyAccess
        // (lacks reason): not assignable to the declared candidate union.
        return new AuditOnly();
      }
    }
    void CandidateCommandBad;
  });

  it("14k2: a candidate strategy is accepted and run() is callable through the union return", () => {
    const cmd = new CandidateCommand();
    strictEqual(typeof cmd.run(new Dog("Rex", "Lab"), ""), "string");
  });
});
