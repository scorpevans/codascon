import { describe, it } from "vitest";
import { Command, Subject, type Template, type CommandSubjectUnion } from "codascon";

function strictEqual<T>(actual: T, expected: T, msg?: string) {
  if (actual !== expected) throw new Error(msg ?? `Expected ${expected}, got ${actual}`);
}

// ═══════════════════════════════════════════════════════════════════
// TEST FIXTURES — Subjects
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

interface FeedResult {
  fed: boolean;
  food: string;
  amount: number;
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

// ═══════════════════════════════════════════════════════════════════
// §T1 · CONCRETE TEMPLATE CLASS — full-union strategy (no Strategies, no hooks)
// A single concrete class implements Template<C> and serves as its own strategy.
// ═══════════════════════════════════════════════════════════════════

class ConcreteFeedTemplate implements Template<FeedCommand> {
  execute(subject: CommandSubjectUnion<FeedCommand>, object: { time: string }): FeedResult {
    return { fed: true, food: `concrete:${subject.name}`, amount: 1 };
  }
}

class ConcreteFeedCommand extends Command<Person, { time: string }, FeedResult, [Dog, Cat, Bird]> {
  readonly commandName = "concreteFeed" as const;
  private readonly strategy = new ConcreteFeedTemplate();
  resolveDog() {
    return this.strategy;
  }
  resolveCat() {
    return this.strategy;
  }
  resolveBird() {
    return this.strategy;
  }
}

describe("§T1 concrete Template class — full-union strategy", () => {
  it("a single concrete Template handles every subject in the union", () => {
    const cmd = new ConcreteFeedCommand();
    strictEqual(cmd.run(new Dog("Rex", "Labrador"), { time: "am" }).food, "concrete:Rex");
    strictEqual(cmd.run(new Cat("Mimi", true), { time: "am" }).food, "concrete:Mimi");
    strictEqual(cmd.run(new Bird("Tweety", true), { time: "am" }).food, "concrete:Tweety");
  });
});

// ═══════════════════════════════════════════════════════════════════
// §T2 · PARAM TEMPLATE — abstract execute, per-Strategy SU narrowing (no hooks)
// Parameterized Strategies narrow SU and each provide their own execute — the
// abstract-template-with-Strategies pattern, with an inline concrete template for
// the remaining subject.
// ═══════════════════════════════════════════════════════════════════

abstract class ParamFeedTemplate<SU extends CommandSubjectUnion<FeedCommand>> implements Template<
  FeedCommand,
  SU
> {
  abstract execute(subject: SU, object: { time: string }): FeedResult;
}

class DogFeedStrategy extends ParamFeedTemplate<Dog> {
  execute(subject: Dog, object: { time: string }): FeedResult {
    return { fed: true, food: `dog-strategy:${subject.breed}`, amount: 2 };
  }
}

class CatFeedStrategy extends ParamFeedTemplate<Cat> {
  execute(subject: Cat, object: { time: string }): FeedResult {
    return {
      fed: true,
      food: `cat-strategy:${subject.indoor ? "indoor" : "outdoor"}`,
      amount: 1,
    };
  }
}

class ParamFeedCommand extends Command<Person, { time: string }, FeedResult, [Dog, Cat, Bird]> {
  readonly commandName = "paramFeed" as const;
  resolveDog() {
    return new DogFeedStrategy();
  }
  resolveCat() {
    return new CatFeedStrategy();
  }
  resolveBird() {
    return {
      execute: (s: Bird, o: { time: string }): FeedResult => ({
        fed: s.canFly,
        food: `bird-direct:${s.name}`,
        amount: 0.3,
      }),
    };
  }
}

describe("§T2 param Template — Strategies narrow SU, each provide their own execute", () => {
  it("each parameterized Strategy handles only its own subject; dispatch routes correctly", () => {
    const cmd = new ParamFeedCommand();
    strictEqual(cmd.run(new Dog("Rex", "Labrador"), { time: "am" }).food, "dog-strategy:Labrador");
    strictEqual(cmd.run(new Cat("Mimi", false), { time: "am" }).food, "cat-strategy:outdoor");
    strictEqual(cmd.run(new Bird("Tweety", true), { time: "am" }).food, "bird-direct:Tweety");
  });
});
