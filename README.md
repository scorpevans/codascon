# codascon

[![CI](https://github.com/scorpevans/codascon/actions/workflows/ci.yml/badge.svg)](https://github.com/scorpevans/codascon/actions/workflows/ci.yml)
[![npm codascon](https://img.shields.io/npm/v/codascon?label=codascon)](https://www.npmjs.com/package/codascon)
[![npm odetovibe](https://img.shields.io/npm/v/odetovibe?label=odetovibe)](https://www.npmjs.com/package/odetovibe)
[![license](https://img.shields.io/npm/l/codascon)](./LICENSE)

**A structural protocol for code architecture with exhaustive compile-time type checking.**

**Codascon** distills high-level design patterns and SOLID principles into a zero-overhead TypeScript protocol. You describe what your domain looks like — which entities exist, which operations apply to them, and which strategies handle each combination — and your architectural intent is guarded with mathematical certainty. If a single edge case is unhandled, the compiler won't just warn you — it will stop you.

For larger domains, [**Odetovibe**](https://www.npmjs.com/package/odetovibe) pairs with it to generate TypeScript scaffolding from a declarative YAML schema — keeping your business logic pure and your architecture predictable and unbreakable.

_The Runtime:_ 10 lines of code.

_The Power:_ Pure type-level enforcement via three primitives: `Subject`, `Command`, and `Strategy`, where `Template` is the type contract that a Strategy implements.

---

## The Problem

Every codebase demands structural decisions before a line of business logic is written: which patterns apply, how responsibilities divide, where new code belongs. SOLID principles and design patterns provide guidance, but they remain advisory — there is no formal protocol that enforces them, and no two codebases look alike.

With _N_ entity types and _M_ operations, the naive approach scatters N×M branching logic — `switch` statements, `instanceof` checks, conditional chains — across the codebase. Add a new entity type and you must hunt down every branch that handles it. Miss one and you get a silent runtime bug, discovered in production.

The absence of a formal coding protocol compounds in several directions:

- **No consistent architecture.** Without a shared structural schema, every codebase is a dialect. Onboarding, auditing, and refactoring all require re-learning local conventions before any real work begins.
- **No compiler-checkable guarantees.** In dynamically typed languages, structurally incorrect code runs until it crashes. Even in statically typed languages, the compiler cannot enforce any structural requirements without a typed protocol.
- **Brittle change management.** When business rules change, a developer must reason about the entire codebase to identify what needs updating. Without enforced isolation of concerns, every change carries hidden risk.

With the rise of AI-assisted development, these problems compound further. An LLM generating code without structural rails produces output that is internally inconsistent, architecturally divergent across iterations, and difficult to audit. The more code the AI writes, the more the absence of a formal protocol matters.

## What Codascon Provides

**1. Exhaustive compile-time coverage**

Codascon's implementation in TypeScript provides exhaustive compile-time type checking; the dispatch mechanism will not fail at runtime. In other languages, the structural protocol still applies and brings the same organizational benefits, and the compile-time safety would depend on the extent of the implementation of Codascon as constrained by the language's type system.

**2. Bounded scope of change**

There is no N×M coverage matrix to keep in your head — the type system holds it. When a new `Subject` is added, every `Command` that must handle it shows a compile error at the exact call site. When a business rule changes for a specific entity-operation pair — say, extending how `Orders` are processed — you add a `Strategy` to the relevant `Command` and update its resolver logic. You do not have to consider the rest of the codebase.

**3. Code architecture in YAML**

Codascon provides a consistent schema for expressing code architecture. Every domain built on it follows the same structural shape — `Subject`s, `Command`s, `Templates`, and `Strategies` — with no dialect variation across codebases or teams. Via [**Odetovibe**](https://www.npmjs.com/package/odetovibe), that architecture can be expressed in a declarative YAML schema and scaffolded directly into code, giving you a versioned, reviewable record of your domain structure, separate from implementation. Because the schema is structured and human-readable, non-coders can read it directly — or it could be rendered into flowcharts and diagrams — to visualize and reason about the system's architecture without touching the code.

**4. Structural rails for AI-generated code (Vibe coding)**

With a formal protocol in place, an LLM can generate structurally correct code by construction. The same business logic produces the same code — regardless of which model generated it or when. You focus on the business domain; the protocol ensures the output is consistent and auditable.

## Packages

| Package                             | Description                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| [`codascon`](./packages/codascon)   | The framework — `Subject`, `Command`, `Template`, `Strategy`, and type utilities |
| [`odetovibe`](./packages/odetovibe) | CLI: YAML schema, validation, and TypeScript scaffolding codegen                 |

## Quick Start

### Install

```bash
npm install codascon
# or
pnpm add codascon
```

### Define Subjects

A **`Subject`** is an entity in your domain. Codascon enforces that each `Subject` declares a `resolverName` — the method name its `Command`s must implement to handle it.

```typescript
import { Subject } from "codascon";

interface Person {
  name: string;
}

class Student extends Subject implements Person {
  readonly resolverName = "resolveStudent" as const;
  readonly name: string;
  readonly year: number;
  constructor(name: string, year: number) {
    super();
    this.name = name;
    this.year = year;
  }
}

class Professor extends Subject implements Person {
  readonly resolverName = "resolveProfessor" as const;
  readonly name: string;
  readonly department: string;
  constructor(name: string, department: string) {
    super();
    this.name = name;
    this.department = department;
  }
}
```

### Define a Command

A **`Command`** is an operation. Codascon enforces at the call site that a `Command` implements a resolver method per `Subject` — the resolver method inspects the `Subject` and the context, then returns a `Template` to execute. Subjects can be partitioned into a _resolved_ tuple (each handled by a specific resolver method) and a _defaulted_ tuple (each routed to a single `defaultResolver`) — the Command's fourth and fifth type parameters. Because the defaulted subjects are listed explicitly, a forgotten subject is a compile error rather than being silently absorbed.

```typescript
import { Command } from "codascon";

class LogCommand extends Command<Person, { message: string }, void, [Student], [Professor]> {
  readonly commandName = "log" as const;
  private readonly entry = new LogEntry(); // Strategy — defined below
  // defaultResolver is callable: it receives the dispatched (subject, object) — like a
  // resolver method — and returns the Template for the defaulted subject Professor.
  readonly defaultResolver = (subject: Professor, message: { message: string }) => this.entry;
  resolveStudent(_s: Student) {
    return this.entry;
  }
}
```

### Define Templates and their Strategies

A **`Template`** abstract class defines the execution contract for a `Command`. It may handle the full `Subject` union or be narrowed to a subset. **`Strategy`** classes provide the concrete implementations.

```typescript
import { type Template, type CommandSubjectUnion } from "codascon";

// execute handles the full subject union (Student | Professor) — no subject narrowing needed here.
// LogEntry is a concrete empty Strategy; both resolvers share one singleton instance (entry).
abstract class LogTemplate implements Template<LogCommand> {
  execute(subject: CommandSubjectUnion<LogCommand>, entry: { message: string }): void {
    console.log(`[${subject.name}] ${entry.message}`);
  }
}

class LogEntry extends LogTemplate {}
```

### Run

```typescript
const log = new LogCommand();

log.run(new Student("Alice", 3), { message: "library card issued" });
// [Alice] library card issued

log.run(new Professor("Prof. Smith", "Physics"), { message: "lab access granted" });
// [Prof. Smith] lab access granted
```

```
command.run(subject, object)
  → subject.getCommandStrategy(command, object)       // double dispatch
    → command[subject.resolverName](subject, object)  // resolver selects a Template
      → returns a Template
  → template.execute(subject, object)                 // Template executes
  → returns result
```

## Advanced Patterns

### Parameterized Templates

A `Template` can carry its subject union as a type parameter — letting each `Strategy` narrow which `Subject`s it handles and access subject-specific fields directly:

```typescript
interface Equipment {
  name: string;
  days?: number;
}

interface CheckoutResult {
  approved: boolean;
  daysGranted: number;
  note?: string;
}

class CheckoutCommand extends Command<Person, Equipment, CheckoutResult, [Student, Professor]> {
  readonly commandName = "checkout" as const;
  resolveStudent(_s: Student, _e: Equipment) {
    return new StudentCheckout();
  }
  resolveProfessor(_p: Professor, _e: Equipment) {
    return new ProfessorCheckout();
  }
}

abstract class CheckoutTemplate<
  SU extends CommandSubjectUnion<CheckoutCommand>,
> implements Template<CheckoutCommand, SU> {
  execute(subject: SU, equipment: Equipment): CheckoutResult {
    return this.approve(subject, equipment as Equipment & { days: number }); // days filled at runtime
  }
  protected abstract approve(subject: SU, equipment: Equipment & { days: number }): CheckoutResult;
}

// SU = Student — typed access to student.year
class StudentCheckout extends CheckoutTemplate<Student> {
  protected approve(student: Student, equipment: Equipment & { days: number }): CheckoutResult {
    return { approved: true, daysGranted: equipment.days, note: `year ${student.year}` };
  }
}

// SU = Professor — typed access to professor.department
class ProfessorCheckout extends CheckoutTemplate<Professor> {
  protected approve(professor: Professor, equipment: Equipment & { days: number }): CheckoutResult {
    return { approved: true, daysGranted: equipment.days, note: professor.department };
  }
}
```

### Invoking Other Commands from `execute`

A `Template`'s `execute` can invoke another `Command` — hold it as an ordinary field and call `this.<field>.run(subject, object)`. The **call site is type-checked**: if the field Command's subject union does not cover the Template's `SU`, it is a compile error, so a coverage gap can never reach runtime.

Building on the previous section, add `LogCommand` (from Quick Start):

```typescript
abstract class CheckoutTemplate<
  SU extends CommandSubjectUnion<CheckoutCommand>,
> implements Template<CheckoutCommand, SU> {
  private readonly log = new LogCommand(); // a plain field — shared across all Strategies

  execute(subject: SU, equipment: Equipment): CheckoutResult {
    // pattern to make visible that execute expects enrichment from middleware
    const enrichedEquipment: Equipment & { days: number } = equipment as Equipment & {
      days: number;
    };
    this.log.run(subject, {
      message: `checking out "${equipment.name}" for ${equipment.days} days`,
    }); // compile error here if LogCommand does not cover every subject in SU
    return this.approve(subject, enrichedEquipment);
  }

  protected abstract approve(subject: SU, equipment: Equipment & { days: number }): CheckoutResult;
}
```

- The field can be `abstract` — requiring each Strategy to provide its own instance
- Prefer splitting domain logic across several `Command`s over concentrating it in one `execute` body

### Middleware

A `MiddlewareCommand` intercepts every dispatch through a `Command` — before resolver selection and after strategy execution. Resolver methods return `MiddlewareTemplate` instead of `Template`, with a third `inner` continuation argument in `execute`:

```typescript
import { MiddlewareCommand, type MiddlewareTemplate, type Runnable } from "codascon";

// Clamps days per subject before calling inner.run(), then logs execution time.
//   Student:   default 7 days, max 14
//   Professor: default 14 days, max 30
abstract class CheckoutMiddlewareTemplate<
  SU extends CommandSubjectUnion<CheckoutMiddleware>,
> implements MiddlewareTemplate<CheckoutMiddleware, SU> {
  private readonly log = new LogCommand(); // plain field — call-site checked below

  execute<T extends SU>(
    subject: T,
    eq: Equipment,
    inner: Runnable<T, Equipment, CheckoutResult>,
  ): CheckoutResult {
    const start = Date.now();
    const result = inner.run(subject, { ...eq, days: this.clamp(eq.days) });
    this.log.run(subject, { message: `checkout completed in ${Date.now() - start}ms` });
    return result;
  }

  protected abstract clamp(days: number | undefined): number;
}

class DefaultPolicy extends CheckoutMiddlewareTemplate<Student | Professor> {
  protected clamp(days: number | undefined): number {
    return Math.min(days ?? 7, 14);
  }
}

class ProfessorPolicy extends CheckoutMiddlewareTemplate<Professor> {
  protected clamp(days: number | undefined): number {
    return Math.min(days ?? 14, 30);
  }
}

class CheckoutMiddleware extends MiddlewareCommand<
  Person,
  Equipment,
  CheckoutResult,
  [Professor],
  [Student]
> {
  readonly commandName = "checkoutPolicy" as const;
  private readonly forProfessor = new ProfessorPolicy();
  readonly defaultResolver = (subject: Student, equipment: Equipment) => new DefaultPolicy();
  resolveProfessor(
    _p: Professor,
    _e: Equipment,
  ): MiddlewareTemplate<CheckoutMiddleware, Professor> {
    return this.forProfessor;
  }
}
```

Register middleware by overriding `get middleware()` on the Command — first element is outermost:

```typescript
class CheckoutCommand extends Command<Person, Equipment, CheckoutResult, [Student, Professor]> {
  readonly commandName = "checkout" as const;

  override get middleware() {
    return [new CheckoutMiddleware()];
  }

  resolveStudent(_s: Student, _e: Equipment) {
    return new StudentCheckout();
  }
  resolveProfessor(_p: Professor, _e: Equipment) {
    return new ProfessorCheckout();
  }
}
```

- **Declare `inner` as `Runnable<T, O, R>`** (where `T` is `execute`'s subject type parameter), not as the full Command type.
- **Omit `inner.run()`** to short-circuit — the downstream command and strategy do not execute.
- **Object enrichment**: pass `{ ...object, extra }` to `inner.run()` to add context downstream.
  Declare enrichment fields as optional on `O` so that Strategies that don't use them still typecheck.
- **`MiddlewareCommand.run()` is a compile error** in well-typed TypeScript — only register
  middleware via `Command.middleware`.
- **Domain-wide middleware**: override `get middleware()` in a shared base class; subclasses compose
  with `[...super.middleware, mw]`.
- **Registration checks the partition, per host Subject**: a middleware covers a subject either by
  implementing its resolver method (`BRS`) or by _declaring_ it defaulted (`BDS`) and assigning
  `defaultResolver`. Default-covering a subject the middleware did not declare defaulted is a
  registration error naming the missing resolver method (e.g. `Property 'resolveCat' is missing in
type '{ resolveBird: "resolveBird" }'`) — merely widening `defaultResolver`'s subject parameter
  is not coverage. For a catch-all middleware, declare the host's whole roster in `BDS`
  (e.g. `MiddlewareCommand<Person, Ctx, Res, [], [Student, Professor]>`).
  **Never satisfy a middleware coverage error by widening `defaultResolver`** — implement the named
  resolver method, or declare the subject in the middleware's `BDS`.

### Run

```typescript
const checkout = new CheckoutCommand();

checkout.run(new Student("Alice", 3), { name: "Oscilloscope", days: 45 });
// [Alice] checking out "Oscilloscope" for 14 days   (clamped from 45)
// [Alice] checkout completed in 0ms
// → { approved: true, daysGranted: 14, note: "year 3" }

checkout.run(new Professor("Prof. Smith", "Physics"), { name: "Spectrometer" });
// [Prof. Smith] checking out "Spectrometer" for 14 days   (Professor default)
// [Prof. Smith] checkout completed in 0ms
// → { approved: true, daysGranted: 14, note: "Physics" }

checkout.run(new Student("Bob", 1), { name: "Microscope" });
// [Bob] checking out "Microscope" for 7 days   (Student default)
// [Bob] checkout completed in 0ms
// → { approved: true, daysGranted: 7, note: "year 1" }
```

### Async Commands

Set the return type to `Promise<T>`:

```typescript
class AssignParkingCommand extends Command<
  Person,
  ParkingLot,
  Promise<ParkingAssignment>,
  [Student, Professor]
> {
  /* ... */
}

// Usage
const result = await parkingCmd.run(student, lotA);
```

Resolver methods (strategy selection) remain synchronous. Only `execute` returns the `Promise`.

## Odetovibe — YAML Configuration & Code Generation

Instead of jumping straight into coding, you can focus on architecting your business logic and let **Odetovibe** generate the TypeScript scaffolding:

```yaml
namespace: campus

domainTypes:
  Person: {}
  Equipment: {}
  CheckoutResult: {}
  Student:
    resolverName: resolveStudent
  Professor:
    resolverName: resolveProfessor

# Optional: cross-cutting concerns registered on Commands via middleware: [...]
middleware:
  CheckoutMiddleware:
    commandName: checkoutPolicy
    baseType: Person
    objectType: Equipment
    returnType: CheckoutResult
    resolvers:
      Professor: ProfessorPolicy
    defaultSubjects: [Student]
    defaultResolver: DefaultPolicy
    templates:
      CheckoutMiddlewareTemplate:
        isParameterized: true
        strategies:
          DefaultPolicy: {}
          ProfessorPolicy:
            subjectSubset: [Professor]

commands:
  CheckoutCommand:
    commandName: checkout
    baseType: Person
    objectType: Equipment
    returnType: CheckoutResult
    middleware: [CheckoutMiddleware]
    resolvers:
      Student: StudentCheckout
      Professor: ProfessorCheckout
    templates:
      CheckoutTemplate:
        isParameterized: true
        strategies:
          StudentCheckout:
            subjectSubset: [Student]
          ProfessorCheckout:
            subjectSubset: [Professor]
```

### Translate YAML architecture to Code

#### CLI

```bash
# See all options
npx odetovibe --help

# Generate TypeScript scaffolding (default: merge mode — preserves existing method bodies)
npx odetovibe campus.yaml --outDir src/

# Unconditional overwrite — replaces all generated files
npx odetovibe campus.yaml --outDir src/ --overwrite

# Strict mode — writes .ode.ts alongside the original on conflict instead of overwriting
npx odetovibe campus.yaml --outDir src/ --no-overwrite
```

**Odetovibe** reads the YAML blueprint, validates it against the schema rules, and emits TypeScript classes that conform to the **Codascon** protocol — with all the type constraints already in place. You fill in the business logic; the structure is guaranteed.

See [`packages/odetovibe/src/schema.ts`](./packages/odetovibe/src/schema.ts) for the full schema documentation and validation rules.

> **Odetovibe is self-hosted** — its own ETL pipeline is built entirely on the codascon protocol, described in YAML, and its TypeScript scaffolding is generated by odetovibe itself.

## AI-Assisted Development

Codascon is particularly well-suited for LLM-assisted ("vibe") coding. Note however that the domain engineering (e.g. `users` vs `student`+`professor` vs ...) and business logic (e.g. `tryAccess()` definition) can never be completely outsourced to an LLM or a 3rd party.

### 1. One-step Vibe coding

Provide a domain description and let the LLM generate the full codascon implementation in one shot:

```markdown
You are an expert TypeScript architect. Build a new domain using **codascon** — a structural protocol for code architecture with exhaustive compile-time type checking.

### Step 1: Understand the Protocol

Read both resources in full before writing any code:

- README: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/codascon/README.md
- SOURCE: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/codascon/src/index.ts

### Step 2: Study the Reference Implementation

Mimic the file structure and patterns from these real-world files exactly:

- SUBJECT1: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/extract/domain-types.ts
- SUBJECT2: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/transform/domain-types.ts
- SUBJECT3: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/load/domain-types.ts
- COMMAND1: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/extract/commands/validate-entry.ts
- COMMAND2: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/transform/commands/emit-ast.ts
- COMMAND3: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/load/commands/write-file.ts
- SCHEMA: https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/src/schema.ts
- YAML (extract): https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/specs/extract.yaml
- YAML (transform): https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/specs/transform.yaml
- YAML (load): https://raw.githubusercontent.com/scorpevans/codascon/main/packages/odetovibe/specs/load.yaml

### Step 3: Apply These Structural Rules

All output must conform to this layout:

    src/
    └── [namespace]              ← the namespace defined in the domain
        ├── TypesA.ts            ← Subject classes and plain interfaces
        ├── TypesB.ts            ← Subject classes and plain interfaces
        └── commands/
            ├── FirstCommand.ts  ← Command + its Templates and Strategies
            └── SecondCommand.ts ← Command + its Templates and Strategies

Additional implementation rules:

- All Templates are abstract classes; `execute` is always concrete on the Template — Strategies override `protected abstract` methods or fields, not `execute` directly
- Apply the template method pattern in `execute`: extract variable behaviour into `protected abstract` methods or fields that Strategies implement
- When `execute` invokes another domain operation, hold that `Command` as a plain field and call `this.<field>.run(subject, object)` (the call site enforces subject coverage) — prefer splitting logic across multiple Commands over concentrating it in a single `execute` body
- Use singletons for Command, Template, and Strategy instances whenever custom constructor arguments are not required — instantiate once and reuse
- Use middleware for cross-cutting concerns such as logging, auditing, timing, and default enrichments — prefer a middleware Command over duplicating the same logic in individual Templates or Strategies
- Default-resolve subjects that share one catch-all instead of repeating it across resolver methods — list those subjects in the Command's defaulted-subjects tuple (the fifth type parameter; `defaultSubjects` in YAML) and implement the callable `readonly defaultResolver = (subject, object) => …`, which receives the dispatched subject/object like a resolver method and returns the Template. The defaulted subjects are explicit, so a forgotten subject is a compile error rather than being silently absorbed; the returned Template need only cover the defaulted subjects, not the full union

### Step 4: Implement This Domain

[INSERT YOUR DOMAIN DESCRIPTION]

Output complete, compile-safe TypeScript with stub strategy implementations.
```

### 2. Step-wise Vibe coding

A more controlled workflow: iterate on your business logic as YAML before any code is generated.

#### Step 1 — Describe your domain, generate a YAML configuration

Use the one-step prompt above, replacing the final instruction with:

> Output a YAML config in the odetovibe schema format.

Iterate on the YAML with the LLM until the domain structure reflects your intent, before generating any code.

#### Step 2 — Generate TypeScript scaffolding with stubs

```bash
npx odetovibe domain.yaml --outDir src/
```

#### Step 3 — Implement your strategies

```markdown
Here are the generated TypeScript files from the codascon scaffolding. Each template has a concrete `execute` stub marked `// @odetovibe-generated` — implement the business logic there. Strategies inherit from their template and can override `execute` if needed.

Here are the YAML code configurations:
[LINK YOUR YAML CONFIG(S)]

Source code generated by odetovibe:
src/

Implement the business logic for each stub based on the following rules:

[INSERT YOUR BUSINESS RULES]

Do not modify existing class declarations or method signatures — only fill in the method bodies and update or add Domain Types as needed.
```

> **Note:** You can return to steps 1 and 2 at any time to iterate on your YAML config. Rerun the odetovibe command and all updates will be merged into your existing files, preserving any business logic you have already implemented.

## License

MIT
