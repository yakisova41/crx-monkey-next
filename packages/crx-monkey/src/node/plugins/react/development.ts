import {
  SockRequestSendResult,
  SockResponse,
  SockResponseHMRReloadData,
  SockResponseReload,
  SockResponseSendResult,
} from 'src/node/server/SockServer';
import { FilePath } from 'src/node/typeDefs';

export async function developmentReact(
  websocketAddress: `ws://${string}:${string}`,
  entryPoint: FilePath<'absolute'>,
  cacheFileName: string,
) {
  const ws = new WebSocket(websocketAddress);

  ws.addEventListener('open', () => {
    console.log('[crxm] A hmr server connected..');
  });

  ws.addEventListener('close', () => {
    console.log('[crxm] A hmr server disconnected..');
  });

  ws.addEventListener('message', async ({ data }) => {
    const response = JSON.parse(data) as SockResponse;

    if (response.type === 'connected') {
      if (typeof chrome.runtime === 'undefined') {
        const data: SockRequestSendResult = {
          type: 'request_send_result',
          content: {
            entryPoint,
          },
          origin: 'client',
        };

        ws.send(JSON.stringify(data));
      }
    }

    if (response.type === 'response_send_result') {
      console.log('[crxm] hmr initial loading...');

      const {
        content: { js },
      } = response as SockResponseSendResult;

      if (__crxm_running_env.split('-')[0] === 'userjs') {
        // userjs
        await loadByString(js);
      }
    }

    if (response.type === 'reload') {
      const data = response as SockResponseReload;

      if (data.content.reloadType === 'HMR_' + entryPoint) {
        const {
          content: {
            data: { js, entryPoint },
          },
        } = response as SockResponseReload<SockResponseHMRReloadData>;

        console.log('[crxm] hmr loading...');

        if (__crxm_running_env.split('-')[0] === 'userjs') {
          // userjs
          await loadByString(js);
        } else {
          await loadFile(entryPoint);
        }
      }
    }
  });

  async function loadFile(jsFileName: string) {
    await import(`./${jsFileName}?time=${Date.now()}`);
  }

  async function loadByString(js: string) {
    const s = document.createElement('script');
    s.innerHTML = js;
    s.type = 'module';
    document.body.appendChild(s);
  }

  if (typeof chrome.runtime !== 'undefined') {
    await loadFile(cacheFileName);
  }
}
