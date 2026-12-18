import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import type { WorkbookPresence } from "./workbookPresence";

export function subscribe(
  refresh: (id?: string) => void,
  onRevision: (id: string, revision: number, modified: string) => void,
  presence?: WorkbookPresence,
  onDisconnected?: () => void,
) {
  const connection = new HubConnectionBuilder()
    .withUrl("/api/documents/live")
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();
  let closed = false;
  let timer: number | undefined;
  function offline() {
    if (!closed) {
      presence?.offline();
      onDisconnected?.();
    }
  }
  function restart() {
    if (!closed) {
      offline();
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
  connection.onreconnecting(offline);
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
