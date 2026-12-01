import { inject, injectable } from 'inversify';
import { WebSocketServer, type WebSocket } from 'ws';
import { TYPES } from '../types';
import { ConfigLoader } from '../ConfigLoader';
import type { I_Logger } from '../Logger';
import chalk from 'chalk';
import { FilePath } from '../typeDefs';

/**
 * The websocket server of manage auto reload.
 */
@injectable()
export class SockServer {
  private _wserver: WebSocketServer | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private listeners: SockServerLisntener<any>[] = [];

  private _host: string;
  private _port: number;

  public get host() {
    return this._host;
  }

  public get port() {
    return this._port;
  }

  /**
   * Start and setup server.
   * @param host
   * @param port
   */
  constructor(
    @inject(TYPES.ConfigLoader) private readonly configLoader: ConfigLoader,
    @inject(TYPES.Logger) private readonly logger: I_Logger,
  ) {
    const {
      server: { host, websocket },
    } = this.configLoader.useConfig();

    if (host === undefined || websocket === undefined) {
      throw new Error('host or port was undefined');
    }

    this._host = host;
    this._port = websocket;

    //this.setup();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unnecessary-type-constraint
  /**
   * Recieve message from client.
   * @param listener
   */
  public addMsgListener<T extends SockRequest>(listener: SockServerLisntener<T>) {
    this.listeners.push(listener);
  }

  /**
   * This function is executed when the server receives a message from a client.
   * @param msg
   * @param target
   */
  private dispatchAllListener<T extends SockRequest>(recievedMsg: T, target: WebSocket) {
    this.listeners.forEach((listener) => {
      listener(recievedMsg, (response) => {
        this.sendMsg<SockResponse>(target, response);
      });
    });
  }

  public setup() {
    this._wserver = new WebSocketServer({
      port: this._port,
      host: this._host,
    });

    this._wserver.addListener('connection', (socket) => {
      // Send connected to client
      this.sendMsg<SockResponseConnected>(socket, {
        type: 'connected',
        content: null,
        origin: 'server',
      });

      //Start listener
      socket.addEventListener('message', (e) => {
        if (typeof e.data === 'string') {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const data: SockRequest = JSON.parse(e.data);
          this.dispatchAllListener(data, e.target);
        }
      });
    });
  }

  /**
   * Send reload signal to websocket client.
   * @param token
   */
  public reload<T>(reloadType: ReloadTokens, data?: T) {
    const payload: SockResponseReload<T | undefined> = {
      type: 'reload',
      content: {
        reloadType,
        data,
      },
      origin: 'server',
    };

    this.sendAll(payload);

    this.logger.dispatchDebug(`🔃 Dispatch reload ${chalk.gray('"' + reloadType + '"')}`);
  }

  public sendMsg<T extends SockResponse>(socket: WebSocket, data: T) {
    socket.send(JSON.stringify(data));
  }

  public sendAll<T extends SockResponse>(data: T) {
    if (this._wserver === null) {
      throw new Error('Websocket server has never been setuped');
    }

    this._wserver.clients.forEach((client) => {
      this.sendMsg(client, data);
    });
  }

  public dispose() {
    if (this._wserver === null) {
      throw new Error('Websocket server has never been setuped');
    }
    this._wserver.close();
  }
}

/**
 * Payload framework used in websocket
 */
export interface SockServerPayload<T extends SockServerPayloadData, O extends 'server' | 'client'> {
  type: T['type'];
  content: T['content'];
  origin: O;
}

/**
 * The content within the Payload framework used in websocket
 */
export interface SockServerPayloadData {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  content: any;
}

/**
 * Response
 *
 * `Server` -> `(this data)` -> `Client`
 */
export type SockResponse<T extends SockServerPayloadData = SockServerPayloadData> =
  SockServerPayload<T, 'server'>;

/**
 * Request variations.
 *
 * `Client` -> `(this data)` -> `Server`
 */
export type SockRequest<T extends SockServerPayloadData = SockServerPayloadData> =
  SockServerPayload<T, 'client'>;

// Response variations
export type SockResponseConnected = SockResponse<{
  type: 'connected';
  content: null;
}>;

export type SockResponseReload<T = undefined> = SockResponse<{
  type: 'reload';
  content: { reloadType: ReloadTokens; data: T };
}>;

// For hmr
export type SockResponseHMRReloadData = {
  js: string;
  entryPoint: FilePath<'absolute'>;
};
export type SockResponseHMRReload = SockResponse<SockResponseReload<SockResponseHMRReloadData>>;

export type SockResponseSendResult = SockResponse<{
  type: 'response_send_result';
  content: { js: string };
}>;

// Request variations.
export type SockRequestSendResult = SockRequest<{
  type: 'request_send_result';
  content: { entryPoint: FilePath<'absolute'> };
}>;

export type ReloadTokens =
  | 'RELOAD_CONTENT_SCRIPT'
  | 'RELOAD_CSS'
  | 'RELOAD_SW'
  | 'RELOAD_POPUP_JS'
  | 'RELOAD_POPUP_HTML'
  | 'ALL'
  | string;

export interface SockServerConsoleRecieved extends SockRequest {
  type: 'console';
  content: {
    type: 'log' | 'warn' | 'error';
    contents: string;
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SockServerLisntener<T extends SockRequest> = (
  msg: SockRequest<T>,
  sendResponse: (response: SockResponse) => void,
) => unknown;
