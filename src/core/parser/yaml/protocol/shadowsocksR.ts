import { base64Encode } from 'cloudflare-tools';

function base64UrlEncode(str: string): string {
    return base64Encode(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * 将 ShadowsocksR 配置对象转换为 SSR 标准协议 URL
 * @param {object} config - ShadowsocksR 配置对象
 * @returns {string} SSR 标准协议 URL (ssr://...)
 * @throws {Error} 如果缺少必要的配置字段
 */
export function shadowsocksRConvert(config: Record<string, any>): string {
    if (!config || !config.server || !config.port || !config.protocol || !(config.cipher || config.method) || !config.obfs || !config.password) {
        throw new Error('ShadowsocksR configuration object must contain server, port, protocol, method, obfs, and password.');
    }

    const server = config.server;
    const port = config.port;
    const protocol = config.protocol;
    const method = config.cipher || config.method; // Clash 用 cipher
    const obfs = config.obfs;
    const password = config.password;
    const obfsParam = config['obfs-param'] || '';
    const protocolParam = config['protocol-param'] || '';
    const remarks = config.name || '';

    const passwordBase64 = base64UrlEncode(password);

    let coreString = `${server}:${port}:${protocol}:${method}:${obfs}:${passwordBase64}/`;

    const paramsForEncoding = new URLSearchParams();

    if (obfsParam) {
        const obfsParamBase64 = base64UrlEncode(obfsParam);
        paramsForEncoding.append('obfsparam', obfsParamBase64);
    }
    if (protocolParam) {
        const protocolParamBase64 = base64UrlEncode(protocolParam);
        paramsForEncoding.append('protoparam', protocolParamBase64);
    }
    // SSR 规范：备注(remarks)属于参数的一部分，使用 base64url 编码后拼入主体再整体编码，
    // 而不是作为 URL 的 #fragment。标准 SSR 客户端只会从 remarks 参数读取节点名。
    if (remarks) {
        paramsForEncoding.append('remarks', base64UrlEncode(remarks));
    }

    const paramsStringForEncoding = paramsForEncoding.toString();
    if (paramsStringForEncoding) {
        coreString += `?${paramsStringForEncoding}`;
    }

    const base64EncodedString = base64UrlEncode(coreString);

    return `ssr://${base64EncodedString}`;
}
