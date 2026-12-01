import { IsolatedConnectorEvent } from 'src/node/isolatedConnector';
import { SockResponseReload, SockServerConsoleRecieved } from 'src/node/server/SockServer';

export function developmentContentScript(
  crxContentBuildId: string,
  host: string,
  websocketPort: number,
) {
  const websocket = new WebSocket(`ws://${host}:${websocketPort}`);

  websocket.addEventListener('open', () => {
    console.log('[crxm] A reload server connected..');
  });

  websocket.addEventListener('close', () => {
    console.log('[crxm] A reload server disconnected..');
  });

  websocket.addEventListener('message', ({ data }) => {
    const response = JSON.parse(data) as SockResponseReload;

    if (response.type === 'reload') {
      switch (response.content.reloadType) {
        case 'RELOAD_CSS':
        case 'RELOAD_CONTENT_SCRIPT':
          setTimeout(() => {
            location.reload();
          });

          break;
        default:
          break;
      }
    }
  });

  window.addEventListener('message', (e: MessageEvent<IsolatedConnectorEvent>) => {
    const { data } = e;

    /**
     * Client can listen a result by using of this.
     */
    const handlers: Record<string, () => void> = {
      'console-log': () => {
        const payload: SockServerConsoleRecieved = {
          type: 'console',
          content: {
            type: 'log',
            contents: data.detail,
          },
          origin: 'client',
        };
        websocket.send(JSON.stringify(payload));
      },
      'console-error': () => {
        const payload: SockServerConsoleRecieved = {
          type: 'console',
          content: {
            type: 'error',
            contents: data.detail,
          },
          origin: 'client',
        };
        websocket.send(JSON.stringify(payload));
      },
      'console-warn': () => {
        const payload: SockServerConsoleRecieved = {
          type: 'console',
          content: {
            type: 'warn',
            contents: data.detail,
          },
          origin: 'client',
        };
        websocket.send(JSON.stringify(payload));
      },
    };

    /**
     * # BuildId Check
     * If a build id of recieved message isn't equiavalent with a buildId of isolatedConnector,
     * wouldn't be runned the handler so It can prevent being runned from other scripts.
     */
    if (data.crxContentBuildId === crxContentBuildId) {
      const handler = handlers[data.type];
      if (handler !== undefined) {
        handler();
      }
    }
  });
}

export type { IsolatedConnectorEvent };
