import { read, type DocumentState } from "./documentsApi";
import { decode, type Editor } from "./openCalc";
import { RevisionQueue } from "./revisionQueue";
import type { WorkbookStore } from "./workbookStore";

export async function loadWorkbook(
  editor: Editor,
  url: string,
  store: WorkbookStore,
  signal: AbortSignal,
) {
  const previous = store.getState();
  const reset = !previous.queue || previous.replay;
  let queue = reset ? undefined : previous.queue;
  let snapshotRevision = previous.snapshotRevision;
  let state: DocumentState;
  const engine = editor.wasmApi();
  do {
    state = await read<DocumentState>(
      queue ? url + "?after=" + queue.revision : url,
      signal,
    );
    signal.throwIfAborted();
    if (!queue) {
      if (engine.protocol_version() !== 13) {
        throw new Error("OpenCalc protocol mismatch");
      }
      engine.collab_end();
      if (state.snapshot) {
        engine.session_load_snapshot(decode(state.snapshot));
      } else {
        engine.session_new();
      }
      snapshotRevision = state.snapshotRevision;
      queue = new RevisionQueue(engine, snapshotRevision);
    }
    for (const batch of state.batches) {
      queue.receive(batch);
    }
    if (
      queue.revision > state.document.revision ||
      (queue.revision < state.document.revision && !state.batches.length)
    ) {
      throw new Error("Incomplete document history");
    }
  } while (queue.revision < state.document.revision);

  const { document } = state;
  if (previous.document?.canEdit && !document.canEdit && editor.editSurface) {
    editor.commit(editor.editSurface.value, false);
  }
  if (reset || previous.document?.canEdit !== document.canEdit) {
    editor.setReadOnly(!document.canEdit);
  }
  editor.adoptCollabDocument({
    reason: reset ? "joined" : "remote",
    editable: document.canEdit,
  });
  store.setState({
    document,
    queue,
    replay: false,
    ...(reset && { snapshotRevision }),
  });
}
