import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

export function subscribe(
  refresh: (id?: string) => void,
  onRevision: (id: string, revision: number, modified: string) => void,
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
      window.clearTimeout(timer);
      timer = window.setTimeout(start, 4000);
    }
  }
  function start() {
    void connection
      .start()
      .then(() => {
        if (!closed) {
          refresh();
        }
      })
      .catch(restart);
  }
  connection.on("DocumentChanged", onRevision);
  connection.on("CatalogChanged", refresh);
  connection.onreconnected(() => refresh());
  connection.onclose(restart);
  start();
  return () => {
    closed = true;
    window.clearTimeout(timer);
    void connection.stop();
  };
}
