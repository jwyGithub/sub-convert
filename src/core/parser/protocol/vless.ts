import type { VlessConfig } from '../types';
import { formatServer, hasKey } from '../../../shared';
import { Faker } from '../../../shared/faker';
import { PsUtil } from '../../../shared/ps';

export class VlessParser extends Faker {
    /** * @description 原始链接 */
    #originLink: string = '';

    /** * @description 混淆链接 */
    #confuseLink: string = '';

    /** * @description vps原始配置 */
    #originConfig: Partial<VlessConfig> = {};

    /** * @description 混淆配置 */
    #confuseConfig: Partial<VlessConfig> = {};

    /** * @description 原始备注 */
    #originPs: string = '';

    /** * @description 混淆备注 */
    #confusePs: string = '';

    #tag: string = '';

    constructor(v: string) {
        super();
        this.#confusePs = crypto.randomUUID();
        // 设置原始配置
        this.setOriginConfig(v);
        // 设置混淆配置
        this.setConfuseConfig(v);
    }

    /**
     * @description 设置原始配置
     * @param {string} v
     */
    private setOriginConfig(v: string): void {
        this.#originLink = v;
        this.#originConfig = new URL(v);
        this.#originPs = PsUtil.formatPs(this.#originConfig.hash) ?? '';
        this.#tag = this.getTag(this.#originConfig.hash) ?? '';
    }

    /**
     * @description 更新原始配置
     * @param {string} ps
     */
    public updateOriginConfig(ps: string): void {
        this.#originConfig.hash = PsUtil.formatPs(ps);
        this.#originPs = PsUtil.formatPs(ps);
        this.#originLink = this.#originConfig.href!;
        this.setConfuseConfig(this.#originLink);
    }

    /**
     * @description 设置混淆配置
     * @param {string} v
     */
    private setConfuseConfig(v: string): void {
        this.#confuseConfig = new URL(v);
        this.#confuseConfig.username = this.getUsername();
        this.#confuseConfig.host = this.getHost();
        this.#confuseConfig.hostname = this.getHostName();
        this.#confuseConfig.port = this.getPort();
        this.#hideFromBackend(this.#confuseConfig.searchParams!);
        this.#confuseConfig.hash = PsUtil.setPs(this.#originPs, this.#confusePs);
        this.#confuseLink = this.#confuseConfig.href!;
    }

    /** 订阅转换后端不认识 xhttp(会返回 502)，先伪装成 ws，还原时再换回来 */
    #hideFromBackend(params: URLSearchParams): void {
        if (params.has('encryption')) {
            params.set('encryption', 'none');
        }
        if (params.get('type') === 'xhttp') {
            params.set('type', 'ws');
            for (const key of ['path', 'host', 'mode', 'extra', 'flow']) {
                params.delete(key);
            }
        }
    }

    #restoreVless(proxy: Record<string, any>): void {
        const params = this.originConfig.searchParams;
        const encryption = params?.get('encryption');
        if (encryption && encryption !== 'none') {
            proxy.encryption = encryption;
        }
        if (params?.get('type') !== 'xhttp') return;

        proxy.network = 'xhttp';
        delete proxy['ws-opts'];
        const opts: Record<string, any> = {};
        for (const key of ['path', 'host', 'mode']) {
            const value = params.get(key);
            if (value) opts[key] = value;
        }
        proxy['xhttp-opts'] = { ...opts, ...JSON.parse(params.get('extra') || '{}') };
        const flow = params.get('flow');
        if (flow) proxy.flow = flow;
    }

    /** sing-box 不支持 xhttp 和 VLESS Encryption */
    get singboxUnsupported(): boolean {
        const params = this.originConfig.searchParams;
        return params?.get('type') === 'xhttp' || (params?.get('encryption') ?? 'none') !== 'none';
    }

    #restoreWsHeaders(headers: Record<string, string>): Record<string, string> {
        return hasKey(headers, 'Host')
            ? {
                  ...headers,
                  Host: headers.Host || this.originConfig.add || ''
              }
            : headers;
    }

    #restoreWs(proxy: Record<string, string | number | any>): void {
        if (proxy.network === 'ws') {
            proxy['ws-opts'] = {
                ...proxy['ws-opts'],
                headers: this.#restoreWsHeaders(proxy['ws-opts'].headers),
                path: decodeURIComponent(this.originConfig.searchParams?.get('path') ?? '/')
            };
        }
    }

    public restoreClash(proxy: Record<string, any>, ps: string): Record<string, any> {
        this.#restoreVless(proxy);
        this.#restoreWs(proxy);
        proxy.name = ps;
        proxy.server = formatServer(this.originConfig.hostname ?? '');
        proxy.port = Number(this.originConfig?.port ?? 0);
        proxy.uuid = this.originConfig.username ?? '';
        proxy.alpn = proxy.alpn ? proxy.alpn?.map((i: string) => decodeURIComponent(decodeURIComponent(i))) : proxy.alpn;
        return proxy;
    }

    public restoreSingbox(outbound: Record<string, any>, ps: string): Record<string, any> {
        outbound.tag = ps;
        outbound.server = formatServer(this.originConfig.hostname ?? '');
        outbound.server_port = Number(this.originConfig.port ?? 0);
        outbound.uuid = this.originConfig.username ?? '';
        if (outbound.tls?.server_name) {
            outbound.tls.server_name = formatServer(this.originConfig.searchParams?.get('sni') || this.originConfig.hostname || '');
        }
        if (outbound.tls?.alpn) {
            outbound.tls.alpn = outbound.tls.alpn.map((i: string) => decodeURIComponent(decodeURIComponent(i)));
        }
        return outbound;
    }

    /**
     * @description 原始备注
     * @example '#originPs'
     */
    get originPs(): string {
        return this.#originPs;
    }

    /**
     * @description 原始链接
     * @example 'vless://...'
     */
    get originLink(): string {
        return this.#originLink;
    }

    /**
     * @description 原始配置
     */
    get originConfig(): Partial<VlessConfig> {
        return this.#originConfig;
    }

    /**
     * @description 混淆备注
     * @example 'confusePs'
     */
    get confusePs(): string {
        return this.#confusePs;
    }

    /**
     * @description 混淆链接
     * @example 'vless://...'
     */
    get confuseLink(): string {
        return this.#confuseLink;
    }

    /**
     * @description 混淆配置
     */
    get confuseConfig(): Partial<VlessConfig> {
        return this.#confuseConfig;
    }

    get tag(): string | null {
        return this.#tag ?? null;
    }
}

