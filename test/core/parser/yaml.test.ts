import { describe, expect, it } from 'vitest';
import { Parser } from '../../../src/core/parser';
import { getYamlProxies } from '../../../src/core/parser/yaml';
import { ClashClient } from '../../../src/core/restore/client/clash';

const uuid = '11111111-1111-1111-1111-111111111111';

async function parse(proxy: Record<string, any>) {
    const parser = new Parser([]);
    await parser.parse(getYamlProxies([proxy] as any));
    const [[confusePs, vps]] = Array.from(parser.vpsMap);
    return { parser, vps, confusePs, confuseLink: parser.urls[0] };
}

describe('yaml -> link -> restore', () => {
    it.each([
        { type: 'vless', uuid },
        { type: 'trojan', password: 'p' },
        { type: 'ss', cipher: 'aes-128-gcm', password: 'p' },
        { type: 'hysteria2', password: 'p' },
        { type: 'tuic', uuid, password: 'p' },
        { type: 'anytls', password: 'p' }
    ])('keeps IPv6 server of $type', async node => {
        const { vps } = await parse({ ...node, name: 'v6', server: '2001:db8::1', port: 443 });
        const restored = vps.restoreClash({}, 'v6');

        expect(restored.server).toBe('2001:db8::1');
    });

    const xhttp = {
        name: 'x',
        type: 'vless',
        server: 'real.example.com',
        port: 443,
        uuid,
        tls: true,
        servername: 'sni.example.com',
        flow: 'xtls-rprx-vision',
        encryption: 'mlkem768x25519plus.native.0rtt.KEY',
        network: 'xhttp',
        'xhttp-opts': {
            path: '/p?ed=1&a=b',
            host: 'h.example.com',
            mode: 'auto',
            xPaddingBytes: '100-1000',
            downloadSettings: { address: 'down.example.com', port: 443 }
        }
    };

    it('sends xhttp parameters to the backend untouched', async () => {
        const { confuseLink } = await parse(xhttp);
        const [origin] = getYamlProxies([xhttp] as any);

        expect(new URL(confuseLink).search).toBe(new URL(origin).search);
    });

    it('restores clash proxies exactly as the subscription defined them', async () => {
        const node = {
            name: '🚀 美国 #1',
            type: 'vless',
            server: 'a.example.com',
            port: 443,
            uuid,
            alterId: 0,
            tls: true,
            servername: 'sni.example.com',
            'ech-opts': { enable: true, 'query-server-name': 'cloudflare-ech.com' },
            network: 'ws',
            'ws-opts': { path: '/p', headers: { Host: 'h.example.com' } }
        };
        const parser = new Parser([]);
        await parser.parseProxies([node, { ...node }] as any);

        // 后端改过的节点: 名称丢了 emoji，字段也对不上
        const names = Array.from(parser.vpsMap.keys(), id => `美国^LINK_TO^${id}`);
        const result = new ClashClient({
            proxies: names.map(name => ({ name, type: 'vless', server: 'localhost', tfo: 'false' })),
            'proxy-groups': [{ name: 'g', type: 'select', proxies: [...names, 'DIRECT'] }]
        }).getOriginConfig(parser.vpsMap);

        // Clash 要求节点名唯一
        expect(result.proxies).toEqual([node, { ...node, name: `${node.name} 2` }]);
        expect(result['proxy-groups'][0].proxies).toEqual([node.name, `${node.name} 2`, 'DIRECT']);
    });

    // 字段名以 mihomo 文档为准
    it.each([
        { type: 'hysteria', 'auth-str': 'secret', expected: 'auth=secret' },
        { type: 'ssr', cipher: 'aes-256-cfb', password: 'p', protocol: 'origin', obfs: 'plain', expected: 'ssr://' },
        { type: 'trojan', password: 'p', network: 'grpc', 'grpc-opts': { 'grpc-service-name': 'svc' }, expected: 'serviceName=svc' }
    ])('converts $type yaml node', ({ expected, ...node }) => {
        const [link] = getYamlProxies([{ ...node, name: 'n', server: 'a.example.com', port: 443 }] as any);

        expect(link).toContain(expected);
    });

    it.each([
        { type: 'vmess', uuid },
        { type: 'vless', uuid },
        { type: 'trojan', password: 'p' }
    ])('keeps the SNI of $type instead of overwriting it with server', async node => {
        const { vps } = await parse({ ...node, name: 's', server: 'a.example.com', port: 443, tls: true, servername: 'sni.example.com' });

        expect(vps.restoreSingbox({ tls: { server_name: 'x' } }, 's').tls).toEqual({ server_name: 'sni.example.com' });
        if (node.type === 'vmess') {
            expect(vps.restoreClash({ servername: 'x' }, 's').servername).toBe('sni.example.com');
        }
    });
});

