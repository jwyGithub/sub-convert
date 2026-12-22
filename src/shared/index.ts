/**
 * @description 分组URL
 * @param {string[]} urls
 * @param {number} chunkCount
 * @returns {string[]} urlGroup
 */
export function getUrlGroup(urls: string[], chunkCount: number = 10): string[] {
    const urlGroup: string[] = [];
    let urlChunk: string[] = [];
    urls.forEach((url, index) => {
        urlChunk.push(url);
        if ((index + 1) % chunkCount === 0) {
            urlGroup.push(urlChunk.join('|'));
            urlChunk = [];
        }
    });
    if (urlChunk.length > 0) {
        urlGroup.push(urlChunk.join('|'));
    }
    return urlGroup;
}

export function isJson(text: string): boolean {
    try {
        JSON.parse(text);
        return true;
    } catch {
        return false;
    }
}

export function hasKey(obj: Record<string, any>, key: string): boolean {
    return Object.hasOwn(obj, key);
}

/** 拼接分享链接时使用：IPv6 地址需要加方括号 */
export function encodeHost(server: string): string {
    const host = formatServer(server);
    return host.includes(':') ? `[${host}]` : encodeURIComponent(host);
}

export function formatServer(server: string): string {
    if (server.startsWith('[') && server.endsWith(']')) {
        return server.slice(1, -1).trim();
    }
    return server.trim();
}

