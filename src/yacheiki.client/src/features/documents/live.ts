import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import type { WorkbookPresence } from "./workbookPresence";

export function subscribe(
  refresh: (id?: string) => void,
  onRevision: (id: string, revision: number, modified: string) => void,
  presence?: WorkbookPresence,
) {
  const connection = new HubConnectionBuilder()
    .withUrl("/api/documents/live")
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();
  let closed = false;
  let timer: number | undefined;
  function restart() {
    if (!closed) {
      presence?.offline();
      window.clearTimeout(timer);
      timer = window.setTimeout(start, 4000);
    }
  }
  function online() {
    if (!closed) {
      refresh();
      presence?.online(connection);
    }
  }
  function start() {
    void connection.start().then(online).catch(restart);
  }
  presence?.bind(connection);
  connection.on("DocumentChanged", onRevision);
  connection.on("CatalogChanged", refresh);
  connection.onreconnecting(() => presence?.offline());
  connection.onreconnected(online);
  connection.onclose(restart);
  start();
  return () => {
    if (closed) {
      return;
    }
    closed = true;
    presence?.dispose();
    window.clearTimeout(timer);
    void connection.stop();
  };
}
