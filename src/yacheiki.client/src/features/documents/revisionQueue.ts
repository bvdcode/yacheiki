import type { SheetEngine } from "./openCalc";
import type { Batch } from "./documentsApi";

type Operation = { op: Record<string, object> };
type Submission = { seq: number; ops: Operation[] };
export type Packet = {
  clientId: string;
  sequence: number;
  baseRevision: number;
  operations: Operation[];
};

function structural(ops: Operation[]) {
  return ops.some(({ op }) =>
    Object.keys(op).some((key) =>
      /^(insert|delete|move|shift|removeSheet|batch)/.test(key),
    ),
  );
}

export class RevisionQueue {
  revision: number;
  private readonly engine: SheetEngine;
  private readonly clientId = crypto.randomUUID();
  private packet?: Packet;
  private replay = false;

  constructor(engine: SheetEngine, revision: number) {
    this.engine = engine;
    this.revision = revision;
    const participant = Number.parseInt(
      this.clientId.replaceAll("-", "").slice(0, 12),
      16,
    );
    engine.collab_begin(participant, revision);
  }

  get needsReplay() {
    return this.replay && !this.engine.collab_unacknowledged();
  }

  next(): Packet | undefined {
    if (this.packet) {
      return this.packet;
    }
    const sent: Submission[] = JSON.parse(this.engine.collab_resend());
    let outgoing = sent.at(0);
    if (!outgoing) {
      const local = this.engine.collab_flush();
      if (!local) {
        return;
      }
      outgoing = JSON.parse(local);
    }
    if (!outgoing) {
      throw new Error("Empty submission");
    }
    this.packet = {
      clientId: this.clientId,
      sequence: outgoing.seq,
      baseRevision: this.revision,
      operations: outgoing.ops,
    };
    return this.packet;
  }

  acknowledge(revision: number) {
    if (!this.packet || revision !== this.revision + 1) {
      throw new Error("Unexpected acknowledgement");
    }
    this.engine.collab_acknowledge(this.packet.sequence, revision);
    this.packet = undefined;
    this.revision = revision;
  }

  receive(batch: Batch) {
    if (batch.revision !== this.revision + 1) {
      throw new Error("Missing document revision");
    }
    if (
      batch.clientId === this.clientId &&
      batch.sequence === this.packet?.sequence
    ) {
      this.acknowledge(batch.revision);
      return;
    }
    // Collect edits made during the HTTP round trip before rebasing them.
    this.engine.collab_flush();
    const pending: Submission[] = JSON.parse(this.engine.collab_resend());
    const pendingStructure = pending.some((p) => structural(p.ops));
    const operations: Operation[] = JSON.parse(batch.operations);
    if (pendingStructure && structural(operations)) {
      this.replay = true;
    }
    for (const op of operations) {
      this.engine.collab_receive(JSON.stringify(op), batch.revision);
    }
    this.revision = batch.revision;
    this.packet = undefined;
  }
}
